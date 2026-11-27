
import { shopifyGraphQL } from '../src/services/shopifyGraphqlService.js';

const suppliedUrl = process.argv[2];

if (!suppliedUrl) {
  console.error(
    'Usage: node scripts/register-product-update-webhook.js <HTTPS_TUNNEL_URL>'
  );
  process.exit(1);
}

let callbackUrl;

try {
  const tunnelUrl = new URL(suppliedUrl);

  if (tunnelUrl.protocol !== 'https:') {
    throw new Error('An HTTPS URL is required.');
  }

  callbackUrl = new URL(
    '/api/webhooks/products-update',
    tunnelUrl.origin
  ).toString();
} catch (error) {
  console.error(`Invalid webhook URL: ${error.message}`);
  process.exit(1);
}

const CREATE_WEBHOOK_MUTATION = `#graphql
  mutation CreateProductUpdateWebhook(
    $topic: WebhookSubscriptionTopic!
    $webhookSubscription: WebhookSubscriptionInput!
  ) {
    webhookSubscriptionCreate(
      topic: $topic
      webhookSubscription: $webhookSubscription
    ) {
      webhookSubscription {
        id
        topic
        format
        uri
      }

      userErrors {
        field
        message
      }
    }
  }
`;

async function main() {
  console.log('Registering product-update webhook...');
  console.log(`Callback URL: ${callbackUrl}`);

  const data = await shopifyGraphQL(
    CREATE_WEBHOOK_MUTATION,
    {
      topic: 'PRODUCTS_UPDATE',
      webhookSubscription: {
        uri: callbackUrl,
        format: 'JSON'
      }
    }
  );

  const result = data.webhookSubscriptionCreate;

  if (result.userErrors.length > 0) {
    console.error('Shopify rejected the subscription:');
    console.error(JSON.stringify(result.userErrors, null, 2));
    process.exitCode = 1;
    return;
  }

  if (!result.webhookSubscription) {
    throw new Error('Shopify did not return a webhook subscription.');
  }

  console.log('\nWEBHOOK REGISTERED SUCCESSFULLY');
  console.log('--------------------------------');
  console.log(`ID: ${result.webhookSubscription.id}`);
  console.log(`Topic: ${result.webhookSubscription.topic}`);
  console.log(`Format: ${result.webhookSubscription.format}`);
  console.log(`URL: ${result.webhookSubscription.uri}`);
}

main().catch((error) => {
  console.error('\nWEBHOOK REGISTRATION FAILED');
  console.error(error.message);

  if (error.details) {
    console.error(JSON.stringify(error.details, null, 2));
  }

  process.exitCode = 1;
});
