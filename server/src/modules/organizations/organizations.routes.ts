import { Router } from 'express';
import { OrganizationsController } from './organizations.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantContext } from '../../middleware/tenantContext';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import { updateOrganizationSchema } from '../../schemas/organization.schema';
import { paginationQuerySchema } from '../../schemas/common.schema';

const router = Router();

router.use(authenticate);

// Super Admin can list all organizations
router.get('/', authorize(['SUPER_ADMIN']), validate(paginationQuerySchema), OrganizationsController.listAll);

// Company Admin can view & edit their own organization
router.get('/current', tenantContext, authorize(['SUPER_ADMIN', 'COMPANY_ADMIN']), OrganizationsController.getCurrent);
router.patch('/current', tenantContext, authorize(['SUPER_ADMIN', 'COMPANY_ADMIN']), validate(updateOrganizationSchema), OrganizationsController.updateCurrent);

export default router;
