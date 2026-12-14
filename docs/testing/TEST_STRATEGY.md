# Test Strategy

## Stack and layers
FastAPI/Pydantic, Motor/PyMongo and Redis backend; React/Vite web; Expo/React Native mobile. Retain pytest/unittest and httpx ASGITransport with fake repositories. Use Node's built-in runner for existing web permission tests and the mobile cache script. Introduce Playwright web journeys and native Maestro/device journeys only with reviewed synthetic fixtures; these are not yet implemented.

## Isolation
`qa/run_backend.py` launches each suite in a separate process. `offline_guard` blocks network before collection and disables dotenv. Database integration is deliberately skipped; no server startup or schedulers run. Never remove the safety plugin to make a failing test pass. Mock the missing boundary instead. Raw artifacts are ignored by git; inspect/redact before sharing.

## Running
From MilkDelivery: `python3 qa/run_backend.py --backend /path/to/backend --python /path/to/backend/.venv/bin/python`. Install `qa/requirements.txt` in a dedicated QA environment then add `--coverage` to produce XML/HTML coverage. Run inventory with explicit backend/web/mobile paths. Never treat generated CSV rows as executed tests.

## Required additional suites
Real MongoDB replica-set transactions, uniqueness/index migration, concurrent reservations, double webhook/refund, Redis outage and recovery, Azure file validation/format, JWT/OTP brute force, SSRF/upload limits, tenant isolation across every route, offline replay, native navigation and accessibility. Run performance tests only against disposable seeded infrastructure; agree p95 latency, throughput and error budgets first. No load traffic is authorized against production.

## Release gates
All critical assertions must pass. Unhandled collection errors and timeouts fail CI. Coverage is diagnostic until a measured baseline is approved; do not invent a blanket threshold. Required branch status `isolated-qa` must be configured in repository protection and deployment jobs must depend on it. This workspace cannot enforce remote protection settings by a YAML file alone.

## Open requirements
Resolve current bottle hold trigger vs old test expectations; subscription coupon redemption semantics; timezone of farm dates; HFC edits to prior assignees' activity; supported worker/veterinary identities; payment/refund SLA; load targets; image size/MIME requirements; retention/redaction policy. AST inventory and broad case templates require module-owner review for feature-specific steps/data.
