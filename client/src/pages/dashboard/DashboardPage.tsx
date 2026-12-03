import React from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  DollarSign,
  Target,
  Briefcase,
  Calendar,
  Sparkles,
  Kanban,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
} from 'recharts';
import { useDashboardData } from '../../hooks/useAnalytics';
import { getErrorMessage } from '../../lib/errors';
import { StatCard } from '../../components/ui/StatCard';
import { Badge } from '../../components/ui/Badge';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageHeader } from '../../components/ui/PageHeader';
import { OnboardingChecklist } from '../../components/dashboard/OnboardingChecklist';
import { SalesForecastCard } from '../../components/dashboard/SalesForecastCard';
import { SmartFollowUpsCard } from '../../components/dashboard/SmartFollowUpsCard';
import { useAuth } from '../../context/AuthContext';

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { data, isLoading, isError, error, refetch } = useDashboardData();

  if (isLoading) {
    return (
      <div className="space-y-8 max-w-7xl mx-auto">
        <div className="flex justify-between items-center">
          <div className="space-y-2">
            <div className="h-6 w-48 bg-slate-200 rounded animate-pulse" />
            <div className="h-4 w-72 bg-slate-100 rounded animate-pulse" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-6 h-80 animate-pulse" />
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 h-80 animate-pulse" />
        </div>
      </div>
    );
  }

  if (isError || !data?.dashboard) {
    return (
      <div className="max-w-7xl mx-auto">
        <ErrorState
          title="Failed to load dashboard telemetry"
          message={getErrorMessage(error, 'Unable to fetch analytics metrics from the server.')}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  const { dashboard, revenueTrends, repPerformance, leadSources } = data;
  const { summary, upcomingActivities } = dashboard;

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      {/* Top Banner */}
      <PageHeader
        title="Sales Overview & Performance"
        subtitle={`Real-time pipeline metrics and revenue telemetry for ${user?.organizationName || 'your workspace'}`}
        badge={
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
            Database Sync Active
          </span>
        }
        actions={
          <>
            <Link
              to="/pipeline"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Kanban className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              View Pipeline
            </Link>
            <Link
              to="/salesmind"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-xs font-semibold text-white hover:bg-indigo-700 transition-colors shadow-xs"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Open AI Copilot
            </Link>
          </>
        }
      />

      {/* Workspace Onboarding Checklist */}
      <OnboardingChecklist />

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Total Won Revenue"
          value={`$${Number(summary.totalRevenue || 0).toLocaleString()}`}
          subtitle={`${summary.wonDeals} deals successfully closed`}
          icon={DollarSign}
          iconColor="text-emerald-600"
          iconBg="bg-emerald-50"
          trend={
            summary.revenueGrowthPercent !== null && summary.revenueGrowthPercent !== undefined
              ? {
                  value: `${summary.revenueGrowthPercent > 0 ? '+' : ''}${summary.revenueGrowthPercent}% MoM`,
                  isPositive: summary.revenueGrowthPercent >= 0,
                }
              : undefined
          }
        />
        <StatCard
          title="Active Pipeline Value"
          value={`$${Number(summary.pipelineValue || 0).toLocaleString()}`}
          subtitle={`${summary.activeDeals} deals currently in negotiation`}
          icon={Briefcase}
          iconColor="text-indigo-600"
          iconBg="bg-indigo-50"
        />
        <StatCard
          title="Total Leads"
          value={summary.totalLeads}
          subtitle={`${summary.qualifiedLeads} qualified (${summary.conversionRate}% converted)`}
          icon={Users}
          iconColor="text-sky-600"
          iconBg="bg-sky-50"
          trend={
            summary.leadGrowthPercent !== null && summary.leadGrowthPercent !== undefined
              ? {
                  value: `${summary.leadGrowthPercent > 0 ? '+' : ''}${summary.leadGrowthPercent}% MoM`,
                  isPositive: summary.leadGrowthPercent >= 0,
                }
              : undefined
          }
        />
        <StatCard
          title="Lead Conversion Rate"
          value={`${summary.conversionRate}%`}
          subtitle={`${summary.convertedLeads} converted to active accounts`}
          icon={Target}
          iconColor="text-purple-600"
          iconBg="bg-purple-50"
        />
      </div>

      {/* AI Sales Forecast */}
      <SalesForecastCard />

      {/* AI Sales Assistant: Smart Follow-ups & Recommended Next Actions */}
      <SmartFollowUpsCard />

      {/* Revenue Trajectory & Lead Funnel Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs min-w-0">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-sm font-bold text-slate-900 tracking-tight">Revenue Trajectory</h3>
              <p className="text-xs text-slate-500 mt-0.5">Historical closed-won deal value</p>
            </div>
            <Badge variant="primary" size="sm">
              Won Revenue
            </Badge>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={revenueTrends}>
                <defs>
                  <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} tickLine={false} />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(val) => `$${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
                />
                <Tooltip
                  formatter={(val: any) => [`$${Number(val).toLocaleString()}`, 'Won Revenue']}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#revenueGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs flex flex-col justify-between min-w-0">
          <div>
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              Lead Funnel Distribution
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">Acquisition channels</p>
          </div>
          <div className="h-56 w-full my-auto">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={leadSources} layout="vertical" margin={{ left: 10, right: 10 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                <XAxis type="number" stroke="#94a3b8" fontSize={10} tickLine={false} />
                <YAxis
                  type="category"
                  dataKey="source"
                  stroke="#94a3b8"
                  fontSize={10}
                  tickLine={false}
                  width={75}
                />
                <Tooltip
                  formatter={(val: any) => [val, 'Leads']}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" fill="#6366f1" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="pt-3 border-t border-slate-100 flex justify-between text-xs text-slate-500">
            <span>
              Sources: <strong>{leadSources.length}</strong>
            </span>
            <span>
              Total Leads: <strong>{summary.totalLeads}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Activity Timeline & Leaderboard Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">Upcoming Client Follow-ups</h3>
            <Badge variant="warning" size="sm">
              {upcomingActivities?.length || 0} Scheduled
            </Badge>
          </div>
          <div className="divide-y divide-slate-100">
            {!upcomingActivities || upcomingActivities.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No upcoming tasks scheduled</p>
            ) : (
              upcomingActivities.map((act: any) => (
                <div key={act.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      aria-hidden="true"
                      className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs shrink-0"
                    >
                      {act.type[0]}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{act.subject}</p>
                      <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3 h-3" aria-hidden="true" />
                        {new Date(act.scheduledAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <Badge variant="neutral" size="sm">
                    {act.type}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">Top Performing Representatives</h3>
            <span className="text-xs text-slate-500">Quota Attainment</span>
          </div>
          <div className="divide-y divide-slate-100">
            {!repPerformance || repPerformance.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No representative telemetry</p>
            ) : (
              repPerformance.map((rep: any, idx: number) => (
                <div key={rep.id || idx} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 text-center text-xs font-bold text-slate-400 shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{rep.name}</p>
                      <p className="text-[10px] text-slate-400">{rep.wonDealsCount} deals closed</p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-600 shrink-0">
                    ${Number(rep.totalWonRevenue || 0).toLocaleString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
