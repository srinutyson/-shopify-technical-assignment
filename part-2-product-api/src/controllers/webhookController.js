
import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

import { env } from '../config/env.js';

import {
  recordWebhookEvent
} from '../services/webhookStore.js';

const productWebhookSchema = z.object({
  id: z.union([
    z.number().int(),
    z.string().min(1)
  ])
}).passthrough();

function verifyShopifyHmac(rawBody, receivedHmac) {
  if (!Buffer.isBuffer(rawBody) || !receivedHmac) {
    return false;
  }

  const expectedHmac = createHmac(
    'sha256',
    env.SHOPIFY_CLIENT_SECRET
  )
    .update(rawBody)
    .digest('base64');

  const expected = Buffer.from(expectedHmac, 'utf8');
  const received = Buffer.from(receivedHmac, 'utf8');

  return (
    expected.length === received.length &&
    timingSafeEqual(expected, received)
  );
}

export async function receiveProductUpdateWebhook(req, res, next) {
  try {
    const rawBody = req.body;

    const receivedHmac = req.get('X-Shopify-Hmac-Sha256');

    const webhookId = req.get('X-Shopify-Webhook-Id');

    const eventId = req.get('X-Shopify-Event-Id');

    const shopDomain = req.get('X-Shopify-Shop-Domain');

    const topic = req.get('X-Shopify-Topic');

    const triggeredAt = req.get('X-Shopify-Triggered-At') ?? null;

    if (!verifyShopifyHmac(rawBody, receivedHmac)) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'Invalid Shopify webhook signature.'
        }
      });
    }

    if (
      !webhookId ||
      !shopDomain ||
      topic?.toLowerCase() !== 'products/update'
    ) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Invalid product-update webhook headers.'
        }
      });
    }

    if (shopDomain.toLowerCase() !== env.SHOPIFY_SHOP_DOMAIN) {
      return res.status(401).json({
        success: false,
        error: {
          message: 'Webhook store domain is not authorized.'
        }
      });
    }

    let parsedPayload;

    try {
      parsedPayload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Invalid webhook JSON payload.'
        }
      });
    }

    const validation = productWebhookSchema.safeParse(parsedPayload);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Invalid product-update payload.',
          details: validation.error.issues
        }
      });
    }

    const result = recordWebhookEvent({
      eventId: eventId || webhookId,
      webhookId,
      shopDomain: shopDomain.toLowerCase(),
      topic,
      resourceId: String(validation.data.id),
      payload: validation.data,
      triggeredAt,
      receivedAt: new Date().toISOString()
    });

    req.log?.info(
      {
        topic,
        resourceId: String(validation.data.id),
        duplicate: result.duplicate
      },
      'Shopify product-update webhook received'
    );

    return res.status(200).json({
      success: true,
      received: true,
      duplicate: result.duplicate
    });
  } catch (error) {
    next(error);
  }
}
