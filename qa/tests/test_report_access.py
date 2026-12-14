import asyncio
from unittest.mock import AsyncMock, Mock
from core import security
from types import SimpleNamespace
import httpx
import pytest
from fastapi import FastAPI
from core.security import get_current_user
from routes import admin, products, csvexporter, subscriptions


@pytest.fixture
def app():
    api = FastAPI()
    for module in (admin, products, csvexporter, subscriptions):
        api.include_router(module.router, prefix="/api")
    return api


def read(app, path, headers=None):
    async def run():
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                     base_url="http://qa.invalid") as client:
            return await client.get("/api/" + path, headers=headers)
    return asyncio.run(run())


@pytest.mark.parametrize("path", [
    "admin/referral-directory", "admin/referral/TEST01", "catalog/admins",
    "export/all-xlsx-template", "subscriptions/debug/user-vacations/qa-other",
])
def test_login_required(app, path):
    assert read(app, path).status_code in (401, 403)
    assert read(app, path, {"Authorization": "Bearer invalid"}).status_code == 401


@pytest.mark.parametrize("path", ["export/all-xlsx-template", "subscriptions/debug/user-vacations/qa-other"])
def test_customer_scope(app, path):
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id="qa-self", role="customer")
    assert read(app, path).status_code == 403


@pytest.mark.parametrize("active, expected", [(True, 200), (False, 403)])
def test_own_vacation_session(app, monkeypatch, active, expected):
    user = dict(id="qa-self", name="QA", role="customer", is_active=active)
    users = SimpleNamespace(find_one=AsyncMock(return_value=user))
    vacations = Mock()
    vacations.find.return_value.to_list = AsyncMock(return_value=[])
    monkeypatch.setattr(security, "db", SimpleNamespace(users=users))
    monkeypatch.setattr(subscriptions, "db", SimpleNamespace(vacations=vacations))
    token = security.create_access_token({"sub": user["id"]})
    response = read(app, "subscriptions/debug/user-vacations/qa-self", {"Authorization": "Bearer " + token})
    assert response.status_code == expected
    if active:
        vacations.find.assert_called_once_with({"user_id": user["id"]})
        assert response.json()["vacations"] == []
    else:
        vacations.find.assert_not_called()
