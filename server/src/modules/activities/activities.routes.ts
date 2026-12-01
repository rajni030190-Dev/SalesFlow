import { Router } from 'express';
import { ActivitiesController } from './activities.controller';
import { authenticate } from '../../middleware/authenticate';
import { tenantContext } from '../../middleware/tenantContext';
import { validate } from '../../middleware/validate';
import { createActivitySchema, updateActivitySchema } from '../../schemas/activity.schema';
import { uuidParamSchema, paginationQuerySchema } from '../../schemas/common.schema';

const router = Router();

router.use(authenticate, tenantContext);

router.get('/', validate(paginationQuerySchema), ActivitiesController.listActivities);
router.get('/calendar', ActivitiesController.getCalendar);
router.post('/', validate(createActivitySchema), ActivitiesController.createActivity);
router.patch('/:id', validate(updateActivitySchema), ActivitiesController.updateActivity);
router.delete('/:id', validate(uuidParamSchema), ActivitiesController.deleteActivity);

export default router;
