import { AppError } from '../../../middleware/errorHandler';
import { logger } from '../../../utils/logger';
import {
  ChatCompletionOptions,
  ChatCompletionResult,
  EmbeddingResult,
  IAIProvider,
} from '../ai.types';

const REQUEST_TIMEOUT_MS = 20_000;

export class CloudflareAIProvider implements IAIProvider {
  readonly providerName = 'cloudflare' as const;
  private readonly accountId: string;
  private readonly apiToken: string;

  constructor(
    accountId: string,
    apiToken: string,
    public readonly chatModel: string,
    public readonly embedModel: string
  ) {
    this.accountId = accountId.trim();
    this.apiToken = apiToken.trim();
  }

  private async runModel<T>(model: string, body: Record<string, unknown>): Promise<T> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const url = `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/ai/run/${model}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (response.status === 429) {
        throw new AppError(
          'Daily free-tier AI quota reached. Please try again after 00:00 UTC.',
          503,
          'AI_QUOTA_EXCEEDED'
        );
      }

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        result?: T;
        errors?: Array<{ message?: string; code?: number }>;
      };

      if (!response.ok || !payload.success || !payload.result) {
        const message = payload.errors?.[0]?.message || `Cloudflare Workers AI failed (${response.status})`;
        if (message.toLowerCase().includes('quota') || message.toLowerCase().includes('neuron')) {
          throw new AppError(
            'Daily free-tier AI quota reached. Please try again after 00:00 UTC.',
            503,
            'AI_QUOTA_EXCEEDED'
          );
        }
        throw new AppError(message, 502, 'AI_PROVIDER_ERROR');
      }

      return payload.result;
    } catch (err) {
      if (err instanceof AppError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        throw new AppError('AI request timed out. Please try a shorter prompt.', 504, 'AI_TIMEOUT');
      }
      const errDetail = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
      logger.error('Cloudflare Workers AI fetch failed', { model, errDetail });
      if (errDetail.includes('Headers.append') || errDetail.includes('Invalid header value')) {
        throw new AppError(
          'Invalid CLOUDFLARE_API_TOKEN format on server. Ensure only the raw token string is set.',
          502,
          'AI_CONFIG_FORMAT_ERROR'
        );
      }
      throw new AppError(
        `Failed to reach Cloudflare Workers AI service (${err instanceof Error ? err.name : 'Error'}).`,
        502,
        'AI_PROVIDER_ERROR'
      );
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async generateChatCompletion(options: ChatCompletionOptions): Promise<ChatCompletionResult> {
    const result = await this.runModel<{ response?: string }>(this.chatModel, {
      messages: options.messages,
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 700,
    });

    return {
      content: (result.response || '').trim(),
      model: this.chatModel,
      provider: this.providerName,
    };
  }

  async generateEmbeddings(texts: string[]): Promise<EmbeddingResult> {
    if (texts.length === 0) {
      return { embeddings: [], model: this.embedModel, provider: this.providerName };
    }

    const result = await this.runModel<{ data?: number[][] }>(this.embedModel, {
      text: texts,
    });

    if (!Array.isArray(result.data) || result.data.length !== texts.length) {
      throw new AppError('Invalid embedding response from Cloudflare Workers AI.', 502, 'AI_PROVIDER_ERROR');
    }

    return {
      embeddings: result.data,
      model: this.embedModel,
      provider: this.providerName,
    };
  }
}
