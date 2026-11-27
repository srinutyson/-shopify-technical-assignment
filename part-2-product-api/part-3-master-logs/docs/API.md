# Master Logs API

Base URL for local development: `http://localhost:3001`

## `GET /health`

Returns service status.

```json
{
  "success": true,
  "service": "Shopify Master Logs",
  "status": "running"
}
```

## `GET /api/stores`

Returns registered store metadata. The prototype seeds one development store from `SHOPIFY_SHOP_DOMAIN`.

## `POST /webhooks/shopify`

Shopify HTTPS webhook receiver. It requires the raw JSON request body and these headers:

- `X-Shopify-Hmac-Sha256`
- `X-Shopify-Topic`
- `X-Shopify-Shop-Domain`
- `X-Shopify-Webhook-Id`
- `X-Shopify-Event-Id` (retained when supplied)
- `X-Shopify-Triggered-At` (preferred event timestamp when supplied)
- `X-Shopify-API-Version` (retained when supplied)

Supported topics: `products/update`, `collections/create`, `collections/update`.

Responses:

- `200`: processed or duplicate delivery (response body distinguishes `duplicate`). Unsupported topics are acknowledged and ignored after HMAC verification.
- `400`: invalid JSON or missing delivery ID.
- `401`: HMAC mismatch.
- `404`: shop domain has not been registered.
- `500`: persistence failure; Shopify can retry the delivery.

Example success body:

```json
{
  "success": true,
  "duplicate": false,
  "message": "Activity stored."
}
```

## `GET /api/activities`

Returns a page of normalized activities, newest event occurrence first.

| Query parameter | Type | Description |
|---|---|---|
| `store` | string | Exact `myshopify.com` domain |
| `category` | string | `Products` or `Collections` |
| `action` | string | `created` or `updated` |
| `actorType` | string | `Unknown`, `Staff`, `Collaborator`, `App`, `API integration`, or `Deployment pipeline` |
| `search` | string | Partial resource name, resource ID, or description match |
| `from` | ISO timestamp | Inclusive event-time lower bound |
| `to` | ISO timestamp | Inclusive event-time upper bound |
| `page` | integer | 1-based page number; defaults to 1 |
| `limit` | integer | Page size from 1 to 100; defaults to 25 |

Example:

```bash
curl "http://localhost:3001/api/activities?category=Products&actorType=Unknown&page=1&limit=25"
```

The response contains `success`, `items`, `total`, `page`, `limit`, and `totalPages`.

## `GET /api/activities/summary`

Returns aggregate counts using the same store/category/action/actorType/search/from/to filters as the list endpoint. It is not limited by the current page.

Example:

```bash
curl "http://localhost:3001/api/activities/summary?category=Products"
```

Response shape:

```json
{
  "success": true,
  "data": {
    "totalActivities": 1,
    "unknownActors": 1,
    "connectedStores": 1
  }
}
```

## `GET /api/activities/:id`

Returns one activity record, including normalized metadata, nullable `before`, available `after` snapshot, and original `payload`. Returns `404` when the ID is not found.

Example:

```bash
curl "http://localhost:3001/api/activities/ACTIVITY_ID"
```

## Timestamps and actor data

All timestamps are stored in UTC ISO-8601 form. The browser converts them to `Asia/Kolkata` (IST). If Shopify supplies no actor identity, actor fields are `Unknown`. Before-values remain `null` unless an event source provides a reliable prior state.
