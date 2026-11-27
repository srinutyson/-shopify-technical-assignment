
import { z } from 'zod';

const moneySchema = z.coerce
  .number()
  .finite()
  .min(0)
  .max(10000000)
  .transform((value) => value.toFixed(2));

const compareAtPriceSchema = z.union([
  moneySchema,
  z.null()
]);

const tagSchema = z.string().trim().min(1).max(255);

const variantCreateSchema = z.object({
  price: moneySchema.optional(),
  compareAtPrice: compareAtPriceSchema.optional(),
  sku: z.string().trim().max(255).optional(),
  tracked: z.boolean().default(true),

  initialInventory: z.object({
    locationId: z.string().trim().min(1),
    availableQuantity: z.number().int().min(0).max(2147483647)
  }).optional()
}).superRefine((variant, ctx) => {
  if (variant.initialInventory && !variant.tracked) {
    ctx.addIssue({
      code: 'custom',
      path: ['initialInventory'],
      message: 'Inventory tracking must be enabled to set inventory.'
    });
  }

  if (
    variant.price !== undefined &&
    variant.compareAtPrice !== undefined &&
    variant.compareAtPrice !== null &&
    Number(variant.compareAtPrice) < Number(variant.price)
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['compareAtPrice'],
      message: 'Compare-at price must not be below the selling price.'
    });
  }
});

const variantUpdateSchema = z.object({
  id: z.string().trim().optional(),
  price: moneySchema.optional(),
  compareAtPrice: compareAtPriceSchema.optional(),
  sku: z.string().trim().max(255).optional(),
  tracked: z.boolean().optional()
}).superRefine((variant, ctx) => {
  const hasUpdate = [
    'price',
    'compareAtPrice',
    'sku',
    'tracked'
  ].some((key) => variant[key] !== undefined);

  if (!hasUpdate) {
    ctx.addIssue({
      code: 'custom',
      message: 'Provide at least one variant field to update.'
    });
  }
});

export const productListQuerySchema = z.object({
  first: z.coerce.number().int().min(1).max(100).default(25),

  after: z.string().trim().max(2048).optional(),

  status: z.enum([
    'ACTIVE',
    'DRAFT',
    'ARCHIVED'
  ]).optional()
});

export const productCreateSchema = z.object({
  title: z.string().trim().min(1).max(255),

  descriptionHtml: z.string().max(60000).optional(),

  vendor: z.string().trim().max(255).optional(),

  productType: z.string().trim().max(255).optional(),

  tags: z.array(tagSchema).max(250).optional(),

  status: z.enum([
    'ACTIVE',
    'DRAFT',
    'ARCHIVED'
  ]).default('DRAFT'),

  variant: variantCreateSchema.optional()
});

export const productUpdateSchema = z.object({
  title: z.string().trim().min(1).max(255).optional(),

  descriptionHtml: z.string().max(60000).optional(),

  vendor: z.string().trim().max(255).optional(),

  productType: z.string().trim().max(255).optional(),

  tags: z.array(tagSchema).max(250).optional(),

  status: z.enum([
    'ACTIVE',
    'DRAFT',
    'ARCHIVED'
  ]).optional(),

  variant: variantUpdateSchema.optional(),

  inventory: z.object({
    variantId: z.string().trim().optional(),
    locationId: z.string().trim().min(1),
    availableQuantity: z.number().int().min(0).max(2147483647)
  }).optional()
}).refine(
  (body) => Object.keys(body).length > 0,
  { message: 'At least one product field must be provided.' }
);

export const productIdParamsSchema = z.object({
  id: z.string().trim().min(1).max(255)
});
