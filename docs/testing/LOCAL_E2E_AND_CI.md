# Local E2E and CI

## Safety boundary

Do not start server.py, load application .env files, use real accounts, or connect these tests to production. Browser tests start their own Vite instance on 127.0.0.1:4179 with a temporary env/cache directory. All non-UI requests are intercepted and aborted or explicitly mocked. Service workers are disabled. No existing browser profile is used. Production source is not edited.

## Browser reproduction

```sh
cd qa
npm ci --ignore-scripts
npx playwright install chromium
QA_WEB_ROOT=/absolute/path/to/web npm run browser
```

Desktop and narrow/mobile-web viewports exercise direct-route login protection, invalid credentials and retry following network failure. JUnit and failure traces/screenshots are written under qa/results. These are mocked UI journeys, not full backend/browser E2E or native tests.

Both viewports also verify Farm Manager/HFC denied customer-page access and fail-closed behavior when permission verification returns 503. Latest execution: 12 passed. Initial runs encountered a not-yet-installed browser and a test expectation mismatch (the login API intentionally returns a generic error); those harness issues were corrected before the passing rerun.

## Synthetic load gate

The normal isolated backend runner discovers test_load_cache.py. It applies 2,000 reads with concurrency 50 across 20 synthetic farms and three pages to the production cache decorator. Assertions check tenant identity, independent response copies, bounded cache size, p95 below 250ms and total elapsed time below 10s. Measurements are saved as load-cache.json. This is a local regression threshold, NOT a production capacity SLA or MongoDB/HTTP throughput result.

test_load_auth.py additionally exercises the real customer OTP ASGI route 500 times at concurrency 25 using httpx ASGITransport and a mocked database. All requests must return the expected 400, and user/wallet writes must never occur. p95 must remain below 250ms. Results are written to load-auth.json; no network listener, database or rate-limit capacity is tested.

## Native status: NOT_TESTED

The iOS simulator is available, but Maestro and a separately isolated QA application are not provisioned. The existing installed application is not safe to launch for this task because its persisted environment/session may reach production. qa/native/login.yaml is an executable Maestro smoke flow for a separate QA build; it has not been executed. It does not claim checkout, OTP or payment coverage.

Before running: build a separate QA bundle/application ID with a synthetic localhost backend and mock payment/push/image services, disable non-loopback egress at the simulator/emulator network boundary, and install Maestro. Do not point QA_APP_ID at the production app: clearState resets that app's local data. Native camera/photo-picker, OTP, navigation, role workflows and payment tests remain release blockers until exercised.

## CI integration

The workflow now checks out pinned backend/web source, runs isolated backend/coverage and frontend/browser tests, publishes artifacts even on failure and exposes qa-release-gate, which fails on any failed or cancelled dependency.

Required repository variables: QA_BACKEND_REPOSITORY and QA_WEB_REPOSITORY in owner/repo form; QA_BACKEND_REF and QA_WEB_REF must be full 40-character commit SHAs. For private sibling repositories supply QA_SOURCE_TOKEN with read-only source access. Never supply production runtime secrets. Missing configuration fails closed. Advance pinned refs deliberately when coordinating releases.

Repository administrator must require the qa-release-gate status check in branch rules and make the actual deployment workflow depend on it for the SAME tested commit/source SHA combination. That remote configuration and the deployment provider/workflow were not available for verification. This workflow alone cannot prevent deployment through another workflow or manual path. Cross-repository trigger/merge coordination, native CI, full HTTP/database load tests and remote CI execution remain NOT_TESTED. No production deployment is performed by this workflow.
