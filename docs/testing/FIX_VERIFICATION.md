# QA Failure Fix Verification

## Approved production changes
- `core/admin_read_cache.py`: delegated actor reads bypass owner-level caching. This avoids both cross-actor response reuse and stale customer assignment scope. Owner caching and generation invalidation remain intact.
- `models/subscription.py`: use the existing shared SubscriptionPattern enum, preserving daily/alternate/weekly/custom/buy_once values.

## Test repairs
Insights use keyword dependencies and verify every branch of tenant-scoped OR queries. Online fulfillment fixtures include optional coupon_code. Cash session fake models in_transaction and mocks bottle sync explicitly. Product image count tests use valid URLs, not malformed Base64. Catalog expectations include both active and available conditions.

Integration tests now model the approved later-day deposit and customer-confirmed damage review. Pending/first-day deliveries do not trigger a hold. Recharges alone do not re-hold after damage acceptance; the next delivery does. No financial rule was reverted to make stale tests pass.

## Reproduction
Run from MilkDelivery:

```sh
python3 qa/run_backend.py --backend /path/to/GauSatva-Backend --python /path/to/GauSatva-Backend/.venv/bin/python --coverage --coverage-path /private/tmp/gausatva-qa-coverage
/path/to/GauSatva-Backend/.venv/bin/python qa/run_replica.py --backend /path/to/GauSatva-Backend --mongod /opt/homebrew/bin/mongod
python3 qa/report.py
```

Install qa/requirements.txt in an isolated QA environment for portable coverage runs; omit --coverage-path if coverage is installed there. The replica runner starts its own random-port MongoDB with temporary storage and always stops it. Do not invoke the legacy integration suites directly against the default port.

## Remaining release work
No full application browser/native journeys or load tests were executed. Real third-party sandboxes and remote CI deployment protection remain unverified. Feature-specific review of generated case obligations is incomplete. Measured line coverage is a baseline, not an adequate production release threshold. See TEST_EXECUTION_REPORT.md for actual results; do not interpret local green tests as full production readiness.
