# Part 2 — Shopify Product Management API

Node.js and Express API for Shopify product, variant, and inventory management using the Shopify Admin GraphQL API. It also receives and persists authenticated product-update webhook deliveries.

## Stack and design

- Node.js (ES modules) and Express 5.
- Shopify Admin GraphQL API, using the version configured in `SHOPIFY_API_VERSION` (the development app used `2026-10`).
- Shopify Client Credentials Grant for the authorized development store; access tokens are cached in memory with an expiry buffer and refreshed when required.
- Zod request/environment validation, Helmet security headers, Express rate limiting, Pino logging, and SQLite webhook persistence.
- No access tokens or client secrets are hardcoded. Keep `.env` local and commit only `.env.example`.

## Requirements

- Node.js 22.12 or later and npm.
- An authorized Shopify development store and a Shopify app configured for the same organization/store relationship required by Client Credentials Grant.
- App scopes used in the development store: `write_products`, `write_inventory`, and `read_locations`. Product read access is included with `write_products`; `read_locations` allows location lookup for inventory operations.

## Configuration

Copy `.env.example` to `.env` and fill the values locally. Never commit `.env`.

Required configuration includes the Shopify shop domain, client ID, client secret, and Admin API version. The sample file also documents the local logging/database settings used by this project. Do not paste secret values into issue reports or screenshots.

## Install and run

```bash
npm install
npm run dev
```

The API starts on port `3000`. The health route is `GET http://localhost:3000/health`.

For a normal non-watch run:

```bash
npm start
```

## Shopify connection smoke test

```bash
node scripts/test-shopify-connection.js
```

This checks that the configured app can obtain an access token and query the development store through the configured Admin GraphQL API version.

## API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Service health |
| GET | `/api/products` | List products with cursor pagination and status filtering |
| POST | `/api/products` | Create a product with product fields and an initial variant |
| PUT | `/api/products/:id` | Update product fields, variant pricing, and inventory quantity |
| POST | `/api/webhooks/products-update` | Verify and persist a Shopify product-update webhook |

Detailed request/response examples are in [`docs/API.md`](docs/API.md). A Postman collection is in [`postman/Shopify-Product-Management.postman_collection.json`](postman/Shopify-Product-Management.postman_collection.json).

## Example requests

### List products

```bash
curl "http://localhost:3000/api/products?first=10&status=ACTIVE"
```

Use the returned `nextCursor` as the `after` parameter on the next request. `first` controls page size; `status` filters Shopify product status.

### Create a product

```bash
curl -i -X POST "http://localhost:3000/api/products" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "API Integration Test Product",
    "descriptionHtml": "<p>Created through the product API.</p>",
    "vendor": "BeanCraft",
    "productType": "API Test",
    "tags": ["api-test", "backend"],
    "status": "DRAFT",
    "variant": {
      "price": "12.50",
      "compareAtPrice": "15.00",
      "sku": "API-TEST-001",
      "tracked": true
    }
  }'
```

### Update a product, variant price, and inventory

```bash
curl -i -X PUT "http://localhost:3000/api/products/PRODUCT_ID" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "API Integration Test Product - Updated",
    "descriptionHtml": "<p>Updated through the product API.</p>",
    "status": "DRAFT",
    "variant": {
      "id": "gid://shopify/ProductVariant/VARIANT_ID",
      "price": "13.50",
      "compareAtPrice": "16.00"
    },
    "inventory": {
      "variantId": "gid://shopify/ProductVariant/VARIANT_ID",
      "locationId": "gid://shopify/Location/LOCATION_ID",
      "availableQuantity": 25
    }
  }'
```

Inventory is not updated as a product field. The service resolves the variant's inventory item and applies the appropriate inventory operation with an explicit Shopify location.

## Webhook configuration and test

The `products/update` subscription is registered by:

```bash
node scripts/register-product-update-webhook.js https://YOUR-HTTPS-TUNNEL-URL
```

The script registers the callback URL `/api/webhooks/products-update`. The Express route captures the raw body, verifies `X-Shopify-Hmac-Sha256` using the app client secret, validates the shop/topic/payload, and records delivery IDs in SQLite for duplicate protection. For a real test, update a product in Shopify Admin or call the PUT endpoint while the HTTPS tunnel and server are running. Shopify must be able to reach the HTTPS callback.

The Part 3 Master Logs service uses a separate port (`3001`) and a separate webhook subscription endpoint.

## Part 3 theme/deployment event demonstration

The separate `part-3-master-logs` service includes a localhost-only simulated Git/CI deployment source. Start the Part 3 service with `cd part-3-master-logs && npm start`, open `http://127.0.0.1:3001`, and use **Simulate a Git/CI deployment**. The resulting activity is classified as `Themes and code` / `deployed` with source `Simulated Git/CI deployment` and actor type `Deployment pipeline`. This is an explicitly labelled prototype simulation, not a real GitHub Actions, GitLab CI, or Shopify Theme Editor integration. Its endpoint rejects non-loopback requests.

Run the Part 3 unit tests from `part-3-master-logs` with `npm test`.

## Reliability and security

- Environment validation prevents the app from starting with missing required configuration.
- Request bodies are validated before Shopify mutations.
- GraphQL errors and Shopify user errors are converted to controlled API failures.
- The GraphQL service handles token refresh, transient network/server failures, and Shopify throttling with bounded retry behavior. Mutation retries are restricted to cases considered safe by the service.
- Rate limiting and Helmet are enabled.
- Pino logs operational request details without intentionally logging access tokens or client secrets.
- Webhook HMAC is calculated from the raw request body; parsed/re-serialized JSON must not be used for signature verification.
- `.env`, SQLite databases, and `node_modules` are ignored by Git.

## Test results recorded during development

- Shopify connection query succeeded and returned the four initial BeanCraft products.
- `GET /api/products` returned the active products; cursor pagination was exercised with a two-item first page.
- `POST /api/products` returned HTTP `201` and created the API integration test product with a configured variant.
- `PUT /api/products/:id` returned HTTP `200`; the title and variant price were updated and available inventory was set to 25 at the Shop location.
- The product-update webhook subscription was registered successfully. The receiver's HMAC/idempotency implementation is included; retain the server logs and SQLite delivery record as additional evidence if available.

## Project structure

```text
part-2-product-api/
  scripts/       Shopify connection and webhook registration scripts
  src/config/    environment configuration
  src/controllers/
  src/graphql/   Admin GraphQL documents
  src/middleware/
  src/routes/
  src/schemas/   Zod request schemas
  src/services/  Shopify auth, GraphQL, product and webhook storage
  data/          runtime SQLite data (not committed)
  part-3-master-logs/  Part 3 centralized activity log prototype
```

## API version and platform notes

The Admin GraphQL version is configured explicitly through `SHOPIFY_API_VERSION`; the development store was tested using `2026-10`. Inventory requires separate inventory-item/location-aware operations. Webhook payloads may not identify the human actor and are not a substitute for Shopify audit/event data.
