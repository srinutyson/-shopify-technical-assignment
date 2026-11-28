# Part 3 — Shopify Master Logs (Proof of Concept)

A focused multi-store activity-log prototype for Shopify. It receives three Shopify resource webhook topics, verifies their signatures, classifies and normalizes activity, stores events in SQLite, and displays them in a searchable dashboard. It also includes a clearly labelled, localhost-only simulated Git/CI deployment source for theme/code activity.

## Implemented scope

| Shopify topic | Dashboard category | Action | Demonstration status |
|---|---|---|---|
| `products/update` | Products | Updated | Received and visible in dashboard |
| `collections/create` | Collections | Created | Registered and implemented; create-event demo not yet captured |
| `collections/update` | Collections | Updated | Received and visible in dashboard |

A fourth activity source, `deployment/simulated`, is implemented through a local-only demo endpoint. It records commit SHA, branch, environment, target theme, actor type `Deployment pipeline`, and source `Simulated Git/CI deployment`. It is explicitly a simulation; it is not presented as a real GitHub Actions or Shopify Theme Editor webhook.

The prototype connects the development store configured in the Part 2 `.env` file. The relational data model supports multiple store rows. The live OAuth onboarding of multiple shops is a production extension, not claimed as implemented in this single-store proof of concept.

## 1. Requirements

- Node.js 22.12 or later.
- Part 2 backend installed with its dependencies and `.env` file.
- `SHOPIFY_SHOP_DOMAIN`, `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET`, and `SHOPIFY_API_VERSION` configured in `part-2-product-api/.env`.
- Shopify app product read access. The configured app has `write_products`, `write_inventory`, and `read_locations`; `write_products` includes the product read permission required by the collection webhook topics.
- A public HTTPS endpoint for Shopify webhook delivery during local development. Cloudflare Quick Tunnel is used for the demonstration only.

This module reuses `express`, `helmet`, `dotenv`, and `better-sqlite3` from Part 2. It loads the Part 2 `.env` one directory above its own folder.

## 2. Run the service

From `part-2-product-api`:

```bash
cd part-3-master-logs
npm start
```

The dashboard is at `http://localhost:3001`. The health endpoint is `http://localhost:3001/health`; the webhook receiver is `POST http://localhost:3001/webhooks/shopify`.

The SQLite database is created automatically at `part-3-master-logs/data/master-logs.sqlite`. The database is runtime data and must not be committed.

## 3. Webhook setup

Expose port `3001` through HTTPS:

```bash
cloudflared tunnel --url http://localhost:3001
```

Keep the tunnel running. In another terminal, from `part-2-product-api/part-3-master-logs`, register the subscriptions once:

```bash
npm run register-webhooks -- https://YOUR-NEW-TUNNEL.trycloudflare.com
```

The registration script reads the existing Part 2 `.env`, requests an app access token using the configured Client Credentials Grant, and registers `PRODUCTS_UPDATE`, `COLLECTIONS_CREATE`, and `COLLECTIONS_UPDATE` to `/webhooks/shopify`. It creates subscriptions; do not run it repeatedly unless additional subscriptions are intended.

The Part 2 product webhook remains separate and continues to use port `3000` and its own tunnel.

## 4. Dashboard features

- Connected-store list and store filter.
- Category, action, and actor-type filters.
- A localhost-only form to record a simulated Git/CI deployment event under the `Themes and code` category.
- Actor-type filter (`Unknown`, `Staff`, `Collaborator`, `App`, `API integration`, `Deployment pipeline`). Shopify resource webhook records currently use `Unknown` where the topic does not provide actor data; simulated deployment records use `Deployment pipeline`.
- Search by resource name, resource ID, or activity description.
- From/to time filters, displayed in IST.
- Offset pagination and an activity detail dialog.
- Activity summary counts across all matching records, not only the current page.
- Details include store, resource, category/action, actor, source, event/delivery IDs, API version, occurrence/receipt times, available event values, and the raw webhook payload.

