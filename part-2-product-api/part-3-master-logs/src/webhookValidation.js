export function isValidShopifyResourcePayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false;

  const id = payload.id;
  if (typeof id === 'number') return Number.isSafeInteger(id) && id > 0;
  if (typeof id === 'string') return /^\d+$/.test(id) && Number.isSafeInteger(Number(id)) && Number(id) > 0;
  return false;
}
