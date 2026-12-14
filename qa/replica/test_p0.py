import asyncio
import hmac
import json
import os
import secrets
import sys
import uuid
from unittest.mock import AsyncMock
import pytest

if 'replica_guard' not in sys.modules:
    pytest.skip('Run with qa/run_replica.py only', allow_module_level=True)

from fastapi import HTTPException
from motor.motor_asyncio import AsyncIOMotorClient
from core import bottle_deposit as ledger
from routes import orders, subscriptions, wallet
from core import loyalty, coupon_checkout
from fastapi import FastAPI
from types import SimpleNamespace
from datetime import timedelta
import httpx


@pytest.fixture
def scenario(monkeypatch):
    async def isolated(check):
        client = AsyncIOMotorClient(os.environ['QA_MONGO_URL'], serverSelectionTimeoutMS=2500)
        db = client['qa_p0_' + uuid.uuid4().hex]
        try:
            assert (await client.admin.command('hello'))['setName'] == 'qa-isolated'
            for module in (ledger, wallet, orders, subscriptions, loyalty, coupon_checkout):
                monkeypatch.setattr(module, 'db', db)
            monkeypatch.setattr(ledger, 'client', client)
            monkeypatch.setattr(wallet, 'push_event', AsyncMock())
            await db.wallets.insert_one(dict(user_id='qa', balance=500, transactions=[]))
            await check(db)
        finally:
            try:
                await client.drop_database(db.name)
            finally:
                client.close()
    return lambda check: asyncio.run(isolated(check))


async def verify(db, balance, entries):
    row = await db.wallets.find_one({'user_id':'qa'})
    assert row['balance'] == balance
    assert len(row['transactions']) == entries
    assert len({t['operation_key'] for t in row['transactions']}) == entries
    if entries:
        assert row['transactions'][-1]['balance_after'] == balance


@pytest.mark.parametrize('amount', [0, -1, 500.01, float('inf'), float('nan')])
def test_rejected_debit_preserves_balance(scenario, amount):
    async def check(db):
        with pytest.raises(HTTPException) as error:
            await ledger.wallet_change('qa', amount, 'debit', 'QA', {'order_id':'o'})
        assert error.value.status_code == 400
        await verify(db, 500, 0)
    scenario(check)


@pytest.mark.parametrize('direction', ['credit','debit'])
def test_parallel_replay_and_amount_conflict(scenario, direction):
    async def check(db):
        ref = {'payment_intent_id':'i'} if direction == 'credit' else {'order_id':'o'}
        change = lambda amount: ledger.wallet_change('qa', amount, direction, 'QA', ref)
        expected = 600 if direction == 'credit' else 400
        assert await asyncio.gather(*(change(100) for _ in range(6))) == [expected]*6
        with pytest.raises(HTTPException) as error:
            await change(101)
        assert error.value.status_code == 409
        await verify(db, expected, 1)
    scenario(check)


@pytest.mark.parametrize('refund', [orders._refund_order_once, subscriptions._refund_subscription_order_once])
@pytest.mark.parametrize('method,proof', [('wallet',True),('wallet',False),('cod',False),('online',False)])
def test_refund_requires_proof_and_never_exceeds_debit(scenario, refund, method, proof):
    async def check(db):
        order = dict(id='o',user_id='qa',payment_method=method,total_amount=150,
                     payment_status='paid' if method=='wallet' else 'pending')
        await db.orders.insert_one(order.copy())
        if proof:
            await ledger.wallet_change('qa', 100,'debit','QA',{'order_id':'o'})
        await asyncio.gather(*(refund(order.copy(),'qa') for _ in range(3)))
        await refund(order.copy(),'qa')
        await verify(db,500,2 if proof else 0)
        saved = await db.orders.find_one({'id':'o'})
        assert saved.get('refunded_amount',0) == (100 if proof else 0)
    scenario(check)


