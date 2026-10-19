export function isInboundCallbackRequest(url: string): boolean {
  return /\/(?:oauth|github-app|webhook|callback|command|interactivity)(?:[/?]|$)/i.test(
    url,
  );
}

export function isSensitiveRequest(url: string): boolean {
  return (
    /\/(?:ai|rag|search|auth|integrations|api-keys|invites|verify-email)(?:[/?]|$)/i.test(
      url,
    ) || isInboundCallbackRequest(url)
  );
}

export function safeRequestUrl(url: string): string {
  // Request diagnostics accept origin-form paths only, never provider/userinfo URLs.
  if (!url.startsWith('/') || url.startsWith('//')) return '[REDACTED]';
  const path = url
    .split(/[?#]/)[0]
    .replace(/(\/uploads)(?:[\\/]|%2f|%5c).*$/i, '$1/[REDACTED]')
    .replace(/(\/users\/verify-email\/)[^/]+/i, '$1[REDACTED]')
    .replace(/(\/invites\/)[^/]+/i, '$1[REDACTED]');
  if (isSensitiveRequest(url)) return path;
  const query = new URLSearchParams(url.split('?')[1]?.split('#')[0]);
  const safe = new URLSearchParams();
  for (const field of ['page', 'limit', 'offset']) {
    const value = query.get(field);
    if (value && /^\d{1,6}$/.test(value)) safe.set(field, value);
  }
  return path + (safe.size ? `?${safe.toString()}` : '');
}
