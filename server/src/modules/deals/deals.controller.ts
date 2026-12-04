import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { sendSuccess } from '../../utils/response';
import { AppError } from '../../middleware/errorHandler';
import { createAuditLog } from '../../utils/auditLogger';
import { parsePaginationParams } from '../../utils/pagination';
import { roundToTwoDecimals } from '../../utils/money';

export class DealsController {
  static async getKanban(req: any, res: Response, next: NextFunction) {
    try {
      // 1. Fetch organization pipeline stages
      const stages = await prisma.dealStage.findMany({
        where: { organizationId: req.organizationId },
        orderBy: { displayOrder: 'asc' },
      });

      // 2. Fetch active deals
      const where: any = {
        organizationId: req.organizationId,
        deletedAt: null,
      };

      if (req.user.role === 'SALES_EXECUTIVE') {
        where.ownerUserId = req.user.userId;
      }

      const deals = await prisma.deal.findMany({
        where,
        include: {
          customer: { select: { id: true, companyName: true } },
          ownerUser: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: [{ positionInStage: 'asc' }, { updatedAt: 'desc' }],
      });

      // 3. Group deals by stage with stage metadata & aggregated column value
      const kanbanColumns = stages.map((stage) => {
        const stageDeals = deals.filter((d) => d.stageId === stage.id);
        const totalValue = stageDeals.reduce((sum, d) => sum + Number(d.value || 0), 0);

        return {
          ...stage,
          deals: stageDeals,
          dealCount: stageDeals.length,
          totalValue,
        };
      });

      return sendSuccess({ res, data: kanbanColumns });
    } catch (error) {
      next(error);
    }
  }

  static async listDeals(req: any, res: Response, next: NextFunction) {
    try {
      const { search, stageId, page = '1', limit = '25' } = req.query;
      const { page: pageNum, limit: limitNum, skip } = parsePaginationParams(page, limit, 25, 100);

      const where: any = {
        organizationId: req.organizationId,
        deletedAt: null,
      };

      if (req.user.role === 'SALES_EXECUTIVE') {
        where.ownerUserId = req.user.userId;
      }

      if (stageId) where.stageId = String(stageId);
      if (search) {
        where.OR = [
          { title: { contains: String(search) } },
          { customer: { companyName: { contains: String(search) } } },
        ];
      }

      const [deals, totalCount] = await Promise.all([
        prisma.deal.findMany({
          where,
          include: {
            customer: { select: { id: true, companyName: true } },
            stage: true,
            ownerUser: { select: { id: true, firstName: true, lastName: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limitNum,
        }),
        prisma.deal.count({ where }),
      ]);

      return sendSuccess({
        res,
        data: deals,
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

  static async getDeal(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const deal = await prisma.deal.findFirst({
        where: { id, organizationId: req.organizationId, deletedAt: null },
        include: {
          customer: {
            include: { contacts: true },
          },
          stage: true,
          ownerUser: { select: { id: true, firstName: true, lastName: true, email: true } },
          quotations: true,
          activities: {
            include: { user: { select: { firstName: true, lastName: true } } },
            orderBy: { scheduledAt: 'desc' },
          },
        },
      });

      if (!deal) {
        throw new AppError('Deal not found', 404, 'NOT_FOUND');
      }

      return sendSuccess({ res, data: deal });
    } catch (error) {
      next(error);
    }
  }

  static async createDeal(req: any, res: Response, next: NextFunction) {
    try {
      const {
        customerId,
        stageId,
        title,
        value,
        probability,
        expectedCloseDate,
        ownerUserId,
        notes,
      } = req.body;

      // 1. Verify Customer exists and belongs to this organization
      const customer = await prisma.customer.findFirst({
        where: { id: customerId, organizationId: req.organizationId, deletedAt: null },
      });

      if (!customer) {
        throw new AppError('Customer not found in your organization', 404, 'CUSTOMER_NOT_FOUND');
      }

      // 2. Verify Deal Stage exists in this organization
      const stage = await prisma.dealStage.findFirst({
        where: { id: stageId, organizationId: req.organizationId },
      });

      if (!stage) {
        throw new AppError('Stage not found', 404, 'STAGE_NOT_FOUND');
      }

      const trimmedTitle = String(title).trim();

      // Duplicate prevention: check if an identical open deal title exists for this customer
      const existingOpenDeal = await prisma.deal.findFirst({
        where: {
          organizationId: req.organizationId,
          customerId,
          title: trimmedTitle,
          deletedAt: null,
          closedAt: null,
        },
      });

      if (existingOpenDeal) {
        throw new AppError(
          `An active deal with title "${trimmedTitle}" already exists for this customer.`,
          409,
          'DUPLICATE_DEAL'
        );
      }

      const effectiveOwner =
        req.user.role === 'SALES_EXECUTIVE' ? req.user.userId : (ownerUserId || req.user.userId);

      const deal = await prisma.deal.create({
        data: {
          organizationId: req.organizationId,
          customerId,
          stageId,
          title: trimmedTitle,
          value: roundToTwoDecimals(value || 0),
          probability: probability ?? stage.defaultProbability,
          expectedCloseDate: expectedCloseDate ? new Date(expectedCloseDate) : null,
          ownerUserId: effectiveOwner,
          notes,
        },
        include: {
          stage: true,
          customer: true,
        },
      });

      await createAuditLog({
        req,
        action: 'CREATE',
        entityType: 'DEAL',
        entityId: deal.id,
        newValues: { title, value, stage: stage.name },
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: deal,
        message: 'Deal created successfully',
      });
    } catch (error) {
      next(error);
    }
  }

  static async updateDeal(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const existing = await prisma.deal.findFirst({
        where: { id, organizationId: req.organizationId },
      });

      if (!existing) {
        throw new AppError('Deal not found', 404, 'NOT_FOUND');
      }

      // Check ownership if user is SALES_EXECUTIVE
      if (req.user.role === 'SALES_EXECUTIVE' && existing.ownerUserId !== req.user.userId) {
        throw new AppError('You do not have permission to modify this deal', 403, 'FORBIDDEN');
      }

      // Mass assignment protection: whitelist permitted fields only
      const {
        title,
        value,
        probability,
        expectedCloseDate,
        notes,
        ownerUserId,
        positionInStage,
      } = req.body;

      const updateData: any = {};
      if (title !== undefined) updateData.title = String(title).trim();
      if (value !== undefined) updateData.value = roundToTwoDecimals(value);
      if (probability !== undefined) updateData.probability = Number(probability);
      if (expectedCloseDate !== undefined) {
        updateData.expectedCloseDate = expectedCloseDate ? new Date(expectedCloseDate) : null;
      }
      if (notes !== undefined) updateData.notes = notes;
      if (positionInStage !== undefined) updateData.positionInStage = Number(positionInStage);

      // Only Managers and Admins can reassign deals
      if (ownerUserId !== undefined) {
        if (req.user.role === 'SALES_EXECUTIVE' && ownerUserId !== existing.ownerUserId) {
          throw new AppError('Sales Executives cannot reassign deals', 403, 'FORBIDDEN');
        }
        updateData.ownerUserId = ownerUserId;
      }

      const updated = await prisma.deal.update({
        where: { id },
        data: updateData,
        include: { stage: true, customer: true },
      });

      return sendSuccess({ res, data: updated, message: 'Deal updated' });
    } catch (error) {
      next(error);
    }
  }

  static async updateStage(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { stageId, positionInStage = 0 } = req.body;

      const existing = await prisma.deal.findFirst({
        where: { id, organizationId: req.organizationId },
        include: { stage: true },
      });

      if (!existing) {
        throw new AppError('Deal not found', 404, 'NOT_FOUND');
      }

      // Check ownership if user is SALES_EXECUTIVE
      if (req.user.role === 'SALES_EXECUTIVE' && existing.ownerUserId !== req.user.userId) {
        throw new AppError('You do not have permission to move this deal', 403, 'FORBIDDEN');
      }

      const targetStage = await prisma.dealStage.findFirst({
        where: { id: stageId, organizationId: req.organizationId },
      });

      if (!targetStage) {
        throw new AppError('Target stage not found', 404, 'NOT_FOUND');
      }

      const updateData: any = {
        stageId,
        positionInStage,
      };

      // If moved to won stage
      if (targetStage.isWon) {
        updateData.probability = 100;
        updateData.closedAt = new Date();
      } else if (targetStage.isLost) {
        updateData.probability = 0;
        updateData.closedAt = new Date();
      } else {
        updateData.probability = targetStage.defaultProbability;
      }

      const updated = await prisma.deal.update({
        where: { id },
        data: updateData,
        include: { stage: true, customer: true },
      });

      await createAuditLog({
        req,
        action: 'STATUS_CHANGE',
        entityType: 'DEAL',
        entityId: id,
        oldValues: { stage: existing.stage.name },
        newValues: { stage: targetStage.name },
      });

      return sendSuccess({
        res,
        data: updated,
        message: `Deal moved to ${targetStage.name}`,
      });
    } catch (error) {
      next(error);
    }
  }

  static async closeDeal(req: any, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { isWon, winLossReason } = req.body;

      const targetStage = await prisma.dealStage.findFirst({
        where: {
          organizationId: req.organizationId,
          ...(isWon ? { isWon: true } : { isLost: true }),
        },
      });

      if (!targetStage) {
        throw new AppError('Target closing stage not configured', 500, 'STAGE_NOT_FOUND');
      }

      const updated = await prisma.deal.update({
        where: { id },
        data: {
          stageId: targetStage.id,
          probability: isWon ? 100 : 0,
          winLossReason,
          closedAt: new Date(),
        },
        include: { stage: true },
      });

      await createAuditLog({
        req,
        action: 'STATUS_CHANGE',
        entityType: 'DEAL',
        entityId: id,
        newValues: { status: isWon ? 'WON' : 'LOST', reason: winLossReason },
      });

      return sendSuccess({
        res,
        data: updated,
        message: `Deal marked as ${isWon ? 'Won' : 'Lost'}`,
      });
    } catch (error) {
      next(error);
    }
  }

  static async listStages(req: any, res: Response, next: NextFunction) {
    try {
      const stages = await prisma.dealStage.findMany({
        where: { organizationId: req.organizationId },
        orderBy: { displayOrder: 'asc' },
      });
      return sendSuccess({ res, data: stages });
    } catch (error) {
      next(error);
    }
  }
}
