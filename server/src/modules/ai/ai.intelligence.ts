import { prisma } from '../../config/db';
import { CrmToolContext } from './ai.tools';

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';
export type ScorePriority = 'High' | 'Medium' | 'Low';
export type ForecastPeriod = 'THIS_MONTH' | 'NEXT_MONTH' | 'THIS_QUARTER';

export interface ScoreFactor {
  label: string;
  impact: number;
  detail: string;
}

export interface LeadScoreResult {
  leadId: string;
  name: string;
  companyName: string | null;
  status: string;
  score: number;
  priority: ScorePriority;
  confidence: ConfidenceLevel;
  missingFields: string[];
  factors: ScoreFactor[];
}

export interface DealWinProbabilityResult {
  dealId: string;
  title: string;
  customerName: string;
  stageName: string;
  value: number;
  stageBaseline: number;
  estimatedProbability: number;
  confidence: ConfidenceLevel;
  positiveFactors: ScoreFactor[];
  negativeFactors: ScoreFactor[];
  disclaimer: string;
}

export interface SalesForecastResult {
  period: ForecastPeriod;
  periodStart: string;
  periodEnd: string;
  actualWonRevenue: number;
  actualWonDeals: number;
  predictedWeightedRevenue: number;
  expectedTotalForecast: number;
  conservativeForecast: number;
  upsideForecast: number;
  unscheduledOpenPipeline: number;
  unscheduledDealsCount: number;
  confidence: ConfidenceLevel;
  assumptions: string[];
  drivers: string[];
  disclaimer: string;
}

function isRepOnly(role: string): boolean {
  return role === 'SALES_EXECUTIVE';
}

const SOURCE_BASE_SCORES: Record<string, number> = {
  REFERRAL: 20,
  TRADE_SHOW: 16,
  WEBSITE: 14,
  SOCIAL: 10,
  COLD_CALL: 8,
  OTHER: 6,
};

const INTENT_REGEX = /\b(demo|pricing|quote|proposal|budget|timeline|urgent|ready|contract|trial)\b/i;

