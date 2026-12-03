import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';

if (nodeEnv === 'production') {
  const requiredVars = ['DATABASE_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET'] as const;
  const missingVars = requiredVars.filter((key) => !process.env[key]);
  if (missingVars.length > 0) {
    throw new Error(`Missing required production environment variables: ${missingVars.join(', ')}`);
  }
}

export const env = {
  NODE_ENV: nodeEnv,
  PORT: parseInt(process.env.PORT || '5000', 10),
  DATABASE_URL: process.env.DATABASE_URL || 'file:./dev.db',
  JWT_SECRET: process.env.JWT_SECRET || 'super-secret-salesflow-jwt-access-key-2026-production',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '15m',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'super-secret-salesflow-jwt-refresh-key-2026-production',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  BREVO_API_KEY: process.env.BREVO_API_KEY || '',
  BREVO_SENDER_EMAIL: process.env.BREVO_SENDER_EMAIL || 'noreply@salesflow.app',
  BREVO_SENDER_NAME: process.env.BREVO_SENDER_NAME || 'SalesFlow CRM',
  CLOUDFLARE_ACCOUNT_ID: (process.env.CLOUDFLARE_ACCOUNT_ID || '').trim(),
  CLOUDFLARE_API_TOKEN: (process.env.CLOUDFLARE_API_TOKEN || '').trim(),
  CLOUDFLARE_AI_CHAT_MODEL: process.env.CLOUDFLARE_AI_CHAT_MODEL || '@cf/meta/llama-3.1-8b-instruct',
  CLOUDFLARE_AI_EMBED_MODEL: process.env.CLOUDFLARE_AI_EMBED_MODEL || '@cf/baai/bge-base-en-v1.5',
  OLLAMA_BASE_URL: process.env.OLLAMA_BASE_URL || '',
  OLLAMA_CHAT_MODEL: process.env.OLLAMA_CHAT_MODEL || 'llama3.2',
  OLLAMA_EMBED_MODEL: process.env.OLLAMA_EMBED_MODEL || 'nomic-embed-text',
  AI_DAILY_USER_LIMIT: parseInt(process.env.AI_DAILY_USER_LIMIT || '30', 10),
  AI_DAILY_ORG_LIMIT: parseInt(process.env.AI_DAILY_ORG_LIMIT || '100', 10),
  AI_DAILY_GLOBAL_LIMIT: parseInt(process.env.AI_DAILY_GLOBAL_LIMIT || '400', 10),
};
