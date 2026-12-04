import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { createAuditLog } from '../../utils/auditLogger';
import { roundToTwoDecimals } from '../../utils/money';

export class SalesTargetsController {
  static async listTargets(req: any, res: Response, next: NextFunction) {
    try {
      const { period, userId, teamId } = req.query;

      const where: any = {
        organizationId: req.organizationId,
      };

      if (req.user.role === 'SALES_EXECUTIVE') {
        where.userId = req.user.userId;
      } else if (userId) {
        where.userId = String(userId);
      }

      if (teamId) where.teamId = String(teamId);
      if (period) where.period = String(period);

      const targets = await prisma.salesTarget.findMany({
        where,
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true } },
          team: { select: { id: true, name: true } },
        },
        orderBy: { startDate: 'desc' },
      });

      return sendSuccess({ res, data: targets });
    } catch (error) {
      next(error);
    }
  }

  static async getTarget(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const target = await prisma.salesTarget.findFirst({
        where: { id, organizationId: req.organizationId },
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true } },
          team: { select: { id: true, name: true } },
        },
      });

      if (!target) {
        throw new AppError('Sales target not found', 404, 'NOT_FOUND');
      }

      if (req.user.role === 'SALES_EXECUTIVE' && target.userId !== req.user.userId) {
        throw new AppError('Forbidden: You can only view your own targets', 403, 'FORBIDDEN');
      }

      return sendSuccess({ res, data: target });
    } catch (error) {
      next(error);
    }
  }

  static async createTarget(req: any, res: Response, next: NextFunction) {
    try {
      const {
        userId,
        teamId,
        period,
        startDate,
        endDate,
        revenueTarget,
        dealCountTarget,
      } = req.body;

      if (!userId && !teamId) {
        throw new AppError('Either userId or teamId must be provided for a sales target', 400, 'TARGET_RECIPIENT_REQUIRED');
      }

      // Verify recipient belongs to this organization
      if (userId) {
        const user = await prisma.user.findFirst({
          where: { id: userId, organizationId: req.organizationId, isActive: true },
        });
        if (!user) throw new AppError('Target user not found in this organization', 404, 'USER_NOT_FOUND');
      }

      if (teamId) {
        const team = await prisma.team.findFirst({
          where: { id: teamId, organizationId: req.organizationId },
        });
        if (!team) throw new AppError('Target team not found in this organization', 404, 'TEAM_NOT_FOUND');
      }

      const target = await prisma.salesTarget.create({
        data: {
          organizationId: req.organizationId,
          userId: userId || null,
          teamId: teamId || null,
          period: period || 'MONTHLY',
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          revenueTarget: roundToTwoDecimals(revenueTarget || 0),
          dealCountTarget: Number(dealCountTarget) || 0,
          achievedRevenue: 0,
          achievedDeals: 0,
        },
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true } },
          team: { select: { id: true, name: true } },
        },
      });

      await createAuditLog({
        req,
        action: 'CREATE',
        entityType: 'SALES_TARGET',
        entityId: target.id,
        newValues: { period, revenueTarget, dealCountTarget },
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: target,
        message: 'Sales target created successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateTarget(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const existing = await prisma.salesTarget.findFirst({
        where: { id, organizationId: req.organizationId },
      });

      if (!existing) {
        throw new AppError('Sales target not found', 404, 'NOT_FOUND');
      }

      const {
        period,
        startDate,
        endDate,
        revenueTarget,
        dealCountTarget,
        achievedRevenue,
        achievedDeals,
      } = req.body;

      const updateData: any = {};
      if (period !== undefined) updateData.period = period;
      if (startDate !== undefined) updateData.startDate = new Date(startDate);
      if (endDate !== undefined) updateData.endDate = new Date(endDate);
      if (revenueTarget !== undefined) updateData.revenueTarget = roundToTwoDecimals(revenueTarget);
      if (dealCountTarget !== undefined) updateData.dealCountTarget = Number(dealCountTarget);
      if (achievedRevenue !== undefined) updateData.achievedRevenue = roundToTwoDecimals(achievedRevenue);
      if (achievedDeals !== undefined) updateData.achievedDeals = Number(achievedDeals);

      const updated = await prisma.salesTarget.update({
        where: { id },
        data: updateData,
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true } },
          team: { select: { id: true, name: true } },
        },
      });

      await createAuditLog({
        req,
        action: 'UPDATE',
        entityType: 'SALES_TARGET',
        entityId: id,
        newValues: updateData,
      });

      return sendSuccess({ res, data: updated, message: 'Sales target updated successfully' });
    } catch (error) {
      next(error);
    }
  }

  static async recalculateAchievement(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const target = await prisma.salesTarget.findFirst({
        where: { id, organizationId: req.organizationId },
      });

      if (!target) {
        throw new AppError('Sales target not found', 404, 'NOT_FOUND');
      }

      // Query actual closed won deals within target dates
      const wonStages = await prisma.dealStage.findMany({
        where: { organizationId: req.organizationId, isWon: true },
        select: { id: true },
      });
      const wonStageIds = wonStages.map((s) => s.id);

      const dealWhere: any = {
        organizationId: req.organizationId,
        stageId: { in: wonStageIds },
        closedAt: {
          gte: target.startDate,
          lte: target.endDate,
        },
        deletedAt: null,
      };

      if (target.userId) {
        dealWhere.ownerUserId = target.userId;
      } else if (target.teamId) {
        const teamMembers = await prisma.user.findMany({
          where: { teamId: target.teamId, organizationId: req.organizationId },
          select: { id: true },
        });
        dealWhere.ownerUserId = { in: teamMembers.map((m) => m.id) };
      }

      const dealStats = await prisma.deal.aggregate({
        where: dealWhere,
        _sum: { value: true },
        _count: { id: true },
      });

      const achievedRevenue = Number(dealStats._sum.value || 0);
      const achievedDeals = dealStats._count.id;

      const updated = await prisma.salesTarget.update({
        where: { id },
        data: {
          achievedRevenue: roundToTwoDecimals(achievedRevenue),
          achievedDeals,
        },
      });

      return sendSuccess({
        res,
        data: updated,
        message: 'Sales target achievements recalculated from database deals',
      });
    } catch (error) {
      next(error);
    }
  }
}
