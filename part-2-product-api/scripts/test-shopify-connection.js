
import { shopifyGraphQL } from '../src/services/shopifyGraphqlService.js';

const VERIFY_CONNECTION_QUERY = `#graphql
  query VerifyShopifyConnection {
    shop {
      name
      myshopifyDomain
    }

    products(first: 4) {
      nodes {
        id
        title
        status
        vendor

        variants(first: 5) {
          nodes {
            id
            title
            sku
            price

            inventoryItem {
              id
              tracked
            }
          }
        }
      }

      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

async function main() {
  console.log('Connecting to Shopify Admin GraphQL API...\n');

  const data = await shopifyGraphQL(VERIFY_CONNECTION_QUERY);

  console.log('SHOPIFY CONNECTION SUCCESSFUL\n');

  console.log('STORE INFORMATION');
  console.log('-----------------');
  console.log(`Store name: ${data.shop.name}`);
  console.log(`Domain: ${data.shop.myshopifyDomain}`);

  console.log('\nPRODUCTS RETRIEVED');
  console.log('------------------');

  for (const product of data.products.nodes) {
    console.log(`\nProduct: ${product.title}`);
    console.log(`ID: ${product.id}`);
    console.log(`Status: ${product.status}`);
    console.log(`Vendor: ${product.vendor}`);

    for (const variant of product.variants.nodes) {
      console.log(`  Variant: ${variant.title}`);
      console.log(`  Price: ${variant.price}`);
      console.log(`  SKU: ${variant.sku ?? 'Not assigned'}`);
      console.log(`  Inventory tracked: ${variant.inventoryItem.tracked}`);
    }
  }

  console.log('\nPAGINATION');
  console.log('----------');
  console.log(`Has next page: ${data.products.pageInfo.hasNextPage}`);

  console.log('\nGraphQL authentication and product retrieval verified.');
}

main().catch((error) => {
  console.error('\nSHOPIFY CONNECTION FAILED');
  console.error(error.message);

  if (error.details) {
    console.error(JSON.stringify(error.details, null, 2));
  }

  process.exitCode = 1;
});
