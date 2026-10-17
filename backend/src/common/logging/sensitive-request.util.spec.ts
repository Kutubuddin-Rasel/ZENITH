import { isSensitiveRequest, safeRequestUrl } from './sensitive-request.util';

describe('C4 request log input suppression', () => {
  it.each([
    '/projects/id/rag/search?q=private%20chunk',
    '/search?q=private',
    '/api/ai/contextual-search?question=private',
  ])('omits sensitive query text from %s', (url) => {
    expect(isSensitiveRequest(url)).toBe(true);
    expect(safeRequestUrl(url)).toBe(url.split('?')[0]);
    expect(safeRequestUrl(url)).not.toContain('private');
  });
  it('preserves ordinary operational URL diagnostics', () => {
    expect(isSensitiveRequest('/projects?page=2')).toBe(false);
    expect(safeRequestUrl('/projects?page=2')).toBe('/projects?page=2');
  });
});

describe('D1 callback diagnostic suppression', () => {
  it.each([
    '/api/integrations/oauth/github/callback?code=private-code&state=private-state',
    '/api/integrations/github-app/callback?code=private-code',
    '/api/integrations/jira/webhook?secret=private-secret',
    '/billing/webhook/stripe?token=private-token',
  ])(
    'omits callback credentials and private provider errors from %s',
    (url) => {
      expect(isSensitiveRequest(url)).toBe(true);
      expect(safeRequestUrl(url)).toBe(url.split('?')[0]);
      expect(safeRequestUrl(url)).not.toContain('private');
    },
  );
});
