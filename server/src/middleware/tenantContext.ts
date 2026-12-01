import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from './authenticate';
import { AppError } from './errorHandler';

export function tenantContext(
  req: any,
  _res: Response,
  next: NextFunction
): void {
  try {
    const user = req.user;
    if (!user || !user.organizationId) {
      throw new AppError('Tenant context missing. User is not assigned to an organization.', 403, 'TENANT_REQUIRED');
    }

    req.organizationId = user.organizationId;
    next();
  } catch (error) {
    next(error);
  }
}
