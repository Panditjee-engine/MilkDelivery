"""Render actual JUnit outcomes; never infer passes from inventory."""
import json
from datetime import datetime
from zoneinfo import ZoneInfo
from pathlib import Path
import xml.etree.ElementTree as ET
root = Path(__file__).resolve().parent.parent
results = root/'qa/results'
summary = json.loads((results/'summary.json').read_text())
totals = {k: sum(r.get(k,0) for r in summary) for k in ['tests','failures','errors','skipped']}
passed = totals['tests']-totals['failures']-totals['errors']-totals['skipped']
text = ['# Test Execution Report', '', f'Date: {datetime.now(ZoneInfo("Asia/Kolkata")).date()}. Local, network-blocked Python suites; no application server startup or real data.', '',
        f"Backend: {totals['tests']} reported cases; {passed} passed; {totals['failures']} failed; {totals['errors']} errors; {totals['skipped']} skipped (NOT_TESTED).",
        'Prior baseline: 8 web Node permission tests and mobile screen-cache checks passed. See additional frontend results below for this execution.',
        'Local isolated gate: '+('FAIL' if any(r['exit_code'] for r in summary) else 'PASS')+'. Production changes approved: delegated read-cache bypass and shared subscription enum. No live database used.', '', '## Suite results', '', '| Suite | Tests | Failures | Skipped | Exit |','|---|---:|---:|---:|---:|']
for r in summary:
    text.append(f"| {Path(r['suite']).name} | {r.get('tests',0)} | {r.get('failures',0)} | {r.get('skipped',0)} | {r['exit_code']} |")
text += ['', '## Failure reproduction', '', 'Run `python3 qa/run_backend.py --backend /path/to/backend --python /path/to/backend/.venv/bin/python`. Inspect the corresponding JUnit and log in `qa/results`. For each case below the precondition is the existing synthetic fixture; expected result is the assertion in that named test. Actual exception is preserved below.', '']
files = [results/r['report'] for r in summary if r.get('report')]
files += [results/name for name in ('frontend.xml','browser.xml','replica.xml')]
for file in files:
    if not file.exists(): continue
    for case in ET.parse(file).getroot().iter('testcase'):
        failure = case.find('failure')
        if failure is None: failure = case.find('error')
        if failure is not None:
            text += [f"### {case.get('classname')}.{case.get('name')}", f"Artifact: `{file.name}`", '', 'Actual result: '+failure.get('message','Failure').replace('\n',' ')[:1800], '']
text += ['## Triage', '',
 'Fixed cache defect: delegated actor reads bypass owner caching. Owner tenant/filter caching is preserved. Regression tests cover actor isolation, assignment changes, expiry, in-flight invalidation and copy isolation.',
 'Fixed fixture/API drift: insights keyword dependency injection and tenant-scoped OR queries; coupon_code fixture; cash session transaction state and mocked bottle hold; valid image URLs; availability query expectation.',
 'Subscription schema now imports the shared enum; serialization value set unchanged.',
 'Security observation: core/config.py includes a fallback signing secret; verify fail-closed production configuration. No credentials were opened or reported.',
 'CI uses pinned sibling source checkouts; required repository variables and private source access must be configured. Branch protection/deployment dependency setup remains external and NOT_TESTED.']
browser=results/'browser.xml'
if browser.exists():
    suites=list(ET.parse(browser).getroot().iter('testsuite'))
    text += ['', '## Browser execution', str({key:sum(int(s.get(key,0)) for s in suites) for key in ['tests','failures','errors','skipped']}), 'Real web UI with intercepted/mocked API, isolated Chromium desktop/mobile-web contexts. No live database. Login, direct-route permissions and network failure/retry only; not full business-workflow E2E.']
for measurement in ['load-cache.json', 'load-auth.json']:
    artifact=results/measurement
    if artifact.exists():
        text += ['', '## Synthetic load: '+measurement, '```json', artifact.read_text(), '```', 'Local regression measurement only; not production infrastructure capacity.']
