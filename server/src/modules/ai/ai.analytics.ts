import { prisma } from '../../config/db';
import { CrmToolContext } from './ai.tools';
import {
  estimateOpenDealProbabilities,
  generateSalesForecast,
  scoreOrganizationLeads,
} from './ai.intelligence';

export interface BiMetricChip {
  label: string;
  value: string;
}

export interface BiContextBundle {
  toolsUsed: string[];
  contextText: string;
  metrics: BiMetricChip[];
  isBiQuery: boolean;
}

function isRepOnly(role: string): boolean {
  return role === 'SALES_EXECUTIVE';
}

function formatMoney(val: number): string {
  return `$${Math.round(val).toLocaleString('en-US')}`;
}

export async function getPipelineMetrics(ctx: CrmToolContext) {
  const [stages, deals] = await Promise.all([
    prisma.dealStage.findMany({
      where: { organizationId: ctx.organizationId },
      select: { id: true, name: true, isWon: true, isLost: true, displayOrder: true },
      orderBy: { displayOrder: 'asc' },
    }),
    prisma.deal.findMany({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        ...(isRepOnly(ctx.role) ? { ownerUserId: ctx.userId } : {}),
      },
      select: { stageId: true, value: true, probability: true },
    }),
  ]);

  const stageMap = new Map(stages.map((s) => [s.id, s]));
  let openCount = 0;
  let openValue = 0;
  let weightedForecast = 0;
  let wonCount = 0;
  let wonValue = 0;
  let lostCount = 0;
  const byStage = new Map<string, { name: string; count: number; value: number }>();

  for (const d of deals) {
    const stage = stageMap.get(d.stageId);
    const val = Number(d.value || 0);
    if (stage?.isWon) {
      wonCount += 1;
      wonValue += val;
    } else if (stage?.isLost) {
      lostCount += 1;
    } else {
      openCount += 1;
      openValue += val;
      weightedForecast += val * (Number(d.probability ?? 50) / 100);
      const stageName = stage?.name || 'Unknown';
      const entry = byStage.get(stageName) || { name: stageName, count: 0, value: 0 };
      entry.count += 1;
      entry.value += val;
      byStage.set(stageName, entry);
    }
  }

  return {
    openCount,
    openValue: Math.round(openValue * 100) / 100,
    weightedForecast: Math.round(weightedForecast * 100) / 100,
    wonCount,
    wonValue: Math.round(wonValue * 100) / 100,
    lostCount,
    stages: Array.from(byStage.values()),
  };
}

export async function getMonthlySalesComparison(ctx: CrmToolContext, now = new Date()) {
  const startOfThisMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const startOfLastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));

  const wonStages = await prisma.dealStage.findMany({
    where: { organizationId: ctx.organizationId, isWon: true },
    select: { id: true },
  });
  const wonStageIds = wonStages.map((s) => s.id);

  if (wonStageIds.length === 0) {
    return {
      thisMonthDeals: 0,
      thisMonthRevenue: 0,
      lastMonthDeals: 0,
      lastMonthRevenue: 0,
      revenueDeltaPercent: null as number | null,
    };
  }

  const wonDeals = await prisma.deal.findMany({
    where: {
      organizationId: ctx.organizationId,
      deletedAt: null,
      stageId: { in: wonStageIds },
      closedAt: { gte: startOfLastMonth, lte: now },
      ...(isRepOnly(ctx.role) ? { ownerUserId: ctx.userId } : {}),
    },
    select: { value: true, closedAt: true },
  });

  let thisMonthDeals = 0;
  let thisMonthRevenue = 0;
  let lastMonthDeals = 0;
  let lastMonthRevenue = 0;

  for (const d of wonDeals) {
    if (!d.closedAt) continue;
    const val = Number(d.value || 0);
    if (d.closedAt >= startOfThisMonth) {
      thisMonthDeals += 1;
      thisMonthRevenue += val;
    } else {
      lastMonthDeals += 1;
      lastMonthRevenue += val;
    }
  }

  let revenueDeltaPercent: number | null = null;
  if (lastMonthRevenue > 0) {
    revenueDeltaPercent = Math.round(((thisMonthRevenue - lastMonthRevenue) / lastMonthRevenue) * 1000) / 10;
  } else if (thisMonthRevenue > 0) {
    revenueDeltaPercent = 100;
  }

  return {
    thisMonthDeals,
    thisMonthRevenue: Math.round(thisMonthRevenue * 100) / 100,
    lastMonthDeals,
    lastMonthRevenue: Math.round(lastMonthRevenue * 100) / 100,
    revenueDeltaPercent,
  };
}

