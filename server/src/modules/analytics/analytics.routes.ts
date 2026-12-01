import { Router } from 'express';
import { AnalyticsController } from './analytics.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantContext } from '../../middleware/tenantContext';

const router = Router();

router.use(authenticate, tenantContext);

router.get('/dashboard', AnalyticsController.getDashboard);
router.get('/revenue-trends', AnalyticsController.getRevenueTrends);
router.get('/rep-performance', AnalyticsController.getRepPerformance);
router.get('/lead-sources', AnalyticsController.getLeadSourcePerformance);

export default router;
