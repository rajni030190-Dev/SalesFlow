import { Response, NextFunction } from 'express';
import { prisma } from '../../config/db';
import { sendSuccess } from '../../utils/response';

export class AnalyticsController {
  static async getDashboard(req: any, res: Response, next: NextFunction) {
    try {
      const orgId = req.organizationId;
      const userId = req.user.role === 'SALES_EXECUTIVE' ? req.user.userId : undefined;

      const leadWhere: any = { organizationId: orgId, deletedAt: null };
      const dealWhere: any = { organizationId: orgId, deletedAt: null };
      const activityWhere: any = { organizationId: orgId };

      if (userId) {
        leadWhere.assignedUserId = userId;
        dealWhere.ownerUserId = userId;
        activityWhere.userId = userId;
      }

      // Dynamic Month-over-Month (MoM) calculations from actual database timestamps
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const sixtyDaysAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);

      const [
        totalLeads,
        newLeads,
        qualifiedLeads,
        convertedLeads,
        current30DaysLeads,
        prev30DaysLeads,
        totalCustomers,
        wonStages,
        lostStages,
        allDeals,
        upcomingActivities,
        recentActivities,
      ] = await Promise.all([
        prisma.lead.count({ where: leadWhere }),
        prisma.lead.count({ where: { ...leadWhere, status: 'NEW' } }),
        prisma.lead.count({ where: { ...leadWhere, status: 'QUALIFIED' } }),
        prisma.lead.count({ where: { ...leadWhere, status: 'CONVERTED' } }),
        prisma.lead.count({ where: { ...leadWhere, createdAt: { gte: thirtyDaysAgo } } }),
        prisma.lead.count({ where: { ...leadWhere, createdAt: { gte: sixtyDaysAgo, lt: thirtyDaysAgo } } }),
        prisma.customer.count({ where: { organizationId: orgId, deletedAt: null } }),
        prisma.dealStage.findMany({ where: { organizationId: orgId, isWon: true }, select: { id: true } }),
        prisma.dealStage.findMany({ where: { organizationId: orgId, isLost: true }, select: { id: true } }),
        prisma.deal.findMany({
          where: dealWhere,
          select: { id: true, value: true, stageId: true, closedAt: true },
        }),
        prisma.activity.findMany({
          where: {
            ...activityWhere,
            status: 'PENDING',
            scheduledAt: { gte: new Date() },
          },
          include: {
            lead: { select: { firstName: true, lastName: true, companyName: true } },
            customer: { select: { companyName: true } },
          },
          orderBy: { scheduledAt: 'asc' },
          take: 5,
        }),
        prisma.activity.findMany({
          where: activityWhere,
          include: {
            user: { select: { firstName: true, lastName: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 5,
        }),
      ]);

      const wonStageIds = new Set(wonStages.map((s) => s.id));
      const lostStageIds = new Set(lostStages.map((s) => s.id));

      let totalRevenue = 0;
      let wonDealsCount = 0;
      let lostDealsCount = 0;
      let activeDealsCount = 0;
      let pipelineValue = 0;
      let current30DaysWonRevenue = 0;
      let prev30DaysWonRevenue = 0;

      allDeals.forEach((d) => {
        const val = Number(d.value || 0);
        if (wonStageIds.has(d.stageId)) {
          wonDealsCount++;
          totalRevenue += val;
          if (d.closedAt) {
            const closed = new Date(d.closedAt);
            if (closed >= thirtyDaysAgo) {
              current30DaysWonRevenue += val;
            } else if (closed >= sixtyDaysAgo && closed < thirtyDaysAgo) {
              prev30DaysWonRevenue += val;
            }
          }
        } else if (lostStageIds.has(d.stageId)) {
          lostDealsCount++;
        } else {
          activeDealsCount++;
          pipelineValue += val;
        }
      });

      const conversionRate = totalLeads > 0 ? ((convertedLeads / totalLeads) * 100).toFixed(1) : '0';

      let revenueGrowthPercent: number | null = null;
      if (prev30DaysWonRevenue > 0) {
        revenueGrowthPercent = Math.round(((current30DaysWonRevenue - prev30DaysWonRevenue) / prev30DaysWonRevenue) * 1000) / 10;
      } else if (current30DaysWonRevenue > 0) {
        revenueGrowthPercent = 100;
      }

      let leadGrowthPercent: number | null = null;
      if (prev30DaysLeads > 0) {
        leadGrowthPercent = Math.round(((current30DaysLeads - prev30DaysLeads) / prev30DaysLeads) * 1000) / 10;
      } else if (current30DaysLeads > 0) {
        leadGrowthPercent = 100;
      }

      return sendSuccess({
        res,
        data: {
          summary: {
            totalLeads,
            newLeads,
            qualifiedLeads,
            convertedLeads,
            conversionRate: parseFloat(conversionRate),
            totalCustomers,
            activeDeals: activeDealsCount,
            wonDeals: wonDealsCount,
            lostDeals: lostDealsCount,
            pipelineValue: Math.round(pipelineValue * 100) / 100,
            totalRevenue: Math.round(totalRevenue * 100) / 100,
            revenueGrowthPercent,
            leadGrowthPercent,
          },
          upcomingActivities,
          recentActivities,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async getRevenueTrends(req: any, res: Response, next: NextFunction) {
    try {
      const orgId = req.organizationId;
      const repOnly = req.user.role === 'SALES_EXECUTIVE';

      // Group won deals by month for the last 6 months
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
      sixMonthsAgo.setDate(1);

      const wonStages = await prisma.dealStage.findMany({
        where: { organizationId: orgId, isWon: true },
        select: { id: true },
      });
      const wonStageIds = wonStages.map((s) => s.id);

      const wonDeals = await prisma.deal.findMany({
        where: {
          organizationId: orgId,
          deletedAt: null,
          stageId: { in: wonStageIds },
          closedAt: { gte: sixMonthsAgo },
          ...(repOnly ? { ownerUserId: req.user.userId } : {}),
        },
        select: { value: true, closedAt: true },
      });

      // Construct monthly buckets
      const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const trendsMap = new Map<string, { month: string; revenue: number; dealsCount: number }>();

      for (let i = 5; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const key = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
        trendsMap.set(key, { month: key, revenue: 0, dealsCount: 0 });
      }

      wonDeals.forEach((deal) => {
        if (!deal.closedAt) return;
        const d = new Date(deal.closedAt);
        const key = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
        if (trendsMap.has(key)) {
          const item = trendsMap.get(key)!;
          item.revenue += Number(deal.value || 0);
          item.dealsCount += 1;
        }
      });

      return sendSuccess({ res, data: Array.from(trendsMap.values()) });
    } catch (error) {
      next(error);
    }
  }

  static async getRepPerformance(req: any, res: Response, next: NextFunction) {
    try {
      const orgId = req.organizationId;
      const repOnly = req.user.role === 'SALES_EXECUTIVE';

      const reps = await prisma.user.findMany({
        where: {
          organizationId: orgId,
          isActive: true,
          ...(repOnly
            ? { id: req.user.userId }
            : { role: { in: ['SALES_EXECUTIVE', 'SALES_MANAGER'] } }),
        },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          assignedLeads: {
            where: { deletedAt: null },
            select: { id: true, status: true },
          },
          ownedDeals: {
            where: { deletedAt: null },
            include: { stage: true },
          },
        },
      });

      const performance = reps.map((rep) => {
        const totalLeads = rep.assignedLeads.length;
        const convertedLeads = rep.assignedLeads.filter((l) => l.status === 'CONVERTED').length;
        const totalDeals = rep.ownedDeals.length;
        const wonDeals = rep.ownedDeals.filter((d) => d.stage.isWon);
        const totalWonRevenue = wonDeals.reduce((sum, d) => sum + Number(d.value || 0), 0);

        return {
          id: rep.id,
          name: `${rep.firstName} ${rep.lastName}`,
          email: rep.email,
          totalLeads,
          convertedLeads,
          conversionRate: totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 100) : 0,
          totalDeals,
          wonDealsCount: wonDeals.length,
          totalWonRevenue,
        };
      });

      return sendSuccess({ res, data: performance });
    } catch (error) {
      next(error);
    }
  }

  static async getLeadSourcePerformance(req: any, res: Response, next: NextFunction) {
    try {
      const orgId = req.organizationId;
      const repOnly = req.user.role === 'SALES_EXECUTIVE';

      const leads = await prisma.lead.findMany({
        where: {
          organizationId: orgId,
          deletedAt: null,
          ...(repOnly ? { assignedUserId: req.user.userId } : {}),
        },
        select: { source: true, status: true, estimatedValue: true },
      });

      const sourceMap = new Map<string, { source: string; count: number; convertedCount: number; totalValue: number }>();

      leads.forEach((lead) => {
        const s = lead.source || 'OTHER';
        if (!sourceMap.has(s)) {
          sourceMap.set(s, { source: s, count: 0, convertedCount: 0, totalValue: 0 });
        }
        const item = sourceMap.get(s)!;
        item.count += 1;
        item.totalValue += Number(lead.estimatedValue || 0);
        if (lead.status === 'CONVERTED') {
          item.convertedCount += 1;
        }
      });

      return sendSuccess({ res, data: Array.from(sourceMap.values()) });
    } catch (error) {
      next(error);
    }
  }
}