export async function getRepLeaderboard(ctx: CrmToolContext) {
  const repOnly = isRepOnly(ctx.role);
  const reps = await prisma.user.findMany({
    where: {
      organizationId: ctx.organizationId,
      isActive: true,
      ...(repOnly
        ? { id: ctx.userId }
        : { role: { in: ['SALES_EXECUTIVE', 'SALES_MANAGER', 'COMPANY_ADMIN'] } }),
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      role: true,
      assignedLeads: {
        where: { deletedAt: null },
        select: { status: true },
      },
      ownedDeals: {
        where: { deletedAt: null },
        select: { value: true, stage: { select: { isWon: true } } },
      },
    },
  });

  return reps
    .map((r) => {
      const totalLeads = r.assignedLeads.length;
      const convertedLeads = r.assignedLeads.filter((l) => l.status === 'CONVERTED').length;
      const wonDeals = r.ownedDeals.filter((d) => d.stage?.isWon);
      const wonRevenue = wonDeals.reduce((sum, d) => sum + Number(d.value || 0), 0);
      const conversionRate = totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 1000) / 10 : 0;
      return {
        id: r.id,
        name: `${r.firstName} ${r.lastName}`.trim(),
        totalLeads,
        convertedLeads,
        conversionRate,
        wonDealsCount: wonDeals.length,
        wonRevenue: Math.round(wonRevenue * 100) / 100,
      };
    })
    .filter((r) => r.totalLeads > 0 || r.wonDealsCount > 0 || repOnly)
    .sort((a, b) => b.conversionRate - a.conversionRate || b.wonRevenue - a.wonRevenue);
}

export async function getLostDealReasons(ctx: CrmToolContext) {
  const lostStages = await prisma.dealStage.findMany({
    where: { organizationId: ctx.organizationId, isLost: true },
    select: { id: true },
  });
  const lostStageIds = lostStages.map((s) => s.id);
  if (lostStageIds.length === 0) return [];

  const lostDeals = await prisma.deal.findMany({
    where: {
      organizationId: ctx.organizationId,
      deletedAt: null,
      stageId: { in: lostStageIds },
      ...(isRepOnly(ctx.role) ? { ownerUserId: ctx.userId } : {}),
    },
    select: { winLossReason: true, value: true },
  });

  const reasonMap = new Map<string, { reason: string; count: number; lostValue: number }>();
  for (const d of lostDeals) {
    const reason = (d.winLossReason || '').trim() || 'Unspecified';
    const entry = reasonMap.get(reason) || { reason, count: 0, lostValue: 0 };
    entry.count += 1;
    entry.lostValue += Number(d.value || 0);
    reasonMap.set(reason, entry);
  }

  return Array.from(reasonMap.values()).sort((a, b) => b.count - a.count || b.lostValue - a.lostValue);
}

export async function getPriorityLeadsAndOverdue(ctx: CrmToolContext) {
  const now = new Date();
  const [priorityLeads, overdueActivities] = await Promise.all([
    prisma.lead.findMany({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        status: { in: ['NEW', 'CONTACTED', 'QUALIFIED'] },
        priority: { in: ['URGENT', 'HIGH'] },
        ...(isRepOnly(ctx.role) ? { assignedUserId: ctx.userId } : {}),
      },
      orderBy: [{ priority: 'desc' }, { estimatedValue: 'desc' }],
      take: 8,
      select: {
        firstName: true,
        lastName: true,
        companyName: true,
        priority: true,
        status: true,
        estimatedValue: true,
      },
    }),
    prisma.activity.findMany({
      where: {
        organizationId: ctx.organizationId,
        status: 'PENDING',
        scheduledAt: { lt: now },
        ...(isRepOnly(ctx.role) ? { userId: ctx.userId } : {}),
      },
      orderBy: { scheduledAt: 'asc' },
      take: 5,
      select: { type: true, subject: true, scheduledAt: true },
    }),
  ]);

  return { priorityLeads, overdueActivities };
}

