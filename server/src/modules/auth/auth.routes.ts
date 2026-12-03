import { Router } from 'express';
import { AuthController } from './auth.controller';
import { validate } from '../../middleware/validate';
import { loginSchema, registerOrgSchema, refreshTokenSchema, forgotPasswordSchema } from '../../schemas/auth.schema';
import { acceptInvitationSchema } from '../../schemas/user.schema';
import { authenticate } from '../../middleware/authenticate';

const router = Router();

router.post('/login', validate(loginSchema), AuthController.login);
router.post('/register', validate(registerOrgSchema), AuthController.register);
router.get('/invitations/:token', AuthController.getInvitation);
router.post('/invitations/accept', validate(acceptInvitationSchema), AuthController.acceptInvitation);
router.post('/refresh', validate(refreshTokenSchema), AuthController.refresh);
router.post('/logout', AuthController.logout);
router.post('/forgot-password', validate(forgotPasswordSchema), AuthController.forgotPassword);
router.get('/me', authenticate, AuthController.me);

export default router;