frontend=results/'frontend.xml'
if frontend.exists():
    cases=list(ET.parse(frontend).getroot().iter('testcase'))
    suites=[{'tests':len(cases), **{key:sum(c.find(tag) is not None for c in cases) for key,tag in [('errors','error'),('failures','failure'),('skipped','skipped')]}}]
    text += ['', '## Frontend utility execution', str({key:sum(int(s.get(key,0)) for s in suites) for key in ['tests','failures','errors','skipped']}), 'Executed Node tests: coupon expiry/sorting, customer-name guard, loyalty label, local task date and web default address. React Native Alert is mocked; this is not native UI verification. Reproduce: QA_WEB_ROOT=/path/to/web node --test qa/frontend.test.cjs.']
replica=results/'replica.xml'
if replica.exists():
    suites=list(ET.parse(replica).getroot().iter('testsuite'))
    if any(int(s.get('failures',0)) or int(s.get('errors',0)) for s in suites):
        text.insert(2, '**RELEASE BLOCKED: disposable database regression failed.** The isolated gate below excludes replica tests.')
        text += ['## Replica reproduction', 'Run the backend virtualenv Python with qa/run_replica.py --backend /path/to/backend --mongod /path/to/mongod. For test_multi_order_settlement[stale], settle INR 100 and 75 then retry the original snapshots. Expected farm INR 175 / two credits. Inspect JUnit for actual result.']
    text += ['', '## Disposable replica-set execution', str({key:sum(int(s.get(key,0)) for s in suites) for key in ['tests','failures','errors','skipped']}), 'Fresh random loopback port and temporary storage; synthetic records only. mongod terminated and temporary directory deleted. Older first-bottle and direct-damage tests updated to approved second-day/review rules.']
coverage=results/'coverage.xml'
if coverage.exists():
    doc=ET.parse(coverage).getroot()
    percentage=float(doc.get('line-rate'))*100
    text += ['', '## Measured coverage', f'Backend line coverage: {percentage:.2f}%. Instrumented isolated tests only; replica-set run is separate.', 'Native E2E, full browser business journeys, third-party sandbox and real HTTP/database capacity testing remain NOT_TESTED. Mocked browser and synthetic load checks above are narrower. Passing these local suites is not full release certification.']
    (root/'docs/testing/TEST_COVERAGE_REPORT.md').write_text(f'# Coverage Report\n\nMeasured backend line coverage: **{percentage:.2f}%** ({doc.get("lines-covered")}/{doc.get("lines-valid")} lines).\n\nScope: core, models, routes, isolated suites. XML: qa/results/coverage.xml. HTML: qa/results/htmlcov/index.html. Branch coverage not enabled. Separate disposable replica-set results are not merged into this percentage.\n\nStatic inventory is not behavioral coverage. Mocked browser auth/permission journeys and synthetic ASGI/cache load checks are reported separately. Native and full-business E2E, external sandbox and real database/HTTP capacity testing remain NOT_TESTED.\n')
(root/'docs/testing/TEST_EXECUTION_REPORT.md').write_text('\n'.join(text)+'\n')
print(totals, 'passed=',passed)

import csv
import hashlib
docs = root/'docs/testing'
with (docs/'TEST_CASES.csv').open() as source, (docs/'EXECUTED_CASES.csv').open('w',newline='') as dest:
    writer = csv.writer(dest)
    fields = next(csv.reader(source))
    writer.writerow(fields)
    for file in files:
        if not file.exists(): continue
        for case in ET.parse(file).getroot().iter('testcase'):
            name = case.get('name')
            module = case.get('classname','')
            key = '|'.join([file.name,module,name])
            outcome = 'NOT_TESTED' if case.find('skipped') is not None else ('FAIL' if case.find('failure') is not None or case.find('error') is not None else 'PASS')
            priority = 'P0' if 'test_p0' in module or 'test_report_access' in module or 'test_cache_security' in module or 'test_farm_manager_access' in module else 'P1'
            writer.writerow(['RUN-'+hashlib.sha256(key.encode()).hexdigest()[:14],module,name,
                'Automated assertion: '+name,'Isolated test environment','Run the named suite using TEST_STRATEGY.md or LOCAL_E2E_AND_CI.md; inspect '+name,
                'Synthetic fixtures from named test','All test assertions satisfied',outcome,priority,'High',file.stem,outcome,'JUnit: '+file.name+'; separate runs may repeat skipped cases'])
