import { Router } from 'express';
import { SalesTargetsController } from './salesTargets.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantContext } from '../../middleware/tenantContext';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { createSalesTargetSchema, updateSalesTargetSchema } from '../../schemas/salesTarget.schema';
import { uuidParamSchema, paginationQuerySchema } from '../../schemas/common.schema';

const router = Router();

router.use(authenticate, tenantContext);

router.get('/', validate(paginationQuerySchema), SalesTargetsController.listTargets);
router.get('/:id', validate(uuidParamSchema), SalesTargetsController.getTarget);
router.post(
  '/',
  authorize(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']),
  validate(createSalesTargetSchema),
  SalesTargetsController.createTarget
);
router.patch(
  '/:id',
  authorize(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']),
  validate(updateSalesTargetSchema),
  SalesTargetsController.updateTarget
);
router.post(
  '/:id/recalculate',
  authorize(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']),
  validate(uuidParamSchema),
  SalesTargetsController.recalculateAchievement
);

export default router;
