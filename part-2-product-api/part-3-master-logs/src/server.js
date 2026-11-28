import express from 'express';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  registerStore,
  listStores,
  listActivities,
  getActivityById,
  getActivitySummary
} from './database.js';
import { createShopifyWebhookHandler } from './webhook.js';
import { createSimulatedDeploymentHandler } from './deployment.js';
import { hasProxyClientHeaders } from './accessControl.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(currentDir, '..');
const partTwoEnvPath = path.resolve(projectDir, '..', '.env');
dotenv.config({ path: partTwoEnvPath });

const {
  SHOPIFY_SHOP_DOMAIN,
  SHOPIFY_CLIENT_SECRET,
  SHOPIFY_STORE_NAME,
  MASTER_LOGS_PORT = '3001'
} = process.env;

if (!SHOPIFY_SHOP_DOMAIN || !SHOPIFY_CLIENT_SECRET) {
  throw new Error(`Missing SHOPIFY_SHOP_DOMAIN or SHOPIFY_CLIENT_SECRET in ${partTwoEnvPath}`);
}

registerStore({ shopDomain: SHOPIFY_SHOP_DOMAIN, storeName: SHOPIFY_STORE_NAME || SHOPIFY_SHOP_DOMAIN });

const app = express();
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));

function getActivityFilters(query) {
  return {
    store: query.store || null,
    category: query.category || null,
    action: query.action || null,
    actorType: query.actorType || null,
    search: query.search || null,
    from: query.from || null,
    to: query.to || null
  };
}

// Shopify needs one public HTTPS route. Register it before the proxy guard so
// signed webhook deliveries can reach the receiver. All dashboard/API routes
// remain local-only; this matters when the entire port is exposed by a tunnel.
app.post(
  '/webhooks/shopify',
  express.raw({ type: 'application/json', limit: '2mb' }),
  createShopifyWebhookHandler({ clientSecret: SHOPIFY_CLIENT_SECRET })
);

app.use((req, res, next) => {
  if (hasProxyClientHeaders(req)) {
    return res.status(403).json({
      success: false,
      message: 'The Master Logs dashboard and API are available only from the local machine.'
    });
  }
  return next();
});

app.get('/health', (_req, res) => {
  res.json({ success: true, service: 'Shopify Master Logs', status: 'running' });
});

app.use('/api', express.json({ limit: '256kb' }));
app.post('/api/deployments/simulate', createSimulatedDeploymentHandler({ shopDomain: SHOPIFY_SHOP_DOMAIN }));

app.get('/api/stores', (_req, res) => {
  res.json({ success: true, data: listStores() });
});

app.get('/api/activities/summary', (req, res) => {
  res.json({ success: true, data: getActivitySummary(getActivityFilters(req.query)) });
});

app.get('/api/activities', (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
  const result = listActivities({
    ...getActivityFilters(req.query),
    page,
    limit
  });
  res.json({ success: true, ...result, totalPages: Math.ceil(result.total / limit) });
});

app.get('/api/activities/:id', (req, res) => {
  const activity = getActivityById(req.params.id);
  if (!activity) {
    return res.status(404).json({ success: false, message: 'Activity not found.' });
  }
  return res.json({ success: true, data: activity });
});

app.use(express.static(path.resolve(projectDir, 'public')));
app.get('/', (_req, res) => res.sendFile(path.resolve(projectDir, 'public', 'index.html')));

app.listen(Number(MASTER_LOGS_PORT), () => {
  console.log(`Shopify Master Logs running at http://localhost:${MASTER_LOGS_PORT}`);
  console.log(`Webhook endpoint: http://localhost:${MASTER_LOGS_PORT}/webhooks/shopify`);
  console.log(`Dashboard: http://localhost:${MASTER_LOGS_PORT}`);
  console.log('The Shopify webhook route is tunnel-accessible; dashboard and API routes are local-only.');
  console.log(`Using environment file: ${partTwoEnvPath}`);
});
