import asyncio
import importlib
import sys
from types import ModuleType, SimpleNamespace
import pytest

@pytest.fixture
def cache(monkeypatch):
    fake = ModuleType('core.route_cache')
    async def invalidate(): pass
    fake.invalidate_route_cache = invalidate
    monkeypatch.setitem(sys.modules, 'core.route_cache', fake)
    monkeypatch.delitem(sys.modules, 'core.admin_read_cache', raising=False)
    module = importlib.import_module('core.admin_read_cache')
    module.invalidate_admin_reads()
    yield module
    sys.modules.pop('core.admin_read_cache', None)

def test_cache_returns_independent_copy(cache):
    calls = []
    @cache.cached_admin_read
    async def read(admin):
        calls.append(1)
        return {'items': [1]}
    async def scenario():
        admin = SimpleNamespace(id='farm-a')
        result = await read(admin)
        result['items'].append(2)
        assert await read(admin) == {'items': [1]}
        assert len(calls) == 1
        cache.invalidate_admin_reads()
        await read(admin)
        assert len(calls) == 2
    asyncio.run(scenario())

def test_cache_isolates_delegated_actor(cache):
    @cache.cached_admin_read
    async def read(admin):
        return {'visible_to': admin.actor_id}
    async def scenario():
        await read(SimpleNamespace(id='farm-a', actor_id='hfc-a'))
        result = await read(SimpleNamespace(id='farm-a', actor_id='hfc-b'))
        assert result['visible_to'] == 'hfc-b', 'Same-farm delegates must not share actor-scoped results'
    asyncio.run(scenario())

def test_guard_blocks_network():
    import socket
    with pytest.raises(RuntimeError, match='QA safety guard'):
        socket.create_connection(('example.invalid', 443))

def test_owner_tenant_and_query_isolation(cache):
    @cache.cached_admin_read
    async def read(admin, page=1):
        return [admin.id, page]
    async def scenario():
        assert await read(SimpleNamespace(id='a'), 1) == ['a', 1]
        assert await read(SimpleNamespace(id='b'), 1) == ['b', 1]
        assert await read(SimpleNamespace(id='a'), 2) == ['a', 2]
    asyncio.run(scenario())

def test_expiry_and_inflight_invalidation(cache, monkeypatch):
    clock = [0]
    monkeypatch.setattr(cache.time, 'monotonic', lambda: clock[0])
    calls = []
    @cache.cached_admin_read
    async def read(admin):
        calls.append(1)
        if len(calls) == 1: cache.invalidate_admin_reads()
        return len(calls)
    async def scenario():
        owner = SimpleNamespace(id='a')
        assert await read(owner) == 1
        assert await read(owner) == 2
        assert await read(owner) == 2
        clock[0] = 4
        assert await read(owner) == 3
    asyncio.run(scenario())

def test_delegate_assignment_changes_never_reuse_cache(cache):
    current = ['customer-a']
    @cache.cached_admin_read
    async def read(admin): return list(current)
    async def scenario():
        delegate = SimpleNamespace(id='farm', actor_id='hfc')
        assert await read(delegate) == ['customer-a']
        current.clear()
        assert await read(delegate) == []
        assert not cache._entries
    asyncio.run(scenario())