Open `http://localhost:3001` and click **Refresh** after generating an event in Shopify Admin.

## 5. API reference

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Service health |
| POST | `/webhooks/shopify` | Verify, normalize, deduplicate, and store a supported Shopify webhook |
| POST | `/api/deployments/simulate` | Record a simulated Git/CI deployment event; localhost requests only |
| GET | `/api/stores` | List registered stores |
| GET | `/api/activities` | List filtered and paginated activity |
| GET | `/api/activities/summary` | Summary totals for the same filters |
| GET | `/api/activities/:id` | Retrieve one activity and its payload details |

Supported list/summary query parameters: `store`, `category`, `action`, `actorType`, `search`, `from`, and `to`. List pagination uses `page` and `limit` (maximum 100). Date filters accept ISO-8601 timestamps. The dashboard converts its date input values to ISO timestamps before sending them.

The deployment simulation endpoint is deliberately restricted to direct localhost browser requests. The Shopify webhook route is the only route accepted through a public tunnel; forwarded requests to the dashboard and `/api/*` routes are rejected using proxy client-IP headers. The simulator also checks the request host and socket peer. It is a prototype event source required to demonstrate theme/deployment activity; a production implementation would verify signed Git-provider/CI webhooks. See [`docs/API.md`](docs/API.md), [`docs/DATA_MODEL.md`](docs/DATA_MODEL.md), and [`openapi.yaml`](openapi.yaml) for detail. A Postman collection is in [`postman/Shopify-Master-Logs.postman_collection.json`](postman/Shopify-Master-Logs.postman_collection.json).

## 6. Data model and idempotency

- `stores`: one row per `shop_domain`.
- `activity_logs`: normalized classification, resource identity, actor/source, event/delivery identifiers, event and receipt timestamps, optional before/after JSON, API version, and original payload.
- `webhook_id` is unique to prevent processing the same delivery twice.
- `(event_id, topic)` is unique when the Shopify event ID is supplied, to prevent storing the same merchant action/topic more than once.

Shopify documents `X-Shopify-Webhook-Id` as a unique delivery identifier and `X-Shopify-Event-Id` as an identifier shared by deliveries caused by the same merchant action. The application retains both. The unique constraints provide idempotent persistence.

Timestamps are stored as UTC ISO-8601 strings. The dashboard converts them to `Asia/Kolkata` (IST). `occurred_at` uses Shopify's trigger timestamp when present, then the resource timestamp in the payload, and finally the receiver time as a fallback. `received_at` always records the server receipt time.

## 7. Architecture

```mermaid
flowchart LR
  A[Shopify development store] -->|HTTPS webhook| I[Webhook endpoint]
  B[Additional stores - production design] -.->|HTTPS webhook| I
  I --> H[Raw-body HMAC verification]
  H --> V[Validate shop, topic and payload]
  V --> D[Idempotency checks]
  D --> N[Normalize category, action, resource, actor and timestamps]
  N --> DB[(SQLite proof-of-concept database)]
  DB --> API[Activity list, summary and detail APIs]
  API --> UI[Master Logs dashboard]
  S[Shopify Events - future actor enrichment] -.-> N
  G[Local Git/CI deployment simulator] -->|localhost-only demo event| I
  R[Real Git provider / CI webhooks - production integration] -.-> I
  Q[Durable queue and retry workers - production] -.-> N
```

The editable diagrams are `docs/architecture.mmd` and `docs/architecture.dot`; rendered SVG and PNG versions are included.

### Event-processing sequence

1. Shopify sends the webhook to the HTTPS endpoint.
2. Express captures the unmodified request body. The handler computes HMAC-SHA256 using the app client secret and compares it to `X-Shopify-Hmac-Sha256` before trusting the payload.
3. The handler reads the topic and shop domain and accepts only registered stores and the three supported topics.
4. The handler parses the JSON body and validates that it is an object with a positive numeric Shopify resource ID, then identifies the resource, assigns category/action/source, and extracts a timestamp.
5. SQLite inserts the normalized activity and raw payload. Unique delivery/event keys make repeat processing idempotent.
6. Dashboard APIs provide filtered/paginated records and summary metrics. The UI renders timestamps in IST.

