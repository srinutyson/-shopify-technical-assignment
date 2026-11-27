# Demo and Submission Checklist

## Evidence already captured during development

- [x] Product update appears in Master Logs dashboard.
- [x] Collection update appears in Master Logs dashboard.
- [ ] Simulated Git/CI deployment appears under `Themes and code` with actor type `Deployment pipeline` (run the local demo form).
- [x] Dashboard shows store domain, category, actor attribution (`Unknown`), source, and IST time.
- [x] Shopify subscriptions for product update, collection create, and collection update registered.
- [x] Part 2 GET product list and cursor pagination exercised.
- [x] Part 2 product creation returned HTTP 201.
- [x] Part 2 product/variant/inventory update returned HTTP 200.

## Capture before submission

1. Screenshot the Master Logs dashboard with the product and collection activity rows visible.
2. Use the **Simulate a Git/CI deployment** form (local dashboard only), then capture the `Themes and code` activity row and its details. This demonstrates the assignment's requested simulated theme/deployment event source.
3. Open one activity's **Details** dialog and capture the store/topic, actor `Unknown`, timestamps, before-values unavailable, after snapshot, and source payload.
4. Capture the Shopify webhook subscription list or registration output. Redact store secrets and any credential material.
5. Capture the storefront homepage showing the four reusable listing types (products, collections, blog articles, and pages) and one mobile preview.
6. Capture terminal/API evidence for Part 2 GET, POST, and PUT responses. Hide tokens and secrets.

A separate collection-create event was subscribed and implemented but not captured in the dashboard screenshot evidence. The two demonstrated event paths (product update and collection update) satisfy a focused representative proof-of-concept; do not claim a third live demonstration unless captured.

## Suggested 60–90 second demo narration

1. Show the Shopify development store and make a small product or collection change.
2. Switch to the Master Logs dashboard and refresh. Point out store, category, action, actor, source, and IST timestamp.
3. Open Details. Explain delivery ID/event ID, raw payload preservation, and why before-values/actor are unavailable for this webhook source.
4. Show the filters and pagination.
5. Present the architecture diagram and state the production extensions: per-store OAuth, durable queue/retry/dead-letter, Shopify Events for actor enrichment, Git/CI for real Git/CI integration, tenant authorization, and configurable retention.

## Final Git checklist

- [ ] Confirm `.env` is ignored and not staged.
- [ ] Confirm runtime SQLite files are ignored and not staged.
- [ ] Review `git status` and `git diff --cached` before committing.
- [ ] Commit Part 3 as its own checkpoint after placing the updated files in the repository.
- [ ] Push only after confirming the remote repository is correct.
