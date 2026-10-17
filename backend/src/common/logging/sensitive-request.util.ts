export function isInboundCallbackRequest(url: string): boolean {
  return /\/(?:oauth|github-app|webhook|callback|command|interactivity)(?:[/?]|$)/i.test(
    url,
  );
}

export function isSensitiveRequest(url: string): boolean {
  return (
    /\/(?:ai|rag|search)(?:[/?]|$)/i.test(url) || isInboundCallbackRequest(url)
  );
}

export function safeRequestUrl(url: string): string {
  return isSensitiveRequest(url) ? url.split('?')[0] : url;
}
