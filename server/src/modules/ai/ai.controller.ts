import { Request, Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { AppError } from '../../middleware/errorHandler';
import { sendSuccess } from '../../utils/response';
import { getAiQuotaStatus } from './ai.quota';
import { ingestOrganizationDocument } from './ai.rag';
import { runSalesMindChat } from './ai.service';
import {
  estimateOpenDealProbabilities,
  ForecastPeriod,
  generateSalesForecast,
  scoreOrganizationLeads,
} from './ai.intelligence';

export class AiController {
  static async status(req: any, res: Response, next: NextFunction) {
    try {
      const organizationId = req.organizationId || req.user.organizationId;
      const status = await getAiQuotaStatus(organizationId, req.user.userId);
      return sendSuccess({ res, data: status });
    } catch (error) {
      next(error);
    }
  }

  static async listDocuments(req: any, res: Response, next: NextFunction) {
    try {
      const organizationId = req.organizationId || req.user.organizationId;
      const docs = await prisma.organizationDocument.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          title: true,
          fileType: true,
          status: true,
          createdAt: true,
          _count: { select: { chunks: true } },
        },
      });
      return sendSuccess({ res, data: docs });
    } catch (error) {
      next(error);
    }
  }

  static async ingestDocument(req: any, res: Response, next: NextFunction) {
    try {
      const organizationId = req.organizationId || req.user.organizationId;
      const { title, fileType, content } = req.body;
      const doc = await ingestOrganizationDocument({
        organizationId,
        uploadedById: req.user.userId,
        title,
        fileType,
        content,
      });

      return sendSuccess({
        res,
        statusCode: 201,
        data: doc,
        message: 'Document indexed for SalesMind AI',
      });
    } catch (error) {
      next(error);
    }
  }

  static async deleteDocument(req: any, res: Response, next: NextFunction) {
    try {
      const organizationId = req.organizationId || req.user.organizationId;
      const { id } = req.params;
      const doc = await prisma.organizationDocument.findFirst({
        where: { id, organizationId },
      });

      if (!doc) {
        throw new AppError('Document not found', 404, 'NOT_FOUND');
      }

      if (
        req.user.role === 'SALES_EXECUTIVE' &&
        doc.uploadedById !== req.user.userId
      ) {
        throw new AppError('You can only delete documents you uploaded', 403, 'FORBIDDEN');
      }

      await prisma.organizationDocument.delete({ where: { id: doc.id } });
      return sendSuccess({ res, message: 'Document deleted' });
    } catch (error) {
      next(error);
    }
  }

  static async chat(req: any, res: Response, next: NextFunction) {
    try {
      const organizationId = req.organizationId || req.user.organizationId;
      const { message, includeCrmContext, includeDocs } = req.body;
      const result = await runSalesMindChat({
        organizationId,
        userId: req.user.userId,
        role: req.user.role,
        message,
        includeCrmContext,
        includeDocs,
      });

      return sendSuccess({ res, data: result });
    } catch (error) {
      next(error);
    }
  }

  static async leadScores(req: any, res: Response, next: NextFunction) {
    try {
      const organizationId = req.organizationId || req.user.organizationId;
      const data = await scoreOrganizationLeads({
        organizationId,
        userId: req.user.userId,
        role: req.user.role,
      });
      return sendSuccess({ res, data });
    } catch (error) {
      next(error);
    }
  }

  static async dealProbabilities(req: any, res: Response, next: NextFunction) {
    try {
      const organizationId = req.organizationId || req.user.organizationId;
      const data = await estimateOpenDealProbabilities({
        organizationId,
        userId: req.user.userId,
        role: req.user.role,
      });
      return sendSuccess({ res, data });
    } catch (error) {
      next(error);
    }
  }

  static async salesForecast(req: any, res: Response, next: NextFunction) {
    try {
      const organizationId = req.organizationId || req.user.organizationId;
      const rawPeriod = String(req.query.period || 'THIS_MONTH').toUpperCase();
      const period: ForecastPeriod =
        rawPeriod === 'NEXT_MONTH' || rawPeriod === 'THIS_QUARTER' ? rawPeriod : 'THIS_MONTH';
      const data = await generateSalesForecast(
        {
          organizationId,
          userId: req.user.userId,
          role: req.user.role,
        },
        period
      );
      return sendSuccess({ res, data });
    } catch (error) {
      next(error);
    }
  }
}
