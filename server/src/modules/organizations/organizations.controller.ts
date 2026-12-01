import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';

export class OrganizationsController {
  static async listAll(req: any, res: Response, next: NextFunction) {
    try {
      const orgs = await prisma.organization.findMany({
        include: {
          _count: {
            select: { users: true, leads: true, deals: true, customers: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
      return sendSuccess({ res, data: orgs });
    } catch (error) {
      next(error);
    }
  }

  static async getCurrent(req: any, res: Response, next: NextFunction) {
    try {
      const org = await prisma.organization.findUnique({
        where: { id: req.organizationId },
        include: {
          _count: {
            select: { users: true, leads: true, deals: true, customers: true },
          },
        },
      });

      if (!org) {
        throw new AppError('Organization not found', 404, 'NOT_FOUND');
      }

      return sendSuccess({ res, data: org });
    } catch (error) {
      next(error);
    }
  }

  static async updateCurrent(req: any, res: Response, next: NextFunction) {
    try {
      const { name, currency, logoUrl } = req.body;
      const updated = await prisma.organization.update({
        where: { id: req.organizationId },
        data: {
          name,
          currency,
          logoUrl,
        },
      });
      return sendSuccess({ res, data: updated, message: 'Organization updated' });
    } catch (error) {
      next(error);
    }
  }
}