For theme/deployment coverage, the local dashboard form posts a validated deployment record to `/api/deployments/simulate`. The endpoint only accepts loopback requests, sets the source and actor type explicitly, and persists the event through the same activity model. It does not claim a real deployment occurred.

## 8. Actor attribution and before/after accuracy

The product and collection resource webhook payloads used here do not reliably identify the human staff member, collaborator, app, or API integration that initiated the action. The prototype therefore stores `actor_name = Unknown` and `actor_type = Unknown`. It never labels the store owner as the actor by assumption.

The payload gives the resource values available at event time; it does not guarantee a previous-state snapshot. The prototype stores the available values as an after/event snapshot and leaves before-values `null`. A production diff requires a prior snapshot, richer event/audit source, or a carefully timed resource fetch. Deletions need a snapshot captured before the resource disappears.

## 9. Reliability, privacy, and production roadmap

**Implemented in the proof of concept:** HMAC verification, allow-listed topic classification, registered-shop validation, raw payload persistence, unique delivery/event keys, UTC event/receipt timestamps, pagination, and explicit unknown attribution.

**Not implemented and not claimed:** durable queue, retry worker, dead-letter queue, OAuth onboarding/disconnection for multiple shops, user authentication/tenant authorization for the dashboard, automatic retention purge, export, and multi-region operations.

Production extensions:

1. Add a durable queue (for example, SQS or Redis-backed workers) between receipt and normalization; acknowledge only after durable enqueue. Retry transient failures with exponential backoff and route exhausted jobs to a dead-letter queue.
2. Use per-shop OAuth installation, encrypted token storage/secret references, least-privilege scopes, and authenticated tenant-scoped dashboard access. Disconnect should revoke the shop installation and stop subscriptions.
3. Process events idempotently and tolerate out-of-order delivery. Retain both `occurred_at` and `received_at`; do not assume arrival order is event order. Add resource-version/snapshot reconciliation where needed.
4. Add Shopify Events/audit-event sources where the app has supported access to improve actor attribution. Replace the prototype simulator with verified Git-provider/CI webhooks for real branch, commit, author, deployment, and target-theme evidence.
5. Move to managed PostgreSQL for larger workloads, partition/index high-volume logs, and monitor ingestion lag, retries, webhook failures, and dead-letter counts.
6. Adopt a configurable retention policy. Proposed baseline: 90 days of queryable activity, then archive or delete according to merchant policy and applicable privacy obligations. The current proof of concept retains records until the local SQLite database is manually removed.

The Cloudflare Quick Tunnel is temporary development infrastructure. The dashboard and API have no end-user authentication in this proof of concept. A proxy-header guard blocks the dashboard and API when reached through the Cloudflare tunnel; the signed Shopify webhook route remains publicly reachable. Do not use the local-only simulator or dashboard as a production service, and do not place sensitive/customer data in test events.

## 10. Demo evidence

The captured dashboard demonstration shows two persisted Shopify activities from the development store: a product update and a collection update. The `collections/create` topic is also registered and implemented, but a separate create-event screenshot was not captured. The local deployment simulator provides an additional explicit `Themes and code` activity; capture that row and its detail dialog after recording a simulated deployment. Capture a screenshot of the dashboard and one activity detail dialog for submission. Do not include secrets or customer personal data.

## 11. Shopify documentation

- [Webhook delivery verification](https://shopify.dev/docs/apps/build/webhooks/verify-deliveries)
- [Webhook delivery structure and headers](https://shopify.dev/docs/apps/build/webhooks/delivery-structure)
- [Admin GraphQL `webhookSubscriptionCreate`](https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/webhookSubscriptionCreate)
- [Webhook topics](https://shopify.dev/docs/api/admin-graphql/2026-10/enums/WebhookSubscriptionTopic)
