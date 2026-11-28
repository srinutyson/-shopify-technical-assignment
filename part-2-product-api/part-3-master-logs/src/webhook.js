import crypto from 'node:crypto';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { saveActivity, listStores } from './database.js';
import { isValidShopifyResourcePayload } from './webhookValidation.js';

const SUPPORTED_TOPICS = new Map([
  ['products/update', { category: 'Products', action: 'updated', resourceType: 'Product' }],
  ['collections/create', { category: 'Collections', action: 'created', resourceType: 'Collection' }],
  ['collections/update', { category: 'Collections', action: 'updated', resourceType: 'Collection' }]
]);

function verifyShopifyHmac(rawBody, suppliedHmac, clientSecret) {
  if (!Buffer.isBuffer(rawBody) || !suppliedHmac || !clientSecret) return false;

  const calculated = crypto
    .createHmac('sha256', clientSecret)
    .update(rawBody)
    .digest('base64');

  const expectedBuffer = Buffer.from(calculated, 'utf8');
  const suppliedBuffer = Buffer.from(suppliedHmac, 'utf8');
  return expectedBuffer.length === suppliedBuffer.length
    && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

function getOccurredAt(req, payload) {
  const candidates = [
    req.get('X-Shopify-Triggered-At'),
    payload.updated_at,
    payload.created_at
  ];

  for (const value of candidates) {
    if (value && !Number.isNaN(Date.parse(value))) {
      return new Date(value).toISOString();
    }
  }
  return new Date().toISOString();
}

function buildAfterSnapshot(topic, payload) {
  if (topic.startsWith('products/')) {
    return {
      title: payload.title ?? null,
      status: payload.status ?? null,
      vendor: payload.vendor ?? null,
      productType: payload.product_type ?? null,
      handle: payload.handle ?? null,
      tags: payload.tags ?? null,
      updatedAt: payload.updated_at ?? null,
      variants: Array.isArray(payload.variants)
        ? payload.variants.map((variant) => ({
            id: variant.id ?? null,
            title: variant.title ?? null,
            sku: variant.sku ?? null,
            price: variant.price ?? null
          }))
        : []
    };
  }

  return {
    title: payload.title ?? null,
    handle: payload.handle ?? null,
    collectionType: payload.collection_type ?? null,
    updatedAt: payload.updated_at ?? null,
    publishedAt: payload.published_at ?? null,
    rules: payload.rules ?? null
  };
}

export function createShopifyWebhookHandler({ clientSecret }) {
  return (req, res) => {
    const rawBody = req.body;
    const hmac = req.get('X-Shopify-Hmac-Sha256');

    if (!verifyShopifyHmac(rawBody, hmac, clientSecret)) {
      return res.status(401).json({ success: false, message: 'Invalid Shopify webhook signature.' });
    }

    const topic = String(req.get('X-Shopify-Topic') || '').toLowerCase();
    const definition = SUPPORTED_TOPICS.get(topic);
    if (!definition) {
      return res.status(200).json({ success: true, ignored: true, reason: 'Unsupported topic.' });
    }

    const shopDomain = String(req.get('X-Shopify-Shop-Domain') || '').toLowerCase();
    const store = listStores().find((item) => item.shopDomain === shopDomain);
    if (!store) {
      return res.status(404).json({ success: false, message: 'Shop domain is not registered in Master Logs.' });
    }

    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return res.status(400).json({ success: false, message: 'Webhook body is not valid JSON.' });
    }

    if (!isValidShopifyResourcePayload(payload)) {
      return res.status(400).json({ success: false, message: 'Webhook payload must be a JSON object with a positive numeric resource id.' });
    }

    const webhookId = req.get('X-Shopify-Webhook-Id');
    if (!webhookId) {
      return res.status(400).json({ success: false, message: 'Missing X-Shopify-Webhook-Id header.' });
    }

    const resourceName = payload.title || payload.name || `${definition.resourceType} ${payload.id ?? ''}`.trim();
    const resourceId = payload.admin_graphql_api_id || (payload.id ? String(payload.id) : null);
    const occurredAt = getOccurredAt(req, payload);
    const activity = {
      id: randomUUID(),
      shopDomain,
      webhookId,
      eventId: req.get('X-Shopify-Event-Id') || null,
      topic,
      category: definition.category,
      action: definition.action,
      resourceType: definition.resourceType,
      resourceId,
      resourceName,
      description: `${definition.action[0].toUpperCase()}${definition.action.slice(1)} ${definition.resourceType.toLowerCase()}: ${resourceName}`,
      actorName: 'Unknown',
      actorType: 'Unknown',
      source: 'Shopify webhook',
      occurredAt,
      receivedAt: new Date().toISOString(),
      apiVersion: req.get('X-Shopify-API-Version') || null,
      beforeJson: null,
      afterJson: JSON.stringify(buildAfterSnapshot(topic, payload)),
      payloadJson: JSON.stringify(payload)
    };

    try {
      const result = saveActivity(activity);
      return res.status(200).json({
        success: true,
        duplicate: !result.inserted,
        message: result.inserted ? 'Activity stored.' : 'Webhook delivery already processed.'
      });
    } catch (error) {
      req.log?.error({ err: error, topic, shopDomain }, 'Failed to persist Shopify activity');
      return res.status(500).json({ success: false, message: 'Could not persist activity.' });
    }
  };
}