export async function scoreOrganizationLeads(ctx: CrmToolContext): Promise<LeadScoreResult[]> {
  const now = new Date();
  const leads = await prisma.lead.findMany({
    where: {
      organizationId: ctx.organizationId,
      deletedAt: null,
      status: { notIn: ['CONVERTED', 'UNQUALIFIED'] },
      ...(isRepOnly(ctx.role) ? { assignedUserId: ctx.userId } : {}),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      companyName: true,
      phone: true,
      source: true,
      status: true,
      estimatedValue: true,
      notes: true,
      updatedAt: true,
      activities: {
        select: { status: true, scheduledAt: true, subject: true, description: true },
      },
    },
    orderBy: { updatedAt: 'desc' },
    take: 100,
  });

  return leads
    .map((lead) => {
      const factors: ScoreFactor[] = [];
      const missingFields: string[] = ['industry (not captured on Lead)'];

      // 1. Source quality (max 20)
      const sourcePts = SOURCE_BASE_SCORES[lead.source] ?? 6;
      factors.push({
        label: 'Lead Source',
        impact: sourcePts,
        detail: `Source ${lead.source} contributes +${sourcePts} pts`,
      });

      // 2. Budget / Estimated value (max 25)
      const est = Number(lead.estimatedValue || 0);
      let budgetPts = 0;
      if (est >= 50000) budgetPts = 25;
      else if (est >= 20000) budgetPts = 20;
      else if (est >= 5000) budgetPts = 14;
      else if (est > 0) budgetPts = 8;
      else missingFields.push('estimatedValue');

      if (budgetPts > 0) {
        factors.push({
          label: 'Estimated Budget',
          impact: budgetPts,
          detail: `Estimated value $${est.toLocaleString('en-US')} (+${budgetPts} pts)`,
        });
      }

      // 3. Qualification & Intent (max 25)
      let statusPts = lead.status === 'QUALIFIED' ? 22 : lead.status === 'CONTACTED' ? 14 : 8;
      const textSignals = [
        lead.notes || '',
        ...lead.activities.map((a) => `${a.subject || ''} ${a.description || ''}`),
      ].join(' ');
      const hasIntent = INTENT_REGEX.test(textSignals);
      if (hasIntent) {
        statusPts = Math.min(25, statusPts + 3);
      }
      factors.push({
        label: 'Qualification & Intent',
        impact: statusPts,
        detail: `${lead.status}${hasIntent ? ' with buying intent signals' : ''} (+${statusPts} pts)`,
      });

      // 4. Engagement & Activities (max 20)
      const completedCount = lead.activities.filter((a) => a.status === 'COMPLETED').length;
      const upcomingCount = lead.activities.filter(
        (a) => a.status === 'PENDING' && a.scheduledAt >= now
      ).length;
      const overdueCount = lead.activities.filter(
        (a) => a.status === 'PENDING' && a.scheduledAt < now
      ).length;

      let engagementPts = Math.min(14, completedCount * 7) + (upcomingCount > 0 ? 6 : 0);
      const daysSinceUpdate = (now.getTime() - lead.updatedAt.getTime()) / (1000 * 60 * 60 * 24);
      if (overdueCount > 0 || daysSinceUpdate > 14) {
        engagementPts = Math.max(0, engagementPts - 5);
      }
      if (completedCount === 0 && upcomingCount === 0) {
        missingFields.push('engagementActivities');
      }
      if (engagementPts !== 0) {
        factors.push({
          label: 'Activity Engagement',
          impact: engagementPts,
          detail: `${completedCount} completed, ${upcomingCount} upcoming, ${overdueCount} overdue (+${engagementPts} pts)`,
        });
      }

      // 5. Profile Completeness (max 10)
      let profilePts = 0;
      if (lead.companyName?.trim()) profilePts += 4;
      else missingFields.push('companyName');
      if (lead.phone?.trim()) profilePts += 3;
      else missingFields.push('phone');
      if (lead.notes?.trim()) profilePts += 3;
      else missingFields.push('notes');

      if (profilePts > 0) {
        factors.push({
          label: 'Profile Completeness',
          impact: profilePts,
          detail: `Contact & context details (+${profilePts} pts)`,
        });
      }

      const rawScore = sourcePts + budgetPts + statusPts + engagementPts + profilePts;
      const score = Math.max(0, Math.min(100, rawScore));
      const priority: ScorePriority = score >= 70 ? 'High' : score >= 40 ? 'Medium' : 'Low';
      const confidence: ConfidenceLevel =
        missingFields.length <= 2 ? 'High' : missingFields.length <= 3 ? 'Medium' : 'Low';

      return {
        leadId: lead.id,
        name: `${lead.firstName} ${lead.lastName}`.trim(),
        companyName: lead.companyName,
        status: lead.status,
        score,
        priority,
        confidence,
        missingFields,
        factors,
      };
    })
    .sort((a, b) => b.score - a.score);
}

