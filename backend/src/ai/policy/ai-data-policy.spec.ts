import { ConfigService } from '@nestjs/config';
import { AIConsentGuard } from '../guards/ai-consent.guard';
import { OpenAiService } from '../services/openai.service';
import { OpenRouterProvider } from '../providers/openrouter.provider';
import { GeminiProvider } from '../providers/gemini.provider';
import { GroqProvider } from '../providers/groq.provider';
import { AIProviderService } from '../services/ai-provider.service';
import { requireApprovedAi } from './ai-data-policy';

describe('Unresolved D-14 is an unconditional policy boundary', () => {
  const config = new ConfigService({
    OPENAI_API_KEY: 'synthetic-only',
    OPENROUTER_API_KEY: 'synthetic-only',
    GOOGLE_AI_API_KEY: 'synthetic-only',
    GROQ_API_KEY: 'synthetic-only',
  });
  let outbound: jest.SpyInstance;
  beforeEach(() => {
    outbound = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error('Unapproved outbound attempt'));
  });
  afterEach(() => {
    expect(outbound).not.toHaveBeenCalled();
    outbound.mockRestore();
  });
  it('denies missing, cached or unavailable consent without an allow flag', () => {
    expect(() => requireApprovedAi()).toThrow('AI_UNAVAILABLE');
    expect(() => new AIConsentGuard().canActivate()).toThrow('AI_UNAVAILABLE');
  });
  it('denies text, embeddings and both streams even with configured synthetic credentials', async () => {
    const provider = new OpenAiService(config);
    for (const call of [
      () => provider.generateText('synthetic private'),
      () => provider.generateEmbedding('synthetic private'),
      () => provider.streamText('synthetic private'),
      () => provider.streamChat('private', 'private'),
    ])
      await expect(call()).rejects.toThrow('AI_UNAVAILABLE');
  });
  it.each([GroqProvider, OpenRouterProvider, GeminiProvider])(
    'contains direct %p completion and health calls',
    async (Provider) => {
      const provider = new Provider(config);
      expect(provider.isAvailable).toBe(false);
      await expect(
        provider.complete({ messages: [{ role: 'user', content: 'private' }] }),
      ).rejects.toThrow('AI_UNAVAILABLE');
      expect(await provider.healthCheck()).toBe(false);
    },
  );
  it('cannot reinterpret refusal as synthetic completion or alternate provider success', async () => {
    const provider = new AIProviderService(
      new OpenRouterProvider(config),
      new GeminiProvider(config),
      new GroqProvider(config),
    );
    provider.onModuleInit();
    expect(provider.availableProviders).toEqual([]);
    await expect(provider.complete({ messages: [] })).rejects.toThrow(
      'AI_UNAVAILABLE',
    );
    await expect(provider.safeComplete({ messages: [] })).rejects.toThrow(
      'AI_UNAVAILABLE',
    );
    expect(Object.values(await provider.healthCheck())).toEqual([
      false,
      false,
      false,
    ]);
  });
});
