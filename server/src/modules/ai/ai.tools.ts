import { prisma } from '../../config/db';

export interface CrmToolContext {
  organizationId: string;
  userId: string;
  role: string;
}

export interface CrmToolBundle {
  toolsUsed: string[];
  contextText: string;
}

function isRepOnly(role: string): boolean {
  return role === 'SALES_EXECUTIVE';
}

export async function gatherCrmContextForQuery(
  query: string,
  ctx: CrmToolContext
): Promise<CrmToolBundle> {
  const q = query.toLowerCase();
  const toolsUsed: string[] = [];
  const sections: string[] = [];

  const wantLeads = /\b(lead|leads|prospect|prospects|inbound|convert|qualification)\b/.test(q);
  const wantPipeline = /\b(deal|deals|pipeline|revenue|won|lost|stage|forecast|kanban)\b/.test(q);
  const wantActivities = /\b(activity|activities|task|tasks|call|meeting|follow|overdue|schedule)\b/.test(q);
  const wantTargets = /\b(target|targets|quota|quotas|goal|achievement)\b/.test(q);

  // Default to pipeline + leads overview if query is general
  const fetchAllSummary = !wantLeads && !wantPipeline && !wantActivities && !wantTargets;

  if (wantLeads || fetchAllSummary) {
    toolsUsed.push('search_leads');
    const leads = await prisma.lead.findMany({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        ...(isRepOnly(ctx.role) ? { assignedUserId: ctx.userId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: {
        firstName: true,
        lastName: true,
        companyName: true,
        status: true,
        priority: true,
        estimatedValue: true,
        source: true,
      },
    });

    sections.push(
      leads.length === 0
        ? 'LEADS: No active leads found.'
        : `LEADS (latest ${leads.length}):\n` +
            leads
              .map(
                (l) =>
                  `- ${l.firstName} ${l.lastName} (${l.companyName || 'Individual'}) | status=${l.status}, priority=${l.priority}, estValue=$${Number(l.estimatedValue)}, source=${l.source}`
              )
              .join('\n')
    );
  }

  if (wantPipeline || fetchAllSummary) {
    toolsUsed.push('get_pipeline_summary');
    const deals = await prisma.deal.findMany({
      where: {
        organizationId: ctx.organizationId,
        deletedAt: null,
        ...(isRepOnly(ctx.role) ? { ownerUserId: ctx.userId } : {}),
      },
      include: {
        stage: { select: { name: true, isWon: true, isLost: true } },
        customer: { select: { companyName: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 15,
    });

    const totalOpenValue = deals
      .filter((d) => !d.stage?.isWon && !d.stage?.isLost)
      .reduce((sum, d) => sum + Number(d.value), 0);
    const totalWonValue = deals
      .filter((d) => d.stage?.isWon)
      .reduce((sum, d) => sum + Number(d.value), 0);

    sections.push(
      `PIPELINE SUMMARY: ${deals.length} recent deals | Open Value=$${totalOpenValue.toFixed(2)} | Won Value=$${totalWonValue.toFixed(2)}\n` +
        deals
          .slice(0, 8)
          .map(
            (d) =>
              `- ${d.title} (${d.customer?.companyName || 'Customer'}) | stage=${d.stage?.name || 'Unknown'}, value=$${Number(d.value)}, prob=${d.probability}%`
          )
          .join('\n')
    );
  }

  if (wantActivities) {
    toolsUsed.push('list_pending_activities');
    const activities = await prisma.activity.findMany({
      where: {
        organizationId: ctx.organizationId,
        status: 'PENDING',
        ...(isRepOnly(ctx.role) ? { userId: ctx.userId } : {}),
      },
      orderBy: { scheduledAt: 'asc' },
      take: 8,
      select: {
        type: true,
        subject: true,
        scheduledAt: true,
      },
    });

    sections.push(
      activities.length === 0
        ? 'PENDING ACTIVITIES: None.'
        : `PENDING ACTIVITIES (${activities.length}):\n` +
            activities
              .map((a) => `- [${a.type}] ${a.subject} (scheduled: ${a.scheduledAt.toISOString().slice(0, 10)})`)
              .join('\n')
    );
  }

  if (wantTargets) {
    toolsUsed.push('get_sales_targets');
    const targets = await prisma.salesTarget.findMany({
      where: {
        organizationId: ctx.organizationId,
        ...(isRepOnly(ctx.role) ? { userId: ctx.userId } : {}),
      },
      orderBy: { endDate: 'desc' },
      take: 6,
      select: {
        period: true,
        revenueTarget: true,
        achievedRevenue: true,
        endDate: true,
      },
    });

    sections.push(
      targets.length === 0
        ? 'SALES TARGETS: None configured.'
        : `SALES TARGETS (${targets.length}):\n` +
            targets
              .map(
                (t) =>
                  `- ${t.period} target=$${Number(t.revenueTarget)}, achieved=$${Number(t.achievedRevenue)} (ends ${t.endDate.toISOString().slice(0, 10)})`
              )
              .join('\n')
    );
  }

  return {
    toolsUsed,
    contextText: sections.join('\n\n'),
  };
}
