import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { errorHandler } from './middleware/errorHandler';
import { requestCorrelation } from './middleware/requestCorrelation';
import { prisma } from './config/db';
import { logger } from './utils/logger';

// Route imports
import authRoutes from './modules/auth/auth.routes';
import orgRoutes from './modules/organizations/organizations.routes';
import userRoutes from './modules/users/users.routes';
import leadRoutes from './modules/leads/leads.routes';
import customerRoutes from './modules/customers/customers.routes';
import dealRoutes from './modules/deals/deals.routes';
import activityRoutes from './modules/activities/activities.routes';
import quotationRoutes from './modules/quotations/quotations.routes';
import analyticsRoutes from './modules/analytics/analytics.routes';
import notificationRoutes from './modules/notifications/notifications.routes';
import auditRoutes from './modules/audit/audit.routes';
import salesTargetRoutes from './modules/salesTargets/salesTargets.routes';
import aiRoutes from './modules/ai/ai.routes';
import docsRoutes from './docs/docs.routes';

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// 1. Request correlation, ID injection & observability
app.use(requestCorrelation);

// 2. Security and utility middlewares
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://unpkg.com'],
        imgSrc: ["'self'", 'data:', 'https://unpkg.com'],
        connectSrc: ["'self'"],
      },
    },
  })
);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// 3. Request Timeout Middleware (30 seconds)
app.use((req, res, next) => {
  const timeoutMs = 30000;
  const timer = setTimeout(() => {
    if (!res.headersSent) {
      res.status(504).json({
        success: false,
        message: 'Request timed out waiting for server processing',
        code: 'GATEWAY_TIMEOUT',
        errors: [],
      });
    }
  }, timeoutMs);

  res.on('finish', () => clearTimeout(timer));
  next();
});

// 4. Rate Limiting Configuration
const isTestEnv = process.env.NODE_ENV === 'test';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isTestEnv ? 1000 : 30, // Limit each IP
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many authentication attempts. Please try again later.',
      code: 'RATE_LIMIT_EXCEEDED',
      errors: [],
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication attempts. Please try again later.',
      },
    });
  },
});

const globalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isTestEnv ? 10000 : 500, // Limit each IP
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/auth/register' || req.path === '/auth/login',
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many requests. Please try again later.',
      code: 'RATE_LIMIT_EXCEEDED',
      errors: [],
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests. Please try again later.',
      },
    });
  },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: isTestEnv ? 1000 : 5, // Strict public workspace creation limit
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many workspace registrations from this IP. Please try again later.',
      code: 'REGISTER_RATE_LIMIT_EXCEEDED',
      errors: [],
      error: {
        code: 'REGISTER_RATE_LIMIT_EXCEEDED',
        message: 'Too many workspace registrations from this IP. Please try again later.',
      },
    });
  },
});

app.use('/api/v1/auth/login', authLimiter);
app.use('/api/v1/auth/register', registerLimiter);
app.use('/api/v1', globalApiLimiter);

// 5. Health Check & Reliability Probes
// Liveness probe: checks if Express process is responsive
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    service: 'SalesFlow API',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Readiness probe: verifies live database connectivity
app.get('/health/ready', async (req: Request, res: Response) => {
  const startNs = process.hrtime.bigint();
  try {
    // Ping database with 3 second timeout
    await Promise.race([
      prisma.$queryRawUnsafe('SELECT 1'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('DB Timeout')), 3000)),
    ]);

    const latencyMs = Math.round((Number(process.hrtime.bigint() - startNs) / 1_000_000) * 100) / 100;
    return res.status(200).json({
      status: 'ready',
      database: 'connected',
      latencyMs,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('Readiness probe failed: database connectivity check error', error, {
      requestId: req.id,
    });
    return res.status(503).json({
      status: 'unready',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

// 6. Interactive OpenAPI / Swagger Documentation
app.use('/api/v1/docs', docsRoutes);

// 7. Core API Domain Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/organizations', orgRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/leads', leadRoutes);
app.use('/api/v1/customers', customerRoutes);
app.use('/api/v1/deals', dealRoutes);
app.use('/api/v1/activities', activityRoutes);
app.use('/api/v1/quotations', quotationRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/audit', auditRoutes);
app.use('/api/v1/sales-targets', salesTargetRoutes);
app.use('/api/v1/ai', aiRoutes);

// 8. Centralized Error Handling Middleware
app.use(errorHandler);

export default app;
