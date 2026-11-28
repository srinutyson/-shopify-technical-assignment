const PROXY_CLIENT_HEADERS = ['cf-connecting-ip', 'x-forwarded-for', 'forwarded'];

function getHeader(req, name) {
  if (typeof req?.get === 'function') return req.get(name);
  const headers = req?.headers || {};
  return headers[name.toLowerCase()] ?? headers[name] ?? null;
}

function isLoopbackAddress(address) {
  const normalized = String(address || '').toLowerCase().replace(/^::ffff:/, '');
  return normalized === '127.0.0.1' || normalized === '::1';
}

function isLoopbackHost(hostHeader) {
  if (!hostHeader) return false;
  try {
    const hostname = new URL(`http://${hostHeader}`).hostname.toLowerCase();
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
  } catch {
    return false;
  }
}

export function hasProxyClientHeaders(req) {
  return PROXY_CLIENT_HEADERS.some((header) => {
    const value = getHeader(req, header);
    return typeof value === 'string' && value.trim().length > 0;
  });
}

// A loopback TCP peer alone is insufficient when a local tunnel process proxies
// public traffic to localhost. Require a loopback Host and reject proxy client-IP
// headers. Cloudflare webhooks are handled on the dedicated route before the
// proxy restriction middleware; the dashboard and local simulator stay private.
export function isLocalDirectRequest(req) {
  return isLoopbackAddress(req?.socket?.remoteAddress)
    && isLoopbackHost(getHeader(req, 'host'))
    && !hasProxyClientHeaders(req);
}
