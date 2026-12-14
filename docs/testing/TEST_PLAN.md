# Module-wise QA Plan

## Release evidence pass (2026-12-14)
1. Identity and access: rerun the five reported route guards; add allowed-account and blocked-account checks using synthetic sessions.
2. Checkout and fulfilment: rerun pricing, refund, reconciliation, scheduling and disposable MongoDB transaction suites. Verify separate skipped-case evidence.
3. Admin web and mobile: run utility, type and intercepted browser tests. Separate desktop and narrow web from actual device evidence.
4. Inventory and release: trace database operations and source files, publish executed cases separately from planned obligations, rank gaps by customer impact. Never certify an untested workflow.

## Remaining-source expansion (2026-12-12)
Inventory all web src and mobile app/src sources, not only pages. Add executable regressions for mobile coupon expiry/sort, customer-name gating, loyalty display, local dates; web customer-address normalization; backend bottle numeric/unit boundaries. Re-run isolated suites and separately report new tests. No production changes in this phase. UI source discovery is not browser/device execution.

## Execution order
1. Inventory backend routes, models, core services, web pages and mobile role screens using AST/file discovery without importing the application.
2. Authentication and authorization: OTP/login, customer, delivery partner, admin, superadmin, farm manager and HFC. Confirm worker/veterinary role mapping separately. Test tenant isolation, revoked permissions, linked customer IDs and cache isolation.
3. Money: wallet, Razorpay callbacks, invoices, reconciliation, refunds, coupon plus loyalty allocation. Test replay, simultaneous callbacks, rollback and partial failure. Never use real payments.
4. Fulfillment: products, baskets, stock, orders, subscription calendars, cutoffs and delivery windows. Validate timezone boundaries, missing quantities and status transitions.
5. Bottle lifecycle: delivered milk quantities, holds, returns, lost/cracked review, notifications and release. Resolve changed deposit rules before approving regression expectations.
6. Services: GauMali slots, capacity, assignment, cart and payment; support attachments; FAQs; HFC CRM and delegated actions.
7. Farm operations: livestock, milk yield, feed, health, breeding, workers, veterinary, assignments and points.
8. Reporting and configuration: dashboard totals, export, templates, Azure uploads/notifications, Redis failure/invalidation and settings.
9. UI journeys and accessibility on web plus native iOS/Android; isolated replica-set integration; staging load/security checks after a separate approved environment is available.

## Safety and exit criteria
No production business logic changes. No production DB, credentials or customer data. Offline suites block socket connections and dotenv loading. Each suite runs in its own process. Any failure blocks the QA job. Skips are NOT_TESTED, never passes. Release requires critical journeys, authorization and payment concurrency tests passing plus browser/native and replica-set verification; current scaffold alone is not release certification.

## Scope limitations
Inventory-generated cases are reviewable coverage obligations, not evidence of executable coverage. Static route discovery does not resolve all mounted prefixes or dynamic registrations. Existing tests must be assessed for assertion quality. Real replica-set transactions, Azure compatibility, payment sandbox, browser/native E2E and load baselines remain NOT_TESTED until executed.