export async function estimateOpenDealProbabilities(
  ctx: CrmToolContext
): Promise<DealWinProbabilityResult[]> {
  const now = new Date();
  const [deals, closedDeals] = await Promise.all([
    prisma.deal.findMany({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        stage: { isWon: false, isLost: false },
        ...(isRepOnly(ctx.role) ? { ownerUserId: ctx.userId } : {}),
      },
      select: {
        id: true,
        title: true,
        value: true,
        expectedCloseDate: true,
        createdAt: true,
        updatedAt: true,
        customer: { select: { companyName: true } },
        stage: { select: { id: true, name: true, defaultProbability: true } },
        activities: { select: { status: true, scheduledAt: true } },
        quotations: { select: { status: true } },
      },
      orderBy: { value: 'desc' },
      take: 100,
    }),
    prisma.deal.findMany({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        stage: { OR: [{ isWon: true }, { isLost: true }] },
      },
      select: { value: true, stage: { select: { isWon: true } } },
    }),
  ]);

  const wonDeals = closedDeals.filter((d) => d.stage.isWon);
  const avgWonValue =
    wonDeals.length > 0
      ? wonDeals.reduce((sum, d) => sum + Number(d.value || 0), 0) / wonDeals.length
      : 0;
  const orgWinRate =
    closedDeals.length >= 5 ? Math.round((wonDeals.length / closedDeals.length) * 100) : null;

  return deals.map((deal) => {
    const positiveFactors: ScoreFactor[] = [];
    const negativeFactors: ScoreFactor[] = [];

    const stageBaseline = deal.stage.defaultProbability ?? 50;
    let estimate =
      orgWinRate !== null ? Math.round(stageBaseline * 0.7 + orgWinRate * 0.3) : stageBaseline;

    const completedActivities = deal.activities.filter((a) => a.status === 'COMPLETED').length;
    if (completedActivities > 0) {
      const boost = Math.min(12, completedActivities * 4);
      estimate += boost;
      positiveFactors.push({
        label: 'Completed Engagement',
        impact: boost,
        detail: `${completedActivities} completed activities (+${boost}%)`,
      });
    }

    const activeQuote = deal.quotations.some((q) => q.status === 'SENT' || q.status === 'ACCEPTED');
    if (activeQuote) {
      estimate += 10;
      positiveFactors.push({
        label: 'Active Quotation',
        impact: 10,
        detail: 'Sent/accepted quotation on deal (+10%)',
      });
    }

    const daysSinceUpdate = (now.getTime() - deal.updatedAt.getTime()) / (1000 * 60 * 60 * 24);
    if (daysSinceUpdate <= 7) {
      estimate += 5;
      positiveFactors.push({
        label: 'Recent Momentum',
        impact: 5,
        detail: 'Updated within the last 7 days (+5%)',
      });
    }

    const ageDays = (now.getTime() - deal.createdAt.getTime()) / (1000 * 60 * 60 * 24);
    if (ageDays > 90) {
      estimate -= 15;
      negativeFactors.push({
        label: 'Stale Deal Age',
        impact: -15,
        detail: `Open for ${Math.round(ageDays)} days (>90d, -15%)`,
      });
    } else if (ageDays > 45) {
      estimate -= 8;
      negativeFactors.push({
        label: 'Aging Deal',
        impact: -8,
        detail: `Open for ${Math.round(ageDays)} days (>45d, -8%)`,
      });
    }

    const overdueActivities = deal.activities.filter(
      (a) => a.status === 'PENDING' && a.scheduledAt < now
    ).length;
    if (overdueActivities > 0) {
      estimate -= 7;
      negativeFactors.push({
        label: 'Overdue Follow-ups',
        impact: -7,
        detail: `${overdueActivities} overdue pending activities (-7%)`,
      });
    }

    if (!deal.expectedCloseDate) {
      estimate -= 3;
      negativeFactors.push({
        label: 'Missing Close Date',
        impact: -3,
        detail: 'No expectedCloseDate set (-3%)',
      });
    } else if (deal.expectedCloseDate < now) {
      estimate -= 10;
      negativeFactors.push({
        label: 'Past Expected Close',
        impact: -10,
        detail: `Expected close ${deal.expectedCloseDate.toISOString().slice(0, 10)} has passed (-10%)`,
      });
    }

    const dealValue = Number(deal.value || 0);
    if (avgWonValue > 0 && dealValue > avgWonValue * 3) {
      estimate -= 5;
      negativeFactors.push({
        label: 'Above-Average Ticket Size',
        impact: -5,
        detail: `Value exceeds 3x historical avg won deal (-5%)`,
      });
    }

    const estimatedProbability = Math.max(5, Math.min(95, Math.round(estimate)));
    const confidence: ConfidenceLevel =
      closedDeals.length >= 10 && deal.expectedCloseDate
        ? 'High'
        : closedDeals.length >= 3 || deal.activities.length > 0
        ? 'Medium'
        : 'Low';

    return {
      dealId: deal.id,
      title: deal.title,
      customerName: deal.customer?.companyName || 'Customer',
      stageName: deal.stage.name,
      value: dealValue,
      stageBaseline,
      estimatedProbability,
      confidence,
      positiveFactors,
      negativeFactors,
      disclaimer: 'Statistical estimate based on stage and engagement signals, not a guaranteed outcome.',
    };
  });
}

