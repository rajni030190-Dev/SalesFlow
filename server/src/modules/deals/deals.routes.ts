import { Router } from 'express';
import { DealsController } from './deals.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantContext } from '../../middleware/tenantContext';
import { validate } from '../../middleware/validate';
import {
  createDealSchema,
  updateDealSchema,
  updateDealStageSchema,
  closeDealSchema,
} from '../../schemas/deal.schema';
import { uuidParamSchema, paginationQuerySchema } from '../../schemas/common.schema';

const router = Router();

router.use(authenticate, tenantContext);

router.get('/stages', DealsController.listStages);
router.get('/kanban', DealsController.getKanban);
router.get('/', validate(paginationQuerySchema), DealsController.listDeals);
router.post('/', validate(createDealSchema), DealsController.createDeal);
router.get('/:id', validate(uuidParamSchema), DealsController.getDeal);
router.patch('/:id', validate(updateDealSchema), DealsController.updateDeal);
router.patch('/:id/stage', validate(updateDealStageSchema), DealsController.updateStage);
router.post('/:id/close', validate(closeDealSchema), DealsController.closeDeal);

export default router;
