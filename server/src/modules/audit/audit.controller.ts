import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { sendSuccess } from '../../utils/response';
import { parsePaginationParams } from '../../utils/pagination';

export class AuditController {
  static async listLogs(req: any, res: Response, next: NextFunction) {
    try {
      const { entityType, action, page = '1', limit = '50' } = req.query;
      const { page: pageNum, limit: limitNum, skip } = parsePaginationParams(page, limit, 50, 100);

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
