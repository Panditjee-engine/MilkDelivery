"""Exercise real ASGI validation/error paths with a synthetic database adapter."""
import asyncio
import json
import time
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock
import httpx
from fastapi import FastAPI
from routes import customer_access


def test_invalid_otp_concurrent_requests_never_create_accounts(monkeypatch):
    users = SimpleNamespace(find_one=AsyncMock(return_value=None), update_one=AsyncMock())
    wallets = SimpleNamespace(update_one=AsyncMock())
    codes = SimpleNamespace(find_one_and_update=AsyncMock(return_value=None), update_one=AsyncMock())
    monkeypatch.setattr(customer_access, 'db', SimpleNamespace(users=users, wallets=wallets, customer_access_otps=codes))
    app = FastAPI()
    app.include_router(customer_access.router, prefix='/api')

    async def run():
        latencies = []
        semaphore = asyncio.Semaphore(25)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://qa.invalid') as client:
            async def request(index):
                async with semaphore:
                    start = time.perf_counter()
                    response = await client.post('/api/auth/customer/verify-otp', json={'phone':'9876543210','otp':'000000'})
                    assert response.status_code == 400
                    assert 'Invalid or expired' in response.json()['detail']
                    latencies.append((time.perf_counter()-start)*1000)
            await asyncio.gather(*(request(i) for i in range(500)))
        users.update_one.assert_not_awaited()
        wallets.update_one.assert_not_awaited()
        assert codes.find_one_and_update.await_count == 500
        p95 = sorted(latencies)[474]
        Path(__file__).resolve().parents[1].joinpath('results/load-auth.json').write_text(json.dumps({
            'requests':500,'concurrency':25,'unexpected_statuses':0,'p95_ms':p95,
            'scope':'real ASGI route, mocked DB; no sockets or external services'},indent=2))
        assert p95 < 250
    asyncio.run(run())
