import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidShopifyResourcePayload } from '../src/webhookValidation.js';

test('accepts Shopify resource payloads with positive numeric or digit-string IDs', () => {
  assert.equal(isValidShopifyResourcePayload({ id: 123, title: 'Coffee' }), true);
  assert.equal(isValidShopifyResourcePayload({ id: '123', title: 'Coffee' }), true);
});

test('rejects null, arrays, missing IDs, zero, negative and non-numeric IDs', () => {
  for (const payload of [null, [], {}, { id: 0 }, { id: -1 }, { id: 'abc' }, { id: '0' }]) {
    assert.equal(isValidShopifyResourcePayload(payload), false);
  }
});
