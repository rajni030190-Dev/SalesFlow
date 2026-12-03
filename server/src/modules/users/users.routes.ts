import { Router } from 'express';
import { UsersController } from './users.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantContext } from '../../middleware/tenantContext';
import { authorize } from '../../middleware/authorize';
import { validate } from '../../middleware/validate';
import {
  createUserSchema,
  updateUserSchema,
  createTeamSchema,
  createInvitationSchema,
} from '../../schemas/user.schema';
import { paginationQuerySchema, uuidParamSchema } from '../../schemas/common.schema';

const router = Router();

router.use(authenticate, tenantContext);

// Users management
router.get('/', authorize(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']), validate(paginationQuerySchema), UsersController.listUsers);
router.post('/', authorize(['SUPER_ADMIN', 'COMPANY_ADMIN']), validate(createUserSchema), UsersController.createUser);
router.patch('/:id', authorize(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']), validate(updateUserSchema), UsersController.updateUser);

// Teams management
router.get('/teams/all', UsersController.listTeams);
router.post('/teams', authorize(['SUPER_ADMIN', 'COMPANY_ADMIN']), validate(createTeamSchema), UsersController.createTeam);

// Team invitations
router.get('/invitations', authorize(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']), UsersController.listInvitations);
router.post('/invitations', authorize(['SUPER_ADMIN', 'COMPANY_ADMIN']), validate(createInvitationSchema), UsersController.createInvitation);
router.delete('/invitations/:id', authorize(['SUPER_ADMIN', 'COMPANY_ADMIN']), validate(uuidParamSchema), UsersController.revokeInvitation);

export default router;
