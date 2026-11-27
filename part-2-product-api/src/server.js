
import express from 'express';
import helmet from 'helmet';
import pino from 'pino';
import pinoHttp from 'pino-http';

import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

import { env } from './config/env.js';

import productRoutes from './routes/productRoutes.js';

import {
  receiveProductUpdateWebhook
} from './controllers/webhookController.js';

import {
  notFoundHandler,
  errorHandler
} from './middleware/errorHandler.js';

const app = express();

app.disable('x-powered-by');

const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.x-shopify-access-token',
      'req.headers.cookie'
    ],
    remove: true
  }
});

app.use(helmet());

app.use(pinoHttp({ logger }));

// Webhooks MUST receive the original raw body.
// Register this route before express.json().
app.post(
  '/api/webhooks/products-update',
  express.raw({
    type: 'application/json',
    limit: '1mb'
  }),
  receiveProductUpdateWebhook
);

// Normal REST API JSON parsing.
app.use(express.json({
  limit: '1mb',
  strict: true
}));

app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Shopify Product Management API is running.',
    apiVersion: env.SHOPIFY_API_VERSION,
    timestamp: new Date().toISOString()
  });
});

// Product management endpoints.
app.use('/api/products', productRoutes);

app.use(notFoundHandler);

app.use(errorHandler);

export default app;

// Start the server only when executed directly.
const currentFile = fileURLToPath(import.meta.url);
const executedFile = process.argv[1]
  ? resolve(process.argv[1])
  : null;

if (executedFile === currentFile) {
  app.listen(env.PORT, '0.0.0.0', () => {
    logger.info(
      {
        port: env.PORT,
        apiVersion: env.SHOPIFY_API_VERSION,
        environment: env.NODE_ENV
      },
      'Shopify Product Management API started'
    );
  });
}
