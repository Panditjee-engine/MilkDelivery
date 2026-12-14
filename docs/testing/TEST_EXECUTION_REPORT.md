# Test Execution Report

Date: 2026-12-14. Local, network-blocked Python suites; no application server startup or real data.

Backend: 261 reported cases; 242 passed; 0 failed; 0 errors; 19 skipped (NOT_TESTED).
Prior baseline: 8 web Node permission tests and mobile screen-cache checks passed. See additional frontend results below for this execution.
Local isolated gate: PASS. Production changes approved: delegated read-cache bypass and shared subscription enum. No live database used.

## Suite results

| Suite | Tests | Failures | Skipped | Exit |
|---|---:|---:|---:|---:|
| test_admin_insights.py | 4 | 0 | 0 | 0 |
| test_admin_order_transitions.py | 4 | 0 | 0 | 0 |
| test_bottle_deposit_integration.py | 14 | 0 | 14 | 0 |
| test_bottle_policy.py | 8 | 0 | 0 | 0 |
| test_bottle_review_flow.py | 5 | 0 | 5 | 0 |
| test_coupon_codes.py | 3 | 0 | 0 | 0 |
| test_coupon_pricing.py | 4 | 0 | 0 | 0 |
| test_customer_access.py | 6 | 0 | 0 | 0 |
| test_faqs.py | 6 | 0 | 0 | 0 |
| test_farm_manager_access.py | 40 | 0 | 0 | 0 |
| test_gaumali.py | 16 | 0 | 0 | 0 |
| test_gaumali_cart.py | 2 | 0 | 0 | 0 |
| test_gaumali_image_storage.py | 2 | 0 | 0 | 0 |
| test_gaumali_partner.py | 2 | 0 | 0 | 0 |
| test_loyalty.py | 2 | 0 | 0 | 0 |
| test_milk_return_items.py | 2 | 0 | 0 | 0 |
| test_online_fulfillment.py | 3 | 0 | 0 | 0 |
| test_order_history.py | 5 | 0 | 0 | 0 |
| test_platform_insights.py | 2 | 0 | 0 | 0 |
| test_popular_products.py | 3 | 0 | 0 | 0 |
| test_product_images.py | 5 | 0 | 0 | 0 |
| test_product_visibility.py | 5 | 0 | 0 | 0 |
| test_reconciliation.py | 7 | 0 | 0 | 0 |
| test_reconciliation_api.py | 8 | 0 | 0 | 0 |
| test_reconciliation_cash.py | 18 | 0 | 0 | 0 |
| test_return_permissions.py | 5 | 0 | 0 | 0 |
| test_service_booking.py | 5 | 0 | 0 | 0 |
| test_subscription_patterns.py | 13 | 0 | 0 | 0 |
| test_support.py | 18 | 0 | 0 | 0 |
| test_bottle_boundaries.py | 24 | 0 | 0 | 0 |
| test_cache_security.py | 6 | 0 | 0 | 0 |
| test_load_auth.py | 1 | 0 | 0 | 0 |
| test_load_cache.py | 1 | 0 | 0 | 0 |
| test_report_access.py | 9 | 0 | 0 | 0 |
| test_vacation_dates.py | 3 | 0 | 0 | 0 |

## Failure reproduction

Run `python3 qa/run_backend.py --backend /path/to/backend --python /path/to/backend/.venv/bin/python`. Inspect the corresponding JUnit and log in `qa/results`. For each case below the precondition is the existing synthetic fixture; expected result is the assertion in that named test. Actual exception is preserved below.

## Triage

Fixed cache defect: delegated actor reads bypass owner caching. Owner tenant/filter caching is preserved. Regression tests cover actor isolation, assignment changes, expiry, in-flight invalidation and copy isolation.
Fixed fixture/API drift: insights keyword dependency injection and tenant-scoped OR queries; coupon_code fixture; cash session transaction state and mocked bottle hold; valid image URLs; availability query expectation.
Subscription schema now imports the shared enum; serialization value set unchanged.
Security observation: core/config.py includes a fallback signing secret; verify fail-closed production configuration. No credentials were opened or reported.
CI uses pinned sibling source checkouts; required repository variables and private source access must be configured. Branch protection/deployment dependency setup remains external and NOT_TESTED.

## Browser execution
{'tests': 12, 'failures': 0, 'errors': 0, 'skipped': 0}
Real web UI with intercepted/mocked API, isolated Chromium desktop/mobile-web contexts. No live database. Login, direct-route permissions and network failure/retry only; not full business-workflow E2E.

## Synthetic load: load-cache.json
```json
{
  "requests": 2000,
  "concurrency": 50,
  "errors": 0,
  "seconds": 0.04011079099999998,
  "p95_ms": 0.012082999999996069,
  "scope": "production cache decorator with synthetic reads; no DB or HTTP"
}
```
Local regression measurement only; not production infrastructure capacity.

## Synthetic load: load-auth.json
```json
{
  "requests": 500,
  "concurrency": 25,
  "unexpected_statuses": 0,
  "p95_ms": 0.36962500000004006,
  "scope": "real ASGI route, mocked DB; no sockets or external services"
}
```
Local regression measurement only; not production infrastructure capacity.

## Frontend utility execution
{'tests': 8, 'failures': 0, 'errors': 0, 'skipped': 0}
Executed Node tests: coupon expiry/sorting, customer-name guard, loyalty label, local task date and web default address. React Native Alert is mocked; this is not native UI verification. Reproduce: QA_WEB_ROOT=/path/to/web node --test qa/frontend.test.cjs.

## Disposable replica-set execution
{'tests': 49, 'failures': 0, 'errors': 0, 'skipped': 0}
Fresh random loopback port and temporary storage; synthetic records only. mongod terminated and temporary directory deleted. Older first-bottle and direct-damage tests updated to approved second-day/review rules.

## Measured coverage
Backend line coverage: 29.50%. Instrumented isolated tests only; replica-set run is separate.
Native E2E, full browser business journeys, third-party sandbox and real HTTP/database capacity testing remain NOT_TESTED. Mocked browser and synthetic load checks above are narrower. Passing these local suites is not full release certification.