def test_paid_intent_replay(scenario):
    async def check(db):
        intent = dict(id='qa-intent',user_id='qa',amount=75,status='created')
        await db.payment_intents.insert_one(intent.copy())
        for source in ['verification','webhook']:
            await wallet._credit_wallet_for_paid_intent(intent.copy(),'qa-payment',source)
        await verify(db,575,1)
        assert (await db.payment_intents.find_one({'id':intent['id']}))['status']=='paid'
    scenario(check)


@pytest.mark.parametrize('webhook',[True,False])
def test_synthetic_payment_integrity(webhook):
    secret = secrets.token_hex(16)
    body = b'order|payment'
    signature = hmac.digest(secret.encode(), body, 'sha256').hex()
    if webhook:
        verify_signature = lambda value: wallet._verify_razorpay_webhook_signature(value,signature,secret)
    else:
        verify_signature = lambda value: wallet._verify_razorpay_signature(*value.decode().split('|'),signature,secret)
    assert verify_signature(body)
    assert not verify_signature(body+b'-changed')


@pytest.mark.parametrize('mode',['normal','response_lost','stock_interrupted',
                                 'app_closed','duplicate_webhook','delayed_failure','late_app','authorized_then_capture'])
def test_checkout_api(scenario, monkeypatch, mode):
    async def check(db):
        app = FastAPI()
        app.include_router(subscriptions.router)
        app.include_router(wallet.router)
        secret = secrets.token_hex(24)
        monkeypatch.setattr(wallet, 'settings', SimpleNamespace(RAZORPAY_WEBHOOK_SECRET=secret))
        user = SimpleNamespace(id='qa', name='QA', phone='0000000000',
                               address={'full_address':'QA Street'}, referral_admin_id='farm')
        app.dependency_overrides[subscriptions.get_current_user] = lambda: user
        await db.users.insert_one(dict(vars(user),role='customer',is_active=True))
        await db.users.insert_one(dict(id='farm',role='admin',name='QA Farm',is_active=True))
        await db.products.insert_one(dict(id='p',admin_id='farm',name='QA Fruit',category='fruits',
                                          price=50,unit='pack',stock=10,is_available=True,is_active=True))
        credentials = dict(key_id='qa',key_secret=secrets.token_hex(16),merchant_admin_id='farm',source='qa')
        for name in ('_get_razorpay_credentials_for_customer','_get_razorpay_credentials_for_intent'):
            monkeypatch.setattr(subscriptions,name,AsyncMock(return_value=credentials))
        for name in ('push_event','ensure_payment_method_enabled','enforce_order_cutoff'):
            monkeypatch.setattr(subscriptions,name,AsyncMock())
        gateway = AsyncMock(return_value={'id':'qa-order'})
        monkeypatch.setattr(subscriptions,'_razorpay_post',gateway)
        body = dict(pattern='buy_once',start_date=(subscriptions.now_ist()+timedelta(days=1)).date().isoformat(),
                    delivery_slot='morning',items=[dict(product_id='p',quantity=2,price=50,amount=100)])
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),base_url='http://qa.invalid') as api:
            result = await api.post('/subscriptions/razorpay/order',json=body)
            assert result.status_code==200, result.text
            assert result.json()['amount']==10000
            assert gateway.await_args.args[1]['amount']==10000
            signed = hmac.digest(credentials['key_secret'].encode(),b'qa-order|qa-pay','sha256').hex()
            data = dict(razorpay_order_id='qa-order',razorpay_payment_id='qa-pay',razorpay_signature=signed)
            async def confirm():
                return await api.post('/subscriptions/razorpay/verify',json=data)
            async def event(status):
                payment = dict(id='qa-pay',order_id='qa-order',status=status,amount=10000,currency='INR')
                raw = json.dumps(dict(id='qa-'+status,event='payment.'+status,
                                      payload={'payment':{'entity':payment}})).encode()
                signature = hmac.digest(secret.encode(),raw,'sha256').hex()
                response = await api.post('/wallet/razorpay/webhook',content=raw,
                    headers={'X-Razorpay-Signature':signature,'Content-Type':'application/json'})
                assert response.status_code==200, response.text
            if mode=='stock_interrupted':
                with monkeypatch.context() as patch:
                    patch.setattr(subscriptions,'_deduct_buy_once_stock',AsyncMock(side_effect=RuntimeError('QA interruption')))
                    with pytest.raises(RuntimeError,match='QA interruption'):
                        await confirm()
                assert (await confirm()).status_code==409
                assert (await db.payment_intents.find_one({}))['fulfillment_state']=='needs_review'
                assert await db.orders.count_documents({})==0
                assert (await db.products.find_one({}))['stock']==10
                return
            if mode in ('normal','response_lost'):
                first = await confirm()
                assert first.status_code==200, first.text
            else:
                if mode=='authorized_then_capture':
                    await event('authorized')
                    assert await db.orders.count_documents({})==0
                await event('captured')
                assert await db.orders.count_documents({})==1
                if mode=='duplicate_webhook':
                    await event('captured')
                if mode=='delayed_failure':
                    await event('failed')
                if mode=='late_app':
                    assert (await confirm()).status_code==200
            if mode=='response_lost':
                assert (await confirm()).status_code==200
            assert await db.orders.count_documents({'payment_status':'paid','total_amount':100})==1
            assert await db.orders.count_documents({})==1
            assert await db.payment_intents.count_documents({'status':'paid'})==1
            assert (await db.products.find_one({}))['stock']==8
            gateway.assert_awaited_once()
            await verify(db,500,0)
    scenario(check)


