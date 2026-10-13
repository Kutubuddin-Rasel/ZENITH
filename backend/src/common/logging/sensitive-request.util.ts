export function isSensitiveRequest(url: string): boolean {
  return /\/(?:ai|rag|search)(?:[/?]|$)/i.test(url);
}

export function safeRequestUrl(url: string): string {
  return isSensitiveRequest(url) ? url.split('?')[0] : url;
}
