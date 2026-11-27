
import {
  listProducts,
  createProduct,
  updateProduct
} from '../services/productService.js';

export async function getProducts(req, res) {
  const result = await listProducts(req.validated.query);

  res.status(200).json({
    success: true,
    data: result.products,
    pagination: {
      hasNextPage: result.pageInfo.hasNextPage,
      nextCursor: result.pageInfo.endCursor
    }
  });
}

export async function postProduct(req, res) {
  const result = await createProduct(req.validated.body);

  res.status(201).json({
    success: true,
    message: 'Product created successfully.',
    data: result.product,
    inventory: result.inventory
  });
}

export async function putProduct(req, res) {
  const result = await updateProduct(
    req.validated.params.id,
    req.validated.body
  );

  res.status(200).json({
    success: true,
    message: 'Product updated successfully.',
    data: result.product,
    inventory: result.inventory
  });
}
