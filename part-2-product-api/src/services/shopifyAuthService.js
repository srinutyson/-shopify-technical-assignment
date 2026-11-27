
import { env } from '../config/env.js';

const TOKEN_EXPIRY_BUFFER_MS = 120_000;
const REQUEST_TIMEOUT_MS = 15_000;

let cachedToken = null;
let pendingTokenRequest = null;

export class ShopifyAuthenticationError extends Error {
  constructor(message, statusCode = 502) {
    super(message);
    this.name = 'ShopifyAuthenticationError';
    this.statusCode = statusCode;
  }
}

async function requestAccessToken() {
  const endpoint =
    `https://${env.SHOPIFY_SHOP_DOMAIN}/admin/oauth/access_token`;

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: env.SHOPIFY_CLIENT_ID,
    client_secret: env.SHOPIFY_CLIENT_SECRET
  });

  let response;

  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json'
      },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    throw new ShopifyAuthenticationError(
      `Shopify token request failed: ${error.message}`
    );
  }

  let payload;

  try {
    payload = await response.json();
  } catch {
    throw new ShopifyAuthenticationError(
      'Shopify returned an invalid authentication response.'
    );
  }

  if (!response.ok || !payload.access_token) {
    const message =
      payload.error_description ||
      payload.error ||
      `HTTP ${response.status}`;

    throw new ShopifyAuthenticationError(
      `Shopify authentication failed: ${message}`,
      response.status === 401 ? 401 : 502
    );
  }

  const expiresIn = Number(payload.expires_in);

  if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
    throw new ShopifyAuthenticationError(
      'Shopify returned an invalid token expiration.'
    );
  }

  cachedToken = {
    accessToken: payload.access_token,
    expiresAt: Date.now() + expiresIn * 1000
  };

  return cachedToken.accessToken;
}

/**
 * Returns a valid Shopify access token.
 * Concurrent requests share one token exchange.
 */
export async function getShopifyAccessToken({ forceRefresh = false } = {}) {
  if (
    !forceRefresh &&
    cachedToken &&
    cachedToken.expiresAt > Date.now() + TOKEN_EXPIRY_BUFFER_MS
  ) {
    return cachedToken.accessToken;
  }

  if (pendingTokenRequest) {
    return pendingTokenRequest;
  }

  pendingTokenRequest = requestAccessToken();

  try {
    return await pendingTokenRequest;
  } finally {
    pendingTokenRequest = null;
  }
}

/**
 * Invalidates the cached token after an authentication failure.
 */
export function clearShopifyAccessToken() {
  cachedToken = null;
}

export function getTokenCacheStatus() {
  return {
    cached: Boolean(cachedToken),
    expiresAt: cachedToken
      ? new Date(cachedToken.expiresAt).toISOString()
      : null
  };
}
