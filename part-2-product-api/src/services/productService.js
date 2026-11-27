
import { randomUUID } from 'node:crypto';

import { shopifyGraphQL } from './shopifyGraphqlService.js';

import {
  PRODUCTS_QUERY,
  PRODUCT_DETAILS_QUERY,
  LOCATIONS_QUERY,
  PRODUCT_CREATE_MUTATION,
  PRODUCT_UPDATE_MUTATION,
  PRODUCT_VARIANTS_UPDATE_MUTATION,
  INVENTORY_ITEM_UPDATE_MUTATION,
  INVENTORY_ACTIVATE_MUTATION,
  INVENTORY_SET_QUANTITIES_MUTATION
} from '../graphql/documents.js';

class ShopifyMutationError extends Error {
  constructor(message, details = []) {
    super(message);
    this.name = 'ShopifyMutationError';
    this.statusCode = 422;
    this.details = details;
  }
}

function assertNoUserErrors(payload, operation) {
  const errors = payload?.userErrors ?? [];

  if (errors.length > 0) {
    throw new ShopifyMutationError(
      `${operation} failed.`,
      errors
    );
  }
}

function toShopifyGid(value, resourceType) {
  const id = String(value).trim();

  if (id.startsWith(`gid://shopify/${resourceType}/`)) {
    return id;
  }

  if (/^\d+$/.test(id)) {
    return `gid://shopify/${resourceType}/${id}`;
  }

  const error = new Error(`Invalid Shopify ${resourceType} ID.`);
  error.statusCode = 400;
  throw error;
}

function notFound(resource) {
  const error = new Error(`${resource} was not found.`);
  error.statusCode = 404;
  return error;
}

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

export async function getProductById(productId) {
  const id = toShopifyGid(productId, 'Product');

  const data = await shopifyGraphQL(PRODUCT_DETAILS_QUERY, { id });

  if (!data.product) {
    throw notFound('Product');
  }

  return data.product;
}

export async function listProducts({ first, after, status }) {
  const query = status
    ? `status:${status.toLowerCase()}`
    : null;

  const data = await shopifyGraphQL(PRODUCTS_QUERY, {
    first,
    after: after ?? null,
    query
  });

  return {
    products: data.products.nodes,
    pageInfo: data.products.pageInfo
  };
}

async function updateInventoryItem(inventoryItemId, input) {
  const data = await shopifyGraphQL(
    INVENTORY_ITEM_UPDATE_MUTATION,
    {
      id: inventoryItemId,
      input
    }
  );

  assertNoUserErrors(
    data.inventoryItemUpdate,
    'Inventory item update'
  );

  return data.inventoryItemUpdate.inventoryItem;
}

async function getLocation(locationId) {
  const id = toShopifyGid(locationId, 'Location');

  const data = await shopifyGraphQL(LOCATIONS_QUERY);

  const location = data.locations.nodes.find(
    (item) => item.id === id
  );

  if (!location) {
    const error = new Error(
      'The requested location does not exist or is not accessible.'
    );

    error.statusCode = 400;
    throw error;
  }

  return location;
}

function findVariant(product, variantId) {
  const variants = product.variants.nodes;

  if (variantId) {
    const id = toShopifyGid(variantId, 'ProductVariant');

    const variant = variants.find((item) => item.id === id);

    if (!variant) {
      throw notFound('Product variant belonging to this product');
    }

    return variant;
  }

  if (variants.length !== 1 || product.variants.pageInfo.hasNextPage) {
    throw badRequest(
      'Specify variantId when updating a product with multiple variants.'
    );
  }

  return variants[0];
}

/**
 * Sets the absolute available quantity at a specific location.
 * Uses CAS protection when an inventory level already exists.
 */
async function setInventoryQuantity({
  productId,
  variantId,
  locationId,
  availableQuantity
}) {
  let product = await getProductById(productId);

  let variant = findVariant(product, variantId);
  const inventoryItemId = variant.inventoryItem.id;
  const location = await getLocation(locationId);

  if (!variant.inventoryItem.tracked) {
    await updateInventoryItem(inventoryItemId, {
      tracked: true
    });

    product = await getProductById(productId);
    variant = findVariant(product, variant.id);
  }

  const levels = variant.inventoryItem.inventoryLevels.nodes;

  const existingLevel = levels.find(
    (level) => level.location.id === location.id
  );

  const idempotencyKey = randomUUID();

  if (existingLevel) {
    const currentAvailable =
      existingLevel.quantities.find(
        (quantity) => quantity.name === 'available'
      )?.quantity ?? 0;

    const data = await shopifyGraphQL(
      INVENTORY_SET_QUANTITIES_MUTATION,
      {
        idempotencyKey,

        input: {
          name: 'available',
          reason: 'correction',

          referenceDocumentUri:
            `beancraft://inventory-updates/${idempotencyKey}`,

          quantities: [
            {
              inventoryItemId,
              locationId: location.id,
              quantity: availableQuantity,
              changeFromQuantity: currentAvailable
            }
          ]
        }
      },
      { idempotent: true }
    );

    assertNoUserErrors(
      data.inventorySetQuantities,
      'Inventory quantity update'
    );
  } else {
    const data = await shopifyGraphQL(
      INVENTORY_ACTIVATE_MUTATION,
      {
        inventoryItemId,
        locationId: location.id,
        available: availableQuantity,
        idempotencyKey
      },
      { idempotent: true }
    );

    assertNoUserErrors(
      data.inventoryActivate,
      'Inventory activation'
    );
  }

  return {
    location,
    variantId: variant.id,
    availableQuantity
  };
}

