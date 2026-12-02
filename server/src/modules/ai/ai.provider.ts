import { env } from '../../config/env';
import { AppError } from '../../middleware/errorHandler';
import { IAIProvider } from './ai.types';
import { CloudflareAIProvider } from './providers/cloudflare.provider';
import { OllamaProvider } from './providers/ollama.provider';

export function getConfiguredAIProvider(): IAIProvider | null {
  if (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN) {
    return new CloudflareAIProvider(
      env.CLOUDFLARE_ACCOUNT_ID,
      env.CLOUDFLARE_API_TOKEN,
      env.CLOUDFLARE_AI_CHAT_MODEL,
      env.CLOUDFLARE_AI_EMBED_MODEL
    );
  }

  if (env.OLLAMA_BASE_URL) {
    return new OllamaProvider(
      env.OLLAMA_BASE_URL,
      env.OLLAMA_CHAT_MODEL,
      env.OLLAMA_EMBED_MODEL
    );
  }

  return null;
}

export function requireAIProvider(): IAIProvider {
  const provider = getConfiguredAIProvider();
  if (!provider) {
    throw new AppError(
      'SalesMind AI is not configured. Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (or OLLAMA_BASE_URL locally).',
      503,
      'AI_NOT_CONFIGURED'
    );
  }
  return provider;
}