@pytest.mark.parametrize('replay',['fresh','stale','concurrent'])
def test_multi_order_settlement(scenario,replay):
    async def check(db):
        await db.wallets.insert_one(dict(user_id='farm',balance=0,transactions=[]))
        rows=[dict(id=str(amount),user_id='qa',admin_id='farm',total_amount=amount,
                   status='delivered',payment_method='wallet') for amount in (100,75)]
        await db.orders.insert_many(rows)
        if replay == 'concurrent':
            await asyncio.gather(*(wallet._settle_delivered_order_wallet(row.copy()) for row in rows*3))
        else:
            for row in rows:
                await wallet._settle_delivered_order_wallet(row.copy())
        for row in rows:
            current = await db.orders.find_one({'id':row['id']})
            assert current['wallet_settlement_status']=='settled'
            await wallet._settle_delivered_order_wallet(current if replay=='fresh' else row.copy())
        await verify(db,325,2)
        farm=await db.wallets.find_one({'user_id':'farm'})
        assert (farm['balance'],len(farm['transactions']))==(175,2)
    scenario(check)


def test_settlement_rollback_and_retry(scenario, monkeypatch):
    async def check(db):
        row = dict(id='rollback', user_id='qa', admin_id='farm', total_amount=100,
                   payment_method='wallet', status='assigned')
        await db.orders.insert_one(row.copy())
        collection = type(db.orders)
        update = collection.update_one
        async def interrupt(self, *args, **kwargs):
            if self.name == 'orders':
                raise RuntimeError('before settlement marker')
            return await update(self, *args, **kwargs)
        with monkeypatch.context() as patch:
            patch.setattr(collection, 'update_one', interrupt)
            with pytest.raises(RuntimeError, match='before settlement marker'):
                await wallet._settle_delivered_order_wallet(row)
        await verify(db,500,0)
        assert not await db.wallets.find_one({'user_id':'farm'})
        assert not (await db.orders.find_one({'id':'rollback'})).get('wallet_settled_at')
        await wallet._settle_delivered_order_wallet(row)
        await verify(db,400,1)
        assert (await db.wallets.find_one({'user_id':'farm'}))['balance']==100
    scenario(check)
