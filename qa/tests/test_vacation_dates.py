import asyncio
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock
import pytest
from fastapi import HTTPException
from routes import subscriptions as routes
from models.subscription import VacationCreate

@pytest.mark.parametrize('start', ['2026-12-11','2026-12-12'])
def test_create_rejects_today_or_past_before_write(monkeypatch,start):
    insert=AsyncMock()
    monkeypatch.setattr(routes,'now_ist',lambda:datetime(2026,12,12,0,1))
    monkeypatch.setattr(routes,'db',SimpleNamespace(vacations=SimpleNamespace(insert_one=insert)))
    with pytest.raises(HTTPException) as error:
        asyncio.run(routes.create_vacation(VacationCreate(start_date=start,end_date='2026-12-14'),SimpleNamespace(id='qa')))
    assert error.value.status_code==400
    insert.assert_not_awaited()

def test_tomorrow_single_day_vacation_can_be_saved(monkeypatch):
    insert=AsyncMock()
    monkeypatch.setattr(routes,'now_ist',lambda:datetime(2026,12,12,0,1))
    cursor=SimpleNamespace(to_list=AsyncMock(return_value=[]))
    monkeypatch.setattr(routes,'db',SimpleNamespace(vacations=SimpleNamespace(insert_one=insert),orders=SimpleNamespace(find=lambda query:cursor)))
    result=asyncio.run(routes.create_vacation(VacationCreate(start_date='2026-12-13',end_date='2026-12-13'),SimpleNamespace(id='qa')))
    assert result.start_date=='2026-12-13'
    insert.assert_awaited_once()
