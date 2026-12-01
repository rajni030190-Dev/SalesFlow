import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { sendSuccess } from '../../utils/response';

export class AuditController {
  static async listLogs(req: any, res: Response, next: NextFunction) {
    try {
      const { entityType, action, page = '1', limit = '50' } = req.query;
      const pageNum = parseInt(page as string, 10);
      const limitNum = parseInt(limit as string, 10);
      const skip = (pageNum - 1) * limitNum;

      const where: any = {
        organizationId: req.organizationId,
      };

      if (entityType) where.entityType = String(entityType);
      if (action) where.action = String(action);

      const [logs, totalCount] = await Promise.all([
        prisma.auditLog.findMany({
          where,
          include: {
            user: { select: { firstName: true, lastName: true, email: true, role: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limitNum,
        }),
        prisma.auditLog.count({ where }),
      ]);

      return sendSuccess({
        res,
        data: logs,
        meta: {
          page: pageNum,
          limit: limitNum,
          totalCount,
          totalPages: Math.ceil(totalCount / limitNum),
        },
      });
    } catch (error) {
      next(error);
    }
  }
}
