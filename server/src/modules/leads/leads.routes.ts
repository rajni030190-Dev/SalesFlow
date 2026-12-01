import { Router } from 'express';
import { LeadsController } from './leads.controller';
import { authenticate } from '../../middleware/authenticate';
import { authorize } from '../../middleware/authorize';
import { tenantContext } from '../../middleware/tenantContext';
import { validate } from '../../middleware/validate';
import { createLeadSchema, updateLeadSchema, convertLeadSchema } from '../../schemas/lead.schema';
import { uuidParamSchema, paginationQuerySchema } from '../../schemas/common.schema';

const router = Router();

router.use(authenticate, tenantContext);

router.get('/', validate(paginationQuerySchema), LeadsController.listLeads);
router.post('/', validate(createLeadSchema), LeadsController.createLead);
router.get('/export/csv', LeadsController.exportCsv);
router.post('/import/csv', LeadsController.importCsv);
router.get('/:id', validate(uuidParamSchema), LeadsController.getLead);
router.patch('/:id', validate(updateLeadSchema), LeadsController.updateLead);
router.delete('/:id', authorize(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']), validate(uuidParamSchema), LeadsController.deleteLead);
router.post('/:id/convert', validate(convertLeadSchema), LeadsController.convertLead);

export default router;
