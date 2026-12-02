import { AppError } from '../../../middleware/errorHandler';
import {
  ChatCompletionOptions,
  ChatCompletionResult,
  EmbeddingResult,
  IAIProvider,
} from '../ai.types';

const REQUEST_TIMEOUT_MS = 20_000;

export class OllamaProvider implements IAIProvider {
  readonly providerName = 'ollama' as const;

  constructor(
    private readonly baseUrl: string,
    public readonly chatModel: string,
    public readonly embedModel: string
  ) {}

  private normalizeBaseUrl(): string {
    return this.baseUrl.replace(/\/+$/, '');
  }

  async generateChatCompletion(options: ChatCompletionOptions): Promise<ChatCompletionResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const response = await fetch(`${this.normalizeBaseUrl()}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: this.chatModel,
          messages: options.messages,
          stream: false,
          options: {
            temperature: options.temperature ?? 0.3,
            num_predict: options.maxTokens ?? 700,
          },
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new AppError(`Local Ollama request failed (${response.status})`, 502, 'AI_PROVIDER_ERROR');
      }

      const data = (await response.json()) as { message?: { content?: string } };
      return {
        content: (data.message?.content || '').trim(),
        model: this.chatModel,
        provider: this.providerName,
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      if (err instanceof Error && err.name === 'AbortError') {
        throw new AppError('Local Ollama request timed out.', 504, 'AI_TIMEOUT');
      }
      throw new AppError('Local Ollama server is unreachable.', 503, 'AI_PROVIDER_UNAVAILABLE');
    } finally {
      clearTimeout(timeoutId);
    }
  }

  async generateEmbeddings(texts: string[]): Promise<EmbeddingResult> {
    if (texts.length === 0) {
      return { embeddings: [], model: this.embedModel, provider: this.providerName };
    }

    const embeddings: number[][] = [];
    for (const text of texts) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

      try {
        const response = await fetch(`${this.normalizeBaseUrl()}/api/embeddings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: this.embedModel, prompt: text }),
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new AppError(`Local Ollama embedding failed (${response.status})`, 502, 'AI_PROVIDER_ERROR');
        }

        const data = (await response.json()) as { embedding?: number[] };
        if (!Array.isArray(data.embedding)) {
          throw new AppError('Invalid embedding response from Ollama.', 502, 'AI_PROVIDER_ERROR');
        }
        embeddings.push(data.embedding);
      } catch (err) {
        if (err instanceof AppError) throw err;
        throw new AppError('Local Ollama server is unreachable.', 503, 'AI_PROVIDER_UNAVAILABLE');
      } finally {
        clearTimeout(timeoutId);
      }
    }

    return {
      embeddings,
      model: this.embedModel,
      provider: this.providerName,
    };
  }
}
