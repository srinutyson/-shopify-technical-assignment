# Architecture Walkthrough — Interview Notes

## 1. How would multiple stores be onboarded, authenticated, and disconnected?

Each merchant installs the app through Shopify OAuth. The callback validates the OAuth response, records the canonical shop domain, requested scopes, installation state, and a reference to encrypted per-shop credentials. Webhook subscriptions are registered for that shop. Every webhook is associated with its `X-Shopify-Shop-Domain` and a tenant/store ID. Disconnect marks the store disconnected, revokes or deletes its credential reference, and removes webhook subscriptions where supported.

**Prototype boundary:** one development store is seeded from the existing Part 2 `.env` file. The `stores` table and foreign key on activities are multi-store ready; multi-shop OAuth onboarding is described but not implemented.

## 2. How are webhook deliveries verified, deduplicated, and processed?

The receiver preserves the raw body and verifies base64 HMAC-SHA256 using the Shopify app client secret before parsing or trusting the payload. It validates the topic allow-list and registered shop. The delivery ID is unique, and `(event_id, topic)` is also unique when an event ID exists. The handler normalizes the activity and stores the original payload. A production receiver should durably enqueue the delivery, acknowledge after enqueue, and process asynchronously.

## 3. How are late or out-of-order events handled?

The database stores the event occurrence time and the server receipt time separately. The dashboard orders by occurrence time, not arrival time. This makes delivery delay visible. A production pipeline should treat webhooks as at-least-once and unordered, use idempotency keys, preserve event history, and reconcile resource state when event ordering affects derived state. It should not blindly overwrite a newer snapshot with an older event.

## 4. How is the actor identified when the webhook has no user identity?

The system records `Unknown` rather than guessing. If Shopify Events/audit-event data is available to the app and contains an actor for the relevant event, an enrichment worker can correlate it using shop, resource, time window, and event identifiers. Custom app actions can record the authenticated app user directly. Actor attribution remains source-dependent and should include confidence/provenance.

## 5. How are theme code changes captured?

Separate three sources: Shopify Theme Editor actions, theme file/asset changes exposed by supported Shopify APIs/events, and Git/CI deployment events. **Prototype implementation:** the dashboard includes a localhost-only simulated deployment form. It validates a commit SHA, branch, environment, and target theme, then writes a clearly labelled `Themes and code` / `deployed` activity with actor type `Deployment pipeline` and source `Simulated Git/CI deployment`. This demonstrates the event shape and shared ingestion/persistence/dashboard path; it does not claim a real deployment occurred. **Production design:** replace this simulator with signed Git-provider/CI webhooks that capture repository, commit SHA, author, branch, build, deployment time, and target store/theme. This does not mean every edit in Shopify Admin is observable or that a Git deployment is equivalent to a Theme Editor edit.

## 6. How would the system scale?

Use a stateless ingestion service behind a load balancer, durable queue with retry and dead-letter handling, horizontally scaled consumers, managed PostgreSQL with appropriate tenant/time indexes or partitioning, object storage for archived raw payloads, cache/replicas for dashboard reads, and metrics for delivery lag/error rate/queue depth. Enforce per-tenant authorization on every list/detail/export query.

## 7. What is retained and who can access it?

Keep only required activity metadata and payload fields; avoid customer-sensitive data unless justified. Encrypt credentials, restrict raw payload access, audit exports, and enforce tenant-level authorization. Proposed baseline is 90 days of queryable records, with configurable archives/deletion under merchant policy. The prototype has no automated retention or dashboard authentication and is intended for local development demonstration only.

## Explicitly implemented versus proposed

| Capability | Status |
|---|---|
| Product update webhook | Implemented and demonstrated |
| Collection create/update webhooks | Implemented and subscriptions registered; collection update demonstrated |
| Theme/deployment activity | Localhost-only simulated Git/CI event source implemented; not a real provider integration |
| HMAC verification | Implemented |
| Delivery/event idempotency | Implemented with database unique constraints |
| Normalization and SQLite persistence | Implemented |
| Store/category/action/actor-type/date/search filters | Implemented |
| Pagination and detail view | Implemented |
| UTC storage and IST display | Implemented |
| Multiple stores | Data model supports it; OAuth onboarding not implemented |
| Shopify Events actor enrichment | Proposed |
| Real Git-provider/CI webhook integration | Proposed; the local simulation is implemented |
| Durable queue/retry/DLQ | Proposed |
| Dashboard authentication/tenant authorization | Proposed |
| Automated retention and export | Proposed |
