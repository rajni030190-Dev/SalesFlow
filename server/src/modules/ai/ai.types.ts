export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatCompletionOptions {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
}

export interface ChatCompletionResult {
  content: string;
  model: string;
  provider: 'cloudflare' | 'ollama';
}

export interface EmbeddingResult {
  embeddings: number[][];
  model: string;
  provider: 'cloudflare' | 'ollama';
}

export interface IAIProvider {
  readonly providerName: 'cloudflare' | 'ollama';
  readonly chatModel: string;
  readonly embedModel: string;
  generateChatCompletion(options: ChatCompletionOptions): Promise<ChatCompletionResult>;
  generateEmbeddings(texts: string[]): Promise<EmbeddingResult>;
}
