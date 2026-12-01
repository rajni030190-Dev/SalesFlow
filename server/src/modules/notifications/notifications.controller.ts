import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { sendSuccess } from '../../utils/response';

export class NotificationsController {
  static async listNotifications(req: any, res: Response, next: NextFunction) {
    try {
      const notifications = await prisma.notification.findMany({
        where: {
          organizationId: req.organizationId,
          userId: req.user.userId,
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      });

      const unreadCount = await prisma.notification.count({
        where: {
          organizationId: req.organizationId,
          userId: req.user.userId,
          isRead: false,
        },
      });

      return sendSuccess({
        res,
        data: {
          notifications,
          unreadCount,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async markAsRead(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const updated = await prisma.notification.update({
        where: { id },
        data: { isRead: true },
      });
      return sendSuccess({ res, data: updated });
    } catch (error) {
      next(error);
    }
  }

  static async markAllAsRead(req: any, res: Response, next: NextFunction) {
    try {
      await prisma.notification.updateMany({
        where: {
          organizationId: req.organizationId,
          userId: req.user.userId,
          isRead: false,
        },
        data: { isRead: true },
      });
      return sendSuccess({ res, message: 'All notifications marked as read' });
    } catch (error) {
      next(error);
    }
  }
}
