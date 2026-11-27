import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const projectDir = path.resolve(currentDir, '..');
const envPath = path.resolve(projectDir, '..', '.env');
dotenv.config({ path: envPath });

const {
  SHOPIFY_SHOP_DOMAIN,
  SHOPIFY_CLIENT_ID,
  SHOPIFY_CLIENT_SECRET,
  SHOPIFY_API_VERSION = '2026-10'
} = process.env;

for (const [name, value] of Object.entries({ SHOPIFY_SHOP_DOMAIN, SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET })) {
  if (!value) throw new Error(`Missing ${name} in ${envPath}`);
}

const callbackBaseUrl = process.argv[2]?.replace(/\/$/, '');
if (!callbackBaseUrl || !callbackBaseUrl.startsWith('https://')) {
  throw new Error('Usage: node scripts/register-webhooks.js https://YOUR-HTTPS-TUNNEL-URL');
}
const callbackUrl = `${callbackBaseUrl}/webhooks/shopify`;

async function readJson(response, context) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(`${context} failed (${response.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

async function main() {
  console.log('Obtaining Shopify access token...');
  const tokenResponse = await fetch(`https://${SHOPIFY_SHOP_DOMAIN}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_id: SHOPIFY_CLIENT_ID,
      client_secret: SHOPIFY_CLIENT_SECRET,
      grant_type: 'client_credentials'
    })
  });
  const tokenData = await readJson(tokenResponse, 'Shopify token request');
  const accessToken = tokenData.access_token;
  if (!accessToken) throw new Error('Shopify did not return an access token.');

  const endpoint = `https://${SHOPIFY_SHOP_DOMAIN}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`;
  const topics = ['PRODUCTS_UPDATE', 'COLLECTIONS_CREATE', 'COLLECTIONS_UPDATE'];
  const mutation = `
    mutation CreateMasterLogWebhook(
      $topic: WebhookSubscriptionTopic!,
      $webhookSubscription: WebhookSubscriptionInput!
    ) {
      webhookSubscriptionCreate(topic: $topic, webhookSubscription: $webhookSubscription) {
        webhookSubscription { id topic uri }
        userErrors { field message }
      }
    }
  `;

  console.log(`Registering ${topics.length} webhook subscriptions to: ${callbackUrl}`);
  for (const topic of topics) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': accessToken
      },
      body: JSON.stringify({
        query: mutation,
        variables: {
          topic,
          webhookSubscription: { uri: callbackUrl, format: 'JSON' }
        }
      })
    });
    const data = await readJson(response, `Register ${topic}`);
    if (data.errors?.length) throw new Error(`${topic}: ${JSON.stringify(data.errors)}`);

    const result = data.data?.webhookSubscriptionCreate;
    if (result?.userErrors?.length) {
      throw new Error(`${topic}: ${JSON.stringify(result.userErrors)}`);
    }
    console.log(`Registered ${topic}: ${result.webhookSubscription.id}`);
  }
  console.log('\nAll Master Logs webhook subscriptions registered.');
}

main().catch((error) => {
  console.error('\nWebhook registration failed:', error.message);
  process.exitCode = 1;
});
