import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { tenantContext } from '../../middleware/tenantContext';
import { validate } from '../../middleware/validate';
import { aiChatSchema, documentIdParamSchema, ingestDocumentSchema } from '../../schemas/ai.schema';
import { AiController } from './ai.controller';

const router = Router();
const isTestEnv = process.env.NODE_ENV === 'test';

const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: isTestEnv ? 500 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      success: false,
      message: 'Too many AI requests. Please wait a minute before trying again.',
      code: 'AI_RATE_LIMIT_EXCEEDED',
      errors: [],
    });
  },
});

router.use(authenticate, tenantContext);

const KB_ADMIN_ROLES = ['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER'];

router.get('/status', AiController.status);
router.get('/documents', AiController.listDocuments);
router.post('/documents', authorize(KB_ADMIN_ROLES), aiRateLimiter, validate(ingestDocumentSchema), AiController.ingestDocument);
router.delete('/documents/:id', authorize(KB_ADMIN_ROLES), validate(documentIdParamSchema), AiController.deleteDocument);
router.post('/chat', aiRateLimiter, validate(aiChatSchema), AiController.chat);

// Deterministic AI Sales Intelligence (0 AI quota consumed)
router.get('/intelligence/leads', AiController.leadScores);
router.get('/intelligence/deals', AiController.dealProbabilities);
router.get('/intelligence/forecast', AiController.salesForecast);

export default router;
