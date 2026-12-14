import pytest
from core.bottle_policy import milk_pack_volume_ml, count_order_bottles, wallet_hold_summary, deposit_breakdown

@pytest.mark.parametrize('unit,expected', [('500 ml',500),('0.5 L',500),('1 ltr',1000),('1000ML',1000)])
def test_supported_pack_units(unit,expected):
    assert milk_pack_volume_ml(unit)==expected

@pytest.mark.parametrize('unit', [None,'','2 L','250 ml','milk','NaN L'])
def test_ambiguous_pack_rejected(unit):
    with pytest.raises(ValueError): milk_pack_volume_ml(unit)

@pytest.mark.parametrize('quantity', [None,0,-1,.5,'NaN','Infinity','bad'])
def test_invalid_quantity_cannot_create_bottle_liability(quantity):
    with pytest.raises(ValueError):
        count_order_bottles([{'product_id':'p','quantity':quantity}],{'p':{'category':'milk','unit':'1 L'}})

@pytest.mark.parametrize('balance', [-10000,0,4999,5000,5001,1000000])
def test_deposit_conservation(balance):
    result=deposit_breakdown(balance,True)
    assert result['available_paise']+result['held_paise']==balance
    assert result['held_paise']==5000

def test_hold_projection_handles_nonfinite_values():
    assert wallet_hold_summary({'balance':'NaN','bottle_deposit_held':'Infinity'})['available_balance']==0
