import { Router } from 'express';
import { QuotationsController } from './quotations.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantContext } from '../../middleware/tenantContext';
import { validate } from '../../middleware/validate';
import { createQuotationSchema, updateQuotationStatusSchema } from '../../schemas/quotation.schema';
import { uuidParamSchema, paginationQuerySchema } from '../../schemas/common.schema';

const router = Router();

router.use(authenticate, tenantContext);

// Products catalog
router.get('/products', validate(paginationQuerySchema), QuotationsController.listProducts);
router.post('/products', QuotationsController.createProduct);

// Quotations
router.get('/', validate(paginationQuerySchema), QuotationsController.listQuotations);
router.post('/', validate(createQuotationSchema), QuotationsController.createQuotation);
router.get('/:id', validate(uuidParamSchema), QuotationsController.getQuotation);
router.patch('/:id/status', validate(updateQuotationStatusSchema), QuotationsController.updateStatus);

export default router;
