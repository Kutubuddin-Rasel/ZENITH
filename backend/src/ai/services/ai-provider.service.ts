import { NotImplementedException } from '@nestjs/common';
/**
 * AI Provider Service
 * Orchestrates multiple AI providers with automatic failover
 * Primary: OpenRouter (Llama 3.3) -> Fallback: Gemini Flash
 *
 * PHASE 3: Now uses IntegrationGateway with circuit breakers for resilience.
 */

import {
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { OpenRouterProvider } from '../providers/openrouter.provider';
import { GeminiProvider } from '../providers/gemini.provider';
import { GroqProvider } from '../providers/groq.provider';
import {
  IAIProvider,
  AICompletionRequest,
  AICompletionResponse,
} from '../interfaces/ai-provider.interface';
import {
  CIRCUIT_BREAKER_EXECUTOR_TOKEN,
  CIRCUIT_BREAKER_REGISTRY_TOKEN,
} from '../../circuit-breaker/constants/circuit-breaker.tokens';
import type {
  ICircuitBreakerExecutor,
  ICircuitBreakerRegistry,
} from '../../circuit-breaker/interfaces/circuit-breaker.interfaces';

// Static fallback response when all AI providers are unavailable

@Injectable()
export class AIProviderService implements OnModuleInit {
  private readonly logger = new Logger(AIProviderService.name);
  private providers: IAIProvider[] = [];

  constructor(
    private openRouterProvider: OpenRouterProvider,
    private geminiProvider: GeminiProvider,
    private groqProvider: GroqProvider,
    @Optional()
    @Inject(CIRCUIT_BREAKER_EXECUTOR_TOKEN)
    private executor?: ICircuitBreakerExecutor,
    @Optional()
    @Inject(CIRCUIT_BREAKER_REGISTRY_TOKEN)
    private registry?: ICircuitBreakerRegistry,
  ) {}

  onModuleInit() {
    this.providers = [];
    this.logger.warn('AI unavailable pending D-14 approval');
  }

  /**
   * Check if any AI provider is available
   */
  get isAvailable(): boolean {
    return false;
  }

  /**
   * Get list of currently available providers
   */
  get availableProviders(): string[] {
    return [];
  }

  /**
   * Execute completion with automatic failover and circuit breaker protection
   * Tries providers in order until one succeeds.
   *
   * PHASE 3: Now wrapped in IntegrationGateway for resilience.
   * Returns fallback message instead of null when all providers fail.
   */
  async complete(_request: AICompletionRequest): Promise<AICompletionResponse> {
    return Promise.reject(
      new NotImplementedException(
        'AI_UNAVAILABLE: Provider, data and consent approval is pending (D-14)',
      ),
    );
  }

  /**
   * Legacy failover logic - tries each provider in sequence
   */
  private async completeWithFailover(
    request: AICompletionRequest,
  ): Promise<AICompletionResponse | null> {
    // 🔥 CHAOS TEST: Force 100% failure - SET TO false TO DISABLE
    const CHAOS_MODE = false; // ← DISABLED after successful test
    if (CHAOS_MODE) {
      this.logger.error('🔥 CHAOS MODE: Simulating AI provider failure');
      throw new Error('Simulated network outage');
    }

    for (const provider of this.providers) {
      if (!provider.isAvailable) {
        this.logger.debug(`Skipping ${provider.name}: not available`);
        continue;
      }

      try {
        this.logger.debug(`Attempting completion with ${provider.name}...`);
        const response = await provider.complete(request);
        this.logger.log(
          `✅ ${provider.name} completed in ${response.latencyMs}ms`,
        );
        return response;
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error';
        this.logger.warn(
          `${provider.name} failed: ${errorMessage}, trying next provider...`,
        );
      }
    }

    this.logger.error('All AI providers failed or unavailable');
    return null;
  }

  /**
   * Safe complete - always returns a response (never throws)
   * Use this for non-critical AI features where failure shouldn't break the flow.
   */
  async safeComplete(
    _request: AICompletionRequest,
  ): Promise<AICompletionResponse> {
    return Promise.reject(
      new NotImplementedException(
        'AI_UNAVAILABLE: Provider, data and consent approval is pending (D-14)',
      ),
    );
  }

  /**
   * Run health check on all providers
   */
  async healthCheck(): Promise<Record<string, boolean>> {
    return Promise.resolve(
      Object.fromEntries(
        [this.groqProvider, this.openRouterProvider, this.geminiProvider].map(
          (p) => [p.name, false],
        ),
      ),
    );
  }

  /**
   * Get provider status for monitoring
   */
  getStatus(): {
    available: boolean;
    circuitBreakerEnabled: boolean;
    providers: Array<{ name: string; available: boolean }>;
  } {
    return {
      available: this.isAvailable,
      circuitBreakerEnabled: !!this.executor,
      providers: [
        this.groqProvider,
        this.openRouterProvider,
        this.geminiProvider,
      ].map((p) => ({
        name: p.name,
        available: p.isAvailable,
      })),
    };
  }
}