export async function gatherBiContextForQuery(
  query: string,
  ctx: CrmToolContext
): Promise<BiContextBundle> {
  const q = query.toLowerCase();
  const toolsUsed: string[] = [];
  const sections: string[] = [];
  const metrics: BiMetricChip[] = [];

  const wantPipeline = /\b(pipeline|forecast|open deals|total value|stage|deals)\b/.test(q);
  const wantMonthly = /\b(month|this month|last month|won|revenue|sales|compare|growth|mom)\b/.test(q);
  const wantLeaderboard = /\b(rep|representative|conversion|highest|top|leaderboard|performer|team)\b/.test(q);
  const wantLost = /\b(lost|loss|reason|reasons|why|churn)\b/.test(q);
  const wantPriority = /\b(attention|urgent|priority|prioritize|overdue|immediate|follow|score|scoring)\b/.test(q);
  const wantWinProb = /\b(win probability|probability|likely to close|win rate|forecast)\b/.test(q);
  const wantForecast = /\b(forecast|predict|predicted|projected|projection|quarter|next month)\b/.test(q);

  const isBiQuery =
    wantPipeline || wantMonthly || wantLeaderboard || wantLost || wantPriority || wantWinProb || wantForecast;
  if (!isBiQuery) {
    return { toolsUsed: [], contextText: '', metrics: [], isBiQuery: false };
  }

  if (wantPipeline) {
    toolsUsed.push('bi_pipeline_metrics');
    const p = await getPipelineMetrics(ctx);
    metrics.push({ label: 'Open Pipeline', value: formatMoney(p.openValue) });
    metrics.push({ label: 'Weighted Forecast', value: formatMoney(p.weightedForecast) });
    sections.push(
      `PIPELINE METRICS (exact org-scoped totals): Open Deals=${p.openCount}, Total Open Pipeline=${formatMoney(p.openValue)}, Weighted Forecast=${formatMoney(p.weightedForecast)}, Won Deals=${p.wonCount} (${formatMoney(p.wonValue)}), Lost Deals=${p.lostCount}\n` +
        (p.stages.length > 0
          ? 'Open By Stage: ' + p.stages.map((s) => `${s.name}: ${s.count} (${formatMoney(s.value)})`).join(' | ')
          : 'Open By Stage: None')
    );
  }

  if (wantMonthly) {
    toolsUsed.push('bi_monthly_comparison');
    const m = await getMonthlySalesComparison(ctx);
    metrics.push({ label: 'Won This Month', value: `${m.thisMonthDeals} (${formatMoney(m.thisMonthRevenue)})` });
    metrics.push({ label: 'Won Last Month', value: `${m.lastMonthDeals} (${formatMoney(m.lastMonthRevenue)})` });
    const deltaStr = m.revenueDeltaPercent === null ? 'N/A' : `${m.revenueDeltaPercent > 0 ? '+' : ''}${m.revenueDeltaPercent}%`;
    sections.push(
      `MONTHLY SALES COMPARISON (UTC calendar months): This Month=${m.thisMonthDeals} won deals (${formatMoney(m.thisMonthRevenue)}) | Last Month=${m.lastMonthDeals} won deals (${formatMoney(m.lastMonthRevenue)}) | Revenue Change=${deltaStr}`
    );
  }

  if (wantLeaderboard) {
    toolsUsed.push('bi_rep_leaderboard');
    const reps = await getRepLeaderboard(ctx);
    if (reps.length > 0) {
      metrics.push({ label: 'Top Conversion', value: `${reps[0].name} (${reps[0].conversionRate}%)` });
    }
    sections.push(
      reps.length === 0
        ? 'REP CONVERSION LEADERBOARD: No active rep lead/deal records found.'
        : `REP CONVERSION LEADERBOARD (${isRepOnly(ctx.role) ? 'Self-scoped' : 'Org-scoped'}):\n` +
            reps
              .slice(0, 8)
              .map(
                (r, i) =>
                  `${i + 1}. ${r.name}: conversion=${r.conversionRate}% (${r.convertedLeads}/${r.totalLeads} leads), wonDeals=${r.wonDealsCount}, wonRevenue=${formatMoney(r.wonRevenue)}`
              )
              .join('\n')
    );
  }

  if (wantLost) {
    toolsUsed.push('bi_lost_deal_reasons');
    const reasons = await getLostDealReasons(ctx);
    if (reasons.length > 0) {
      metrics.push({ label: 'Top Loss Reason', value: `${reasons[0].reason} (${reasons[0].count})` });
    }
    sections.push(
      reasons.length === 0
        ? 'LOST DEAL REASONS: No lost deals recorded.'
        : 'LOST DEAL REASONS (grouped):\n' +
            reasons
              .slice(0, 8)
              .map((r) => `- ${r.reason}: ${r.count} deals (${formatMoney(r.lostValue)})`)
              .join('\n')
    );
  }

  if (wantPriority) {
    toolsUsed.push('bi_priority_leads');
    const { priorityLeads, overdueActivities } = await getPriorityLeadsAndOverdue(ctx);
    metrics.push({ label: 'Priority Leads', value: String(priorityLeads.length) });
    metrics.push({ label: 'Overdue Tasks', value: String(overdueActivities.length) });
    sections.push(
      `LEADS REQUIRING ATTENTION (${priorityLeads.length} high/urgent):\n` +
        (priorityLeads.length === 0
          ? 'None.'
          : priorityLeads
              .map(
                (l) =>
                  `- ${l.firstName} ${l.lastName} (${l.companyName || 'Individual'}) | priority=${l.priority}, status=${l.status}, est=${formatMoney(Number(l.estimatedValue || 0))}`
              )
              .join('\n')) +
        `\nOVERDUE PENDING ACTIVITIES (${overdueActivities.length}):\n` +
        (overdueActivities.length === 0
          ? 'None.'
          : overdueActivities
              .map((a) => `- [${a.type}] ${a.subject} (due ${a.scheduledAt.toISOString().slice(0, 10)})`)
              .join('\n'))
    );
  }

  if (/\b(score|scoring|lead score)\b/.test(q)) {
    toolsUsed.push('ai_lead_scoring');
    const scored = await scoreOrganizationLeads(ctx);
    if (scored.length > 0) {
      metrics.push({ label: 'Top Lead Score', value: `${scored[0].name} (${scored[0].score}/100)` });
    }
    sections.push(
      scored.length === 0
        ? 'AI LEAD SCORES: No open leads to score.'
        : 'AI LEAD SCORES (0-100, deterministic):\n' +
            scored
              .slice(0, 6)
              .map(
                (l) =>
                  `- ${l.name} (${l.companyName || 'Individual'}): score=${l.score}/100 (${l.priority}), confidence=${l.confidence}, missing=[${l.missingFields.join(', ')}]`
              )
              .join('\n')
    );
  }

  if (wantWinProb) {
    toolsUsed.push('ai_deal_win_probability');
    const probs = await estimateOpenDealProbabilities(ctx);
    if (probs.length > 0) {
      metrics.push({ label: 'Highest Win Est.', value: `${probs[0].title} (${probs[0].estimatedProbability}%)` });
    }
    sections.push(
      probs.length === 0
        ? 'DEAL WIN PROBABILITIES: No open deals.'
        : 'DEAL WIN PROBABILITIES (estimates, not guarantees):\n' +
            probs
              .slice(0, 6)
              .map(
                (d) =>
                  `- ${d.title}: est=${d.estimatedProbability}% (stageBaseline=${d.stageBaseline}%), value=${formatMoney(d.value)}, confidence=${d.confidence}`
              )
              .join('\n')
    );
  }

  if (wantForecast) {
    toolsUsed.push('ai_sales_forecast');
    const period = /\bnext month\b/.test(q)
      ? 'NEXT_MONTH'
      : /\bquarter\b/.test(q)
      ? 'THIS_QUARTER'
      : 'THIS_MONTH';
    const f = await generateSalesForecast(ctx, period);
    metrics.push({ label: 'Expected Forecast', value: formatMoney(f.expectedTotalForecast) });
    metrics.push({ label: 'Actual Won', value: formatMoney(f.actualWonRevenue) });
    sections.push(
      `AI SALES FORECAST (${f.period}: ${f.periodStart} to ${f.periodEnd}, confidence=${f.confidence}): ActualWon=${formatMoney(f.actualWonRevenue)} (${f.actualWonDeals} deals), PredictedWeighted=${formatMoney(f.predictedWeightedRevenue)}, ExpectedTotal=${formatMoney(f.expectedTotalForecast)}, Conservative=${formatMoney(f.conservativeForecast)}, Upside=${formatMoney(f.upsideForecast)}, UnscheduledOpen=${formatMoney(f.unscheduledOpenPipeline)} (${f.unscheduledDealsCount} deals)`
    );
  }

  return {
    toolsUsed,
    contextText: sections.join('\n\n'),
    metrics,
    isBiQuery: true,
  };
}
