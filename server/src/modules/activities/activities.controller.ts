import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';

export class ActivitiesController {
  static async listActivities(req: any, res: Response, next: NextFunction) {
    try {
      const { status, type, leadId, customerId, dealId, overdue } = req.query;

      const where: any = {
        organizationId: req.organizationId,
      };

      if (req.user.role === 'SALES_EXECUTIVE') {
        where.userId = req.user.userId;
      }

      if (status) where.status = String(status);
      if (type) where.type = String(type);
      if (leadId) where.leadId = String(leadId);
      if (customerId) where.customerId = String(customerId);
      if (dealId) where.dealId = String(dealId);

      if (overdue === 'true') {
        where.status = 'PENDING';
        where.scheduledAt = { lt: new Date() };
      }

      const activities = await prisma.activity.findMany({
        where,
        include: {
          user: { select: { id: true, firstName: true, lastName: true } },
          lead: { select: { id: true, firstName: true, lastName: true, companyName: true } },
          customer: { select: { id: true, companyName: true } },
          deal: { select: { id: true, title: true } },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 200,
      });

      return sendSuccess({ res, data: activities });
    } catch (error) {
      next(error);
    }
  }

  static async getCalendar(req: any, res: Response, next: NextFunction) {
    try {
      const { start, end } = req.query;

      const where: any = {
        organizationId: req.organizationId,
      };

      if (req.user.role === 'SALES_EXECUTIVE') {
        where.userId = req.user.userId;
      }

      if (start && end) {
        where.scheduledAt = {
          gte: new Date(String(start)),
          lte: new Date(String(end)),
        };
      }

      const activities = await prisma.activity.findMany({
        where,
        include: {
          lead: { select: { firstName: true, lastName: true, companyName: true } },
          customer: { select: { companyName: true } },
          deal: { select: { title: true } },
        },
        orderBy: { scheduledAt: 'asc' },
        take: 200,
      });

      return sendSuccess({ res, data: activities });
    } catch (error) {
      next(error);
    }
  }

  static async createActivity(req: any, res: Response, next: NextFunction) {
    try {
      const {
        type,
        subject,
        description,
        scheduledAt,
        reminderAt,
        leadId,
        customerId,
        dealId,
      } = req.body;

      // Validate references belong to authenticated organization
      if (leadId) {
        const lead = await prisma.lead.findFirst({
          where: { id: leadId, organizationId: req.organizationId, deletedAt: null },
        });
        if (!lead) throw new AppError('Associated lead not found in your organization', 404, 'LEAD_NOT_FOUND');
      }

      if (customerId) {
        const customer = await prisma.customer.findFirst({
          where: { id: customerId, organizationId: req.organizationId, deletedAt: null },
        });
        if (!customer) throw new AppError('Associated customer not found in your organization', 404, 'CUSTOMER_NOT_FOUND');
      }

      if (dealId) {
        const deal = await prisma.deal.findFirst({
          where: { id: dealId, organizationId: req.organizationId, deletedAt: null },
        });
        if (!deal) throw new AppError('Associated deal not found in your organization', 404, 'DEAL_NOT_FOUND');
      }

      const activity = await prisma.activity.create({
        data: {
          organizationId: req.organizationId,
          userId: req.user.userId,
          type: type || 'TASK',
          subject: String(subject).trim(),
          description,
          scheduledAt: new Date(scheduledAt),
          reminderAt: reminderAt ? new Date(reminderAt) : null,
          leadId: leadId || null,
          customerId: customerId || null,
          dealId: dealId || null,
        },
        include: {
          user: { select: { firstName: true, lastName: true } },
        },
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: activity,
        message: 'Activity scheduled',
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateActivity(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const existing = await prisma.activity.findFirst({
        where: { id, organizationId: req.organizationId },
      });

      if (!existing) {
        throw new AppError('Activity not found', 404, 'NOT_FOUND');
      }

      // If user is SALES_EXECUTIVE, verify activity ownership
      if (req.user.role === 'SALES_EXECUTIVE' && existing.userId !== req.user.userId) {
        throw new AppError('Access forbidden: You can only modify your own activities', 403, 'FORBIDDEN');
      }

      const { type, subject, description, scheduledAt, reminderAt, status } = req.body;
      const dataToUpdate: any = {};
      if (type !== undefined) dataToUpdate.type = type;
      if (subject !== undefined) dataToUpdate.subject = subject;
      if (description !== undefined) dataToUpdate.description = description;
      if (scheduledAt !== undefined) dataToUpdate.scheduledAt = new Date(scheduledAt);
      if (reminderAt !== undefined) dataToUpdate.reminderAt = reminderAt ? new Date(reminderAt) : null;
      if (status !== undefined) {
        dataToUpdate.status = status;
        if (status === 'COMPLETED' && !existing.completedAt) {
          dataToUpdate.completedAt = new Date();
        }
      }

      const updated = await prisma.activity.update({
        where: { id },
        data: dataToUpdate,
      });

      return sendSuccess({ res, data: updated, message: 'Activity updated' });
    } catch (error) {
      next(error);
    }
  }

  static async deleteActivity(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const existing = await prisma.activity.findFirst({
        where: { id, organizationId: req.organizationId },
      });

      if (!existing) {
        throw new AppError('Activity not found', 404, 'NOT_FOUND');
      }

      // If user is SALES_EXECUTIVE, verify activity ownership
      if (req.user.role === 'SALES_EXECUTIVE' && existing.userId !== req.user.userId) {
        throw new AppError('Access forbidden: You can only delete your own activities', 403, 'FORBIDDEN');
      }

      await prisma.activity.delete({ where: { id } });
      return sendSuccess({ res, message: 'Activity deleted' });
    } catch (error) {
      next(error);
    }
  }
}
