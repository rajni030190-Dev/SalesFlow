import { Router } from 'express';
import { CustomersController } from './customers.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantContext } from '../../middleware/tenantContext';
import { validate } from '../../middleware/validate';
import {
  createCustomerSchema,
  updateCustomerSchema,
  addContactSchema,
} from '../../schemas/customer.schema';
import { uuidParamSchema, paginationQuerySchema } from '../../schemas/common.schema';

const router = Router();

router.use(authenticate, tenantContext);

router.get('/', validate(paginationQuerySchema), CustomersController.listCustomers);
router.post('/', validate(createCustomerSchema), CustomersController.createCustomer);
router.get('/:id', validate(uuidParamSchema), CustomersController.getCustomer);
router.patch('/:id', validate(updateCustomerSchema), CustomersController.updateCustomer);
router.post('/:id/contacts', validate(addContactSchema), CustomersController.addContact);

export default router;