function getPeriodBounds(period: ForecastPeriod, now = new Date()): { start: Date; end: Date } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();

  if (period === 'NEXT_MONTH') {
    const start = new Date(Date.UTC(y, m + 1, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(y, m + 2, 0, 23, 59, 59, 999));
    return { start, end };
  }

  if (period === 'THIS_QUARTER') {
    const qStartMonth = Math.floor(m / 3) * 3;
    const start = new Date(Date.UTC(y, qStartMonth, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(y, qStartMonth + 3, 0, 23, 59, 59, 999));
    return { start, end };
  }

  // THIS_MONTH
  const start = new Date(Date.UTC(y, m, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(y, m + 1, 0, 23, 59, 59, 999));
  return { start, end };
}

export async function generateSalesForecast(
  ctx: CrmToolContext,
  period: ForecastPeriod = 'THIS_MONTH'
): Promise<SalesForecastResult> {
  const { start, end } = getPeriodBounds(period);
  const baseDealWhere = {
    organizationId: ctx.organizationId,
    deletedAt: null,
    ...(isRepOnly(ctx.role) ? { ownerUserId: ctx.userId } : {}),
  };

  const [wonInPeriod, openProbabilities, closedSampleCount] = await Promise.all([
    prisma.deal.findMany({
      where: {
        ...baseDealWhere,
        stage: { isWon: true },
        closedAt: { gte: start, lte: end },
      },
      select: { value: true },
    }),
    estimateOpenDealProbabilities(ctx),
    prisma.deal.count({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        stage: { OR: [{ isWon: true }, { isLost: true }] },
      },
    }),
  ]);

  // Fetch expectedCloseDate for open deals to prevent double-counting across periods
  const openDealsMeta = await prisma.deal.findMany({
    where: {
      ...baseDealWhere,
      stage: { isWon: false, isLost: false },
    },
    select: { id: true, expectedCloseDate: true },
  });
  const closeDateMap = new Map(openDealsMeta.map((d) => [d.id, d.expectedCloseDate]));

  const actualWonRevenue = wonInPeriod.reduce((sum, d) => sum + Number(d.value || 0), 0);
  const actualWonDeals = wonInPeriod.length;

  let predictedWeightedRevenue = 0;
  let conservativeOpen = 0;
  let upsideOpen = 0;
  let unscheduledOpenPipeline = 0;
  let unscheduledDealsCount = 0;
  let periodOpenCount = 0;

  for (const deal of openProbabilities) {
    const closeDate = closeDateMap.get(deal.dealId);
    if (!closeDate) {
      unscheduledOpenPipeline += deal.value;
      unscheduledDealsCount += 1;
      continue;
    }

    if (closeDate >= start && closeDate <= end) {
      periodOpenCount += 1;
      const weighted = deal.value * (deal.estimatedProbability / 100);
      predictedWeightedRevenue += weighted;
      upsideOpen += deal.value;
      if (deal.estimatedProbability >= 60) {
        conservativeOpen += weighted;
      }
    }
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const scheduledRatio =
    openProbabilities.length > 0
      ? (openProbabilities.length - unscheduledDealsCount) / openProbabilities.length
      : 1;

  const confidence: ConfidenceLevel =
    closedSampleCount >= 10 && scheduledRatio >= 0.7
      ? 'High'
      : closedSampleCount >= 3 || periodOpenCount > 0
      ? 'Medium'
      : 'Low';

  const assumptions = [
    `Based on ${closedSampleCount} historical closed deals in this workspace.`,
    `Includes only open deals with expectedCloseDate inside ${start.toISOString().slice(0, 10)} to ${end.toISOString().slice(0, 10)}.`,
    `${unscheduledDealsCount} open deal(s) ($${Math.round(unscheduledOpenPipeline).toLocaleString('en-US')}) have no close date and are excluded from period predictions to prevent double-counting.`,
  ];

  const drivers: string[] = [];
  if (actualWonDeals > 0) {
    drivers.push(`${actualWonDeals} deal(s) already won ($${Math.round(actualWonRevenue).toLocaleString('en-US')})`);
  }
  const highProbDeals = openProbabilities.filter((d) => d.estimatedProbability >= 60);
  if (highProbDeals.length > 0) {
    drivers.push(`${highProbDeals.length} open deal(s) with >=60% estimated win probability`);
  }
  if (unscheduledDealsCount > 0) {
    drivers.push(`${unscheduledDealsCount} unscheduled deal(s) need expectedCloseDate for accurate period forecasting`);
  }

  return {
    period,
    periodStart: start.toISOString().slice(0, 10),
    periodEnd: end.toISOString().slice(0, 10),
    actualWonRevenue: round2(actualWonRevenue),
    actualWonDeals,
    predictedWeightedRevenue: round2(predictedWeightedRevenue),
    expectedTotalForecast: round2(actualWonRevenue + predictedWeightedRevenue),
    conservativeForecast: round2(actualWonRevenue + conservativeOpen),
    upsideForecast: round2(actualWonRevenue + upsideOpen),
    unscheduledOpenPipeline: round2(unscheduledOpenPipeline),
    unscheduledDealsCount,
    confidence,
    assumptions,
    drivers,
    disclaimer: 'Forecast is a statistical estimate separating closed-won actuals from probability-weighted open pipeline.',
  };
}
