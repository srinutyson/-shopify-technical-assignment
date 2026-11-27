
import { env } from '../config/env.js';
import {
  getShopifyAccessToken,
  clearShopifyAccessToken
} from './shopifyAuthService.js';

const GRAPHQL_ENDPOINT =
  `https://${env.SHOPIFY_SHOP_DOMAIN}/admin/api/${env.SHOPIFY_API_VERSION}/graphql.json`;

const MAX_RETRIES = 3;
const REQUEST_TIMEOUT_MS = 25000;

export class ShopifyGraphQLError extends Error {
  constructor(message, statusCode = 502, details = undefined) {
    super(message);
    this.name = 'ShopifyGraphQLError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function retryDelay(response, attempt) {
  const retryAfter = Number(response?.headers?.get('Retry-After'));

  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    return Math.min(retryAfter * 1000, 10000);
  }

  return Math.min(500 * (2 ** attempt), 5000);
}

export async function shopifyGraphQL(query, variables = {}, options = {}) {
  if (typeof query !== 'string' || !query.trim()) {
    throw new TypeError('A GraphQL query is required.');
  }

  const isMutation = /\bmutation\b/.test(query);
  const canRetry = !isMutation || options.idempotent === true;

  let attempts = 0;
  let authenticationRetried = false;

  while (true) {
    const token = await getShopifyAccessToken();

    let response;

    try {
      response = await fetch(GRAPHQL_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Shopify-Access-Token': token
        },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      });
    } catch (error) {
      if (canRetry && attempts < MAX_RETRIES) {
        await sleep(retryDelay(null, attempts++));
        continue;
      }

      throw new ShopifyGraphQLError(
        `Shopify network request failed: ${error.message}`
      );
    }

    if (response.status === 401 && !authenticationRetried) {
      clearShopifyAccessToken();
      authenticationRetried = true;
      continue;
    }

    if (
      canRetry &&
      [429, 502, 503, 504].includes(response.status) &&
      attempts < MAX_RETRIES
    ) {
      await sleep(retryDelay(response, attempts++));
      continue;
    }

    let payload;

    try {
      payload = await response.json();
    } catch {
      throw new ShopifyGraphQLError(
        'Shopify returned an invalid JSON response.'
      );
    }

    if (!response.ok) {
      throw new ShopifyGraphQLError(
        `Shopify HTTP error: ${response.status}`,
        response.status >= 500 ? 502 : response.status,
        payload.errors
      );
    }

    if (payload.errors?.length) {
      const throttled = payload.errors.some(
        (error) => error.extensions?.code === 'THROTTLED'
      );

      if (canRetry && throttled && attempts < MAX_RETRIES) {
        await sleep(retryDelay(response, attempts++));
        continue;
      }

      throw new ShopifyGraphQLError(
        'Shopify GraphQL operation failed.',
        502,
        payload.errors.map((error) => ({
          message: error.message,
          code: error.extensions?.code,
          path: error.path
        }))
      );
    }

    if (!payload.data) {
      throw new ShopifyGraphQLError(
        'Shopify returned no GraphQL data.'
      );
    }

    return payload.data;
  }
}
