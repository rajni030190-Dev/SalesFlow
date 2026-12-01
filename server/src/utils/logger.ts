/**
 * SalesFlow CRM – Structured Application Logger & Observability Engine
 * Supports correlation IDs, multi-tenant context, sensitive data redaction, and environment formatting.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'audit';

export interface LogContext {
  requestId?: string;
  organizationId?: string;
  userId?: string;
  method?: string;
  url?: string;
  statusCode?: number;
  durationMs?: number;
  [key: string]: any;
}

const SENSITIVE_KEYS = new Set([
  'password',
  'refreshtoken',
  'token',
  'authorization',
  'cookie',
  'secret',
  'jwt',
  'apikey',
  'creditcard',
  'access_token',
  'refresh_token',
]);

export function redactSensitiveData(obj: any): any {
  if (!obj || typeof obj !== 'object') {
    return obj;
  }

  if (Array.isArray(obj)) {
    return obj.map(redactSensitiveData);
  }

  const redacted: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      redacted[key] = '[REDACTED]';
    } else if (typeof value === 'object' && value !== null) {
      redacted[key] = redactSensitiveData(value);
    } else {
      redacted[key] = value;
    }
  }
  return redacted;
}

class Logger {
  private isProduction = process.env.NODE_ENV === 'production';
  private isTest = process.env.NODE_ENV === 'test';

  private output(level: LogLevel, message: string, context?: LogContext, error?: any) {
    if (this.isTest && level !== 'error') {
      return;
    }

    const timestamp = new Date().toISOString();
    const sanitizedContext = context ? redactSensitiveData(context) : undefined;

    const logEntry: Record<string, any> = {
      timestamp,
      level: level.toUpperCase(),
      message,
      ...(sanitizedContext ? { context: sanitizedContext } : {}),
    };

    if (error) {
      logEntry.error = {
        name: error.name,
        message: error.message,
        ...(this.isProduction ? {} : { stack: error.stack }),
      };
    }

    if (this.isProduction) {
      // Production: Structured JSON to stdout/stderr
      const serialized = JSON.stringify(logEntry);
      if (level === 'error') {
        process.stderr.write(serialized + '\n');
      } else {
        process.stdout.write(serialized + '\n');
      }
    } else {
      // Development: Human-readable format
      const colorMap: Record<LogLevel, string> = {
        debug: '\x1b[36m', // Cyan
        info: '\x1b[32m',  // Green
        warn: '\x1b[33m',  // Yellow
        error: '\x1b[31m', // Red
        audit: '\x1b[35m', // Magenta
      };
      const reset = '\x1b[0m';
      const color = colorMap[level] || reset;
      const ctxStr = sanitizedContext ? ` | ${JSON.stringify(sanitizedContext)}` : '';
      const out = `${color}[${level.toUpperCase()}]${reset} ${timestamp} - ${message}${ctxStr}`;

      if (level === 'error') {
        console.error(out);
        if (error && !this.isProduction) {
          console.error(error);
        }
      } else {
        console.log(out);
      }
    }
  }

  info(message: string, context?: LogContext) {
    this.output('info', message, context);
  }

  warn(message: string, context?: LogContext) {
    this.output('warn', message, context);
  }

  error(message: string, error?: any, context?: LogContext) {
    this.output('error', message, context, error);
  }

  debug(message: string, context?: LogContext) {
    this.output('debug', message, context);
  }

  audit(event: string, context?: LogContext) {
    this.output('audit', `[AUDIT] ${event}`, context);
  }
}

export const logger = new Logger();
