"""Deterministic synthetic concurrency gate, not a database capacity benchmark."""
import asyncio
import json
import time
from pathlib import Path
from types import SimpleNamespace
from test_cache_security import cache


def test_concurrent_cache_tenant_isolation_and_latency(cache):
    async def run():
        @cache.cached_admin_read
        async def read(admin, page=1):
            await asyncio.sleep(0)
            return {'tenant': admin.id, 'page': page, 'items': []}

        limiter = asyncio.Semaphore(50)
        latencies = []
        async def request(index):
            async with limiter:
                started = time.perf_counter()
                tenant = 'synthetic-farm-' + str(index % 20)
                page = index % 3
                result = await read(SimpleNamespace(id=tenant), page)
                assert result['tenant'] == tenant and result['page'] == page
                assert result['items'] == []
                result['items'].append('caller-only')
                latencies.append((time.perf_counter()-started)*1000)

        start = time.perf_counter()
        await asyncio.gather(*(request(i) for i in range(2000)))
        elapsed = time.perf_counter()-start
        ordered = sorted(latencies)
        report = {'requests':2000, 'concurrency':50, 'errors':0,
                  'seconds':elapsed, 'p95_ms':ordered[int(len(ordered)*.95)-1],
                  'scope':'production cache decorator with synthetic reads; no DB or HTTP'}
        Path(__file__).resolve().parents[1].joinpath('results/load-cache.json').write_text(json.dumps(report,indent=2))
        assert report['p95_ms'] < 250, report
        assert elapsed < 10, report
        assert len(cache._entries) <= 64
    asyncio.run(run())
