import { Router } from 'express';
import { AuditController } from './audit.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantContext } from '../../middleware/tenantContext';
import { authorize } from '../../middleware/authorize';

const router = Router();

router.use(authenticate, tenantContext, authorize(['SUPER_ADMIN', 'COMPANY_ADMIN']));

router.get('/', AuditController.listLogs);

export default router;
