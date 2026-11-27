
import { Router } from 'express';

import rateLimit from 'express-rate-limit';

import {
  productListQuerySchema,
  productCreateSchema,
  productUpdateSchema,
  productIdParamsSchema
} from '../schemas/productSchemas.js';

import { validateRequest } from '../middleware/validateRequest.js';

import {
  getProducts,
  postProduct,
  putProduct
} from '../controllers/productController.js';

const router = Router();

const productRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      message: 'Too many product API requests. Try again later.'
    }
  }
});

router.use(productRateLimiter);

router.get(
  '/',
  validateRequest(productListQuerySchema, 'query'),
  getProducts
);

router.post(
  '/',
  validateRequest(productCreateSchema, 'body'),
  postProduct
);

router.put(
  '/:id',
  validateRequest(productIdParamsSchema, 'params'),
  validateRequest(productUpdateSchema, 'body'),
  putProduct
);

export default router;
