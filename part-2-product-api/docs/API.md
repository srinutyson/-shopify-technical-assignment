# Part 2 API Reference

Base URL: `http://localhost:3000`

## `GET /health`

Returns service name, configured Admin API version, and server timestamp.

## `GET /api/products`

Lists Shopify products through Admin GraphQL.

| Query | Description |
|---|---|
| `first` | Number of products to return in this page |
| `after` | Cursor returned by the previous response's `nextCursor` |
| `status` | Optional Shopify product status filter, for example `ACTIVE` |

Example:

```bash
curl "http://localhost:3000/api/products?first=10&status=ACTIVE"
```

The result includes product identity, title, description, status, vendor, product type/tags, variants, prices, inventory item metadata, and pagination information where available.

## `POST /api/products`

Creates a Shopify product and configures its initial variant.

Example JSON body:

```json
{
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
}
```

Expected successful status: `201 Created`.

## `PUT /api/products/:id`

Updates supported product attributes, an existing variant's pricing, and optionally inventory.

Example JSON body:

```json
{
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
}
```

Inventory operations use the variant's inventory item and a location. Do not treat available inventory as a normal product or variant field.

## `POST /api/webhooks/products-update`

Shopify `products/update` callback. The route requires the raw request body and validates `X-Shopify-Hmac-Sha256` before parsing/persisting the event. It also validates the webhook ID, shop domain, and topic and applies duplicate-delivery protection.

For integration testing, update a product in the configured Shopify development store while the server and HTTPS tunnel are running. The webhook registration script configures this callback.

## Error handling

Request validation errors return a client error response; missing records and Shopify user errors are handled by the route/service error mapping. Shopify authentication, throttling, GraphQL errors, network errors, and transient server errors are handled in the GraphQL service with bounded retry behavior. The API uses Helmet, request rate limiting, and structured logging.