export async function createProduct(input) {
  const productInput = {
    title: input.title,
    status: input.status
  };

  if (input.descriptionHtml !== undefined) {
    productInput.descriptionHtml = input.descriptionHtml;
  }

  if (input.vendor !== undefined) {
    productInput.vendor = input.vendor;
  }

  if (input.productType !== undefined) {
    productInput.productType = input.productType;
  }

  if (input.tags !== undefined) {
    productInput.tags = input.tags;
  }

  const created = await shopifyGraphQL(
    PRODUCT_CREATE_MUTATION,
    { product: productInput }
  );

  assertNoUserErrors(created.productCreate, 'Product creation');

  const product = created.productCreate.product;

  if (!product) {
    throw new Error('Shopify did not return the created product.');
  }

  const variant = product.variants.nodes[0];

  if (!variant?.inventoryItem?.id) {
    throw new Error(
      'Shopify did not return the initial product variant.'
    );
  }

  const variantSettings = input.variant ?? {};

  const variantUpdate = {
    id: variant.id
  };

  if (variantSettings.price !== undefined) {
    variantUpdate.price = variantSettings.price;
  }

  if (variantSettings.compareAtPrice !== undefined) {
    variantUpdate.compareAtPrice =
      variantSettings.compareAtPrice;
  }

  if (
    variantUpdate.price !== undefined ||
    variantUpdate.compareAtPrice !== undefined
  ) {
    const result = await shopifyGraphQL(
      PRODUCT_VARIANTS_UPDATE_MUTATION,
      {
        productId: product.id,
        variants: [variantUpdate]
      }
    );

    assertNoUserErrors(
      result.productVariantsBulkUpdate,
      'Initial variant pricing update'
    );
  }

  const inventoryInput = {
    tracked: variantSettings.tracked ?? true
  };

  if (variantSettings.sku !== undefined) {
    inventoryInput.sku = variantSettings.sku;
  }

  await updateInventoryItem(
    variant.inventoryItem.id,
    inventoryInput
  );

  let inventoryResult = null;

  if (variantSettings.initialInventory) {
    inventoryResult = await setInventoryQuantity({
      productId: product.id,
      variantId: variant.id,
      locationId: variantSettings.initialInventory.locationId,
      availableQuantity:
        variantSettings.initialInventory.availableQuantity
    });
  }

  const finalProduct = await getProductById(product.id);

  return {
    product: finalProduct,
    inventory: inventoryResult
  };
}

export async function updateProduct(productId, input) {
  const id = toShopifyGid(productId, 'Product');

  const productInput = { id };

  for (const field of [
    'title',
    'descriptionHtml',
    'vendor',
    'productType',
    'tags',
    'status'
  ]) {
    if (input[field] !== undefined) {
      productInput[field] = input[field];
    }
  }

  const hasProductFields = Object.keys(productInput).length > 1;

  if (hasProductFields) {
    const result = await shopifyGraphQL(
      PRODUCT_UPDATE_MUTATION,
      { product: productInput }
    );

    assertNoUserErrors(
      result.productUpdate,
      'Product update'
    );

    if (!result.productUpdate.product) {
      throw notFound('Product');
    }
  }

  let inventoryResult = null;

  if (input.variant || input.inventory) {
    const product = await getProductById(id);

    if (input.variant?.id && input.inventory?.variantId) {
      const variantId = toShopifyGid(
        input.variant.id,
        'ProductVariant'
      );

      const inventoryVariantId = toShopifyGid(
        input.inventory.variantId,
        'ProductVariant'
      );

      if (variantId !== inventoryVariantId) {
        throw badRequest(
          'Variant IDs in variant and inventory updates must match.'
        );
      }
    }

    const requestedVariantId =
      input.inventory?.variantId ?? input.variant?.id;

    const variant = findVariant(product, requestedVariantId);

    if (input.variant) {
      const variantUpdate = {
        id: variant.id
      };

      if (input.variant.price !== undefined) {
        variantUpdate.price = input.variant.price;
      }

      if (input.variant.compareAtPrice !== undefined) {
        variantUpdate.compareAtPrice =
          input.variant.compareAtPrice;
      }

      if (
        variantUpdate.price !== undefined ||
        variantUpdate.compareAtPrice !== undefined
      ) {
        const result = await shopifyGraphQL(
          PRODUCT_VARIANTS_UPDATE_MUTATION,
          {
            productId: id,
            variants: [variantUpdate]
          }
        );

        assertNoUserErrors(
          result.productVariantsBulkUpdate,
          'Variant pricing update'
        );
      }

      if (
        input.variant.sku !== undefined ||
        input.variant.tracked !== undefined
      ) {
        await updateInventoryItem(
          variant.inventoryItem.id,
          {
            sku: input.variant.sku,
            tracked:
              input.variant.tracked ??
              variant.inventoryItem.tracked
          }
        );
      }
    }

    if (input.inventory) {
      inventoryResult = await setInventoryQuantity({
        productId: id,
        variantId: variant.id,
        locationId: input.inventory.locationId,
        availableQuantity: input.inventory.availableQuantity
      });
    }
  }

  return {
    product: await getProductById(id),
    inventory: inventoryResult
  };
}
