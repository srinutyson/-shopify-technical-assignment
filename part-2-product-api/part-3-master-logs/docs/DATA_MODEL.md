# Master Logs Data Model

## `stores`

| Column | Type | Meaning |
|---|---|---|
| `shop_domain` | TEXT, primary key | Canonical Shopify `myshopify.com` domain; tenant key |
| `store_name` | TEXT | Human-readable store name |
| `status` | TEXT | `connected` in this prototype |
| `connected_at` | TEXT | UTC timestamp when registered in this service |

## `activity_logs`

| Column | Type | Meaning |
|---|---|---|
| `id` | TEXT, primary key | Internal activity UUID |
| `shop_domain` | TEXT, foreign key | Store that emitted the event |
| `webhook_id` | TEXT, unique | Shopify delivery identifier or synthetic ingestion identifier for the local simulated deployment event |
| `event_id` | TEXT, nullable | Shopify merchant-action correlation identifier |
| `topic` | TEXT | Shopify topic such as `products/update`, or internal `deployment/simulated` |
| `category` | TEXT | Normalized dashboard category |
| `action` | TEXT | Normalized action: `created`, `updated`, or `deployed` for the simulated deployment source |
| `resource_type` | TEXT | Product, Collection, or Theme deployment |
| `resource_id` | TEXT, nullable | Shopify Admin GraphQL ID when included, otherwise payload ID |
| `resource_name` | TEXT, nullable | Product or collection title when supplied |
| `description` | TEXT | Human-readable activity summary |
| `actor_name` | TEXT | `Unknown` unless a supported source identifies the actor |
| `actor_type` | TEXT | `Unknown` for ordinary resource webhooks when not supplied; `Deployment pipeline` for the explicit local simulator |
| `source` | TEXT | `Shopify webhook` or `Simulated Git/CI deployment` |
| `occurred_at` | TEXT | Event time as UTC ISO-8601 |
| `received_at` | TEXT | Ingestion time as UTC ISO-8601 |
| `api_version` | TEXT, nullable | Shopify webhook payload API version header |
| `before_json` | TEXT, nullable | Previous snapshot; null when the webhook does not supply one |
| `after_json` | TEXT, nullable | Available event-time resource fields |
| `payload_json` | TEXT | Original JSON webhook payload for traceability |

## Constraints and indexes

- `webhook_id` is unique to prevent the same webhook delivery from being stored more than once.
- A partial unique index on `(event_id, topic)` prevents storing one merchant event/topic more than once when the event ID is present.
- `shop_domain` and `occurred_at` are indexed for store/time queries.
- `category` and `action` are indexed for dashboard filtering.
- `actor_type` is indexed for actor filter queries.

## Multi-store model

The domain key on each activity row keeps events tenant-associated. The proof of concept inserts one configured store at startup. A production onboarding service would create additional store records after Shopify OAuth authorization and store per-shop credentials in an encrypted secret store, not in this SQLite table.

## Retention

The proof of concept has no scheduled purge. Its SQLite database retains entries until manually removed. A proposed production baseline is 90 days of hot searchable data with merchant-configurable archive/deletion policy, data minimization, access controls, and auditable exports.
