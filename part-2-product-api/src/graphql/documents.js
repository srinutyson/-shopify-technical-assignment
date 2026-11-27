
export const PRODUCTS_QUERY = `#graphql
  query Products($first: Int!, $after: String, $query: String) {
    products(
      first: $first
      after: $after
      query: $query
      sortKey: TITLE
    ) {
      nodes {
        id
        title
        description
        status
        vendor
        productType
        tags
        createdAt
        updatedAt

        variants(first: 100) {
          nodes {
            id
            title
            sku
            price
            compareAtPrice
            inventoryItem {
              id
              tracked
            }
          }
          pageInfo {
            hasNextPage
            endCursor
          }
        }
      }

      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

export const PRODUCT_DETAILS_QUERY = `#graphql
  query ProductDetails($id: ID!) {
    product(id: $id) {
      id
      title
      description
      status
      vendor
      productType
      tags
      createdAt
      updatedAt

      variants(first: 100) {
        nodes {
          id
          title
          sku
          price
          compareAtPrice

          inventoryItem {
            id
            tracked

            inventoryLevels(first: 100) {
              nodes {
                location {
                  id
                  name
                }

                quantities(names: ["available"]) {
                  name
                  quantity
                }
              }
            }
          }
        }

        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`;

export const LOCATIONS_QUERY = `#graphql
  query Locations {
    locations(first: 100) {
      nodes {
        id
        name
      }
    }
  }
`;

export const PRODUCT_CREATE_MUTATION = `#graphql
  mutation ProductCreate($product: ProductCreateInput!) {
    productCreate(product: $product) {
      product {
        id
        title
        status

        variants(first: 1) {
          nodes {
            id
            price
            compareAtPrice
            sku

            inventoryItem {
              id
              tracked
            }
          }
        }
      }

      userErrors {
        field
        message
      }
    }
  }
`;

export const PRODUCT_UPDATE_MUTATION = `#graphql
  mutation ProductUpdate($product: ProductUpdateInput!) {
    productUpdate(product: $product) {
      product {
        id
        title
        description
        status
        vendor
        productType
        tags
        updatedAt
      }

      userErrors {
        field
        message
      }
    }
  }
`;

export const PRODUCT_VARIANTS_UPDATE_MUTATION = `#graphql
  mutation ProductVariantsUpdate(
    $productId: ID!
    $variants: [ProductVariantsBulkInput!]!
  ) {
    productVariantsBulkUpdate(
      productId: $productId
      variants: $variants
    ) {
      productVariants {
        id
        title
        sku
        price
        compareAtPrice
      }

      userErrors {
        field
        message
      }
    }
  }
`;

export const INVENTORY_ITEM_UPDATE_MUTATION = `#graphql
  mutation InventoryItemUpdate($id: ID!, $input: InventoryItemInput!) {
    inventoryItemUpdate(id: $id, input: $input) {
      inventoryItem {
        id
        sku
        tracked
      }

      userErrors {
        field
        message
      }
    }
  }
`;

export const INVENTORY_ACTIVATE_MUTATION = `#graphql
  mutation InventoryActivate(
    $inventoryItemId: ID!
    $locationId: ID!
    $available: Int!
    $idempotencyKey: String!
  ) {
    inventoryActivate(
      inventoryItemId: $inventoryItemId
      locationId: $locationId
      available: $available
    ) @idempotent(key: $idempotencyKey) {
      inventoryLevel {
        id

        quantities(names: ["available"]) {
          name
          quantity
        }

        item {
          id
        }

        location {
          id
        }
      }

      userErrors {
        field
        message
      }
    }
  }
`;

export const INVENTORY_SET_QUANTITIES_MUTATION = `#graphql
  mutation InventorySetQuantities(
    $input: InventorySetQuantitiesInput!
    $idempotencyKey: String!
  ) {
    inventorySetQuantities(input: $input)
      @idempotent(key: $idempotencyKey) {

      inventoryAdjustmentGroup {
        id
        reason

        changes {
          name
          delta
          quantityAfterChange
        }
      }

      userErrors {
        code
        field
        message
      }
    }
  }
`;
