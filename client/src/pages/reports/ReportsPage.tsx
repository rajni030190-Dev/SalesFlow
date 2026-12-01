import React from 'react';
import { Download } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart as RechartsPie,
  Pie,
  Cell,
} from 'recharts';
import { useDashboardData } from '../../hooks/useAnalytics';
import { getErrorMessage } from '../../lib/errors';
import { Button } from '../../components/ui/Button';
import { DataTable, Column } from '../../components/ui/DataTable';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/ErrorState';

const COLORS = ['#4f46e5', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];

export const ReportsPage: React.FC = () => {
  const { data, isLoading, isError, error, refetch } = useDashboardData();

  const revenueTrends = data?.revenueTrends || [];
  const repPerformance = data?.repPerformance || [];
  const leadSources = data?.leadSources || [];
  const dashboard = data?.dashboard;

  const handleExportReport = () => {
    const headers = [
      'Sales Representative,Email,Total Leads,Converted Leads,Conversion %,Won Deals,Total Won Revenue',
    ];
    const rows = repPerformance.map(
      (r: any) =>
        `"${r.name}","${r.email}",${r.totalLeads},${r.convertedLeads},"${r.conversionRate}%",${r.wonDealsCount},${r.totalWonRevenue}`
    );
    const csvContent = [headers, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salesflow-performance-report-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    setTimeout(() => window.URL.revokeObjectURL(url), 100);
  };

  const columns: Column<any>[] = [
    {
      header: 'Sales Representative',
      cell: (rep) => <span className="font-bold text-slate-900">{rep.name}</span>,
    },
    {
      header: 'Total Leads',
      cell: (rep) => <span className="text-slate-600">{rep.totalLeads}</span>,
    },
    {
      header: 'Converted',
      cell: (rep) => <span className="text-slate-600">{rep.convertedLeads}</span>,
    },
    {
      header: 'Conversion Rate',
      cell: (rep) => (
        <span className="font-semibold text-indigo-600">{rep.conversionRate}%</span>
      ),
    },
    {
      header: 'Won Deals',
      cell: (rep) => <span className="text-slate-600">{rep.wonDealsCount}</span>,
    },
    {
      header: 'Total Revenue Closed',
      headerClassName: 'text-right',
      className: 'text-right',
      cell: (rep) => (
        <span className="font-bold text-slate-900">
          ${Number(rep.totalWonRevenue || 0).toLocaleString()}
        </span>
      ),
    },
  ];

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
          <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-7xl mx-auto">
        <ErrorState
          title="Unable to load reports"
          message={getErrorMessage(error, 'Failed to retrieve analytics and report data.')}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Business Reports & Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Aggregate revenue, team conversion efficiencies, and historical win/loss ratios
          </p>
        </div>
        <Button
          size="sm"
          onClick={handleExportReport}
          disabled={repPerformance.length === 0}
          leftIcon={<Download className="w-3.5 h-3.5" />}
        >
          Export CSV Report
        </Button>
      </div>

      {dashboard && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Won Revenue
            </p>
            <p className="text-xl font-extrabold text-slate-900 mt-1">
              ${Number(dashboard.summary?.totalRevenue || 0).toLocaleString()}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Win / Loss Ratio
            </p>
            <p className="text-xl font-extrabold text-emerald-600 mt-1">
              {dashboard.summary?.wonDeals || 0} Won{' '}
              <span className="text-xs text-slate-400 font-normal">
                / {dashboard.summary?.lostDeals || 0} Lost
              </span>
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Total Lead Funnel
            </p>
            <p className="text-xl font-extrabold text-slate-900 mt-1">
              {dashboard.summary?.totalLeads || 0} Leads
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Lead Conversion
            </p>
            <p className="text-xl font-extrabold text-indigo-600 mt-1">
              {dashboard.summary?.conversionRate || 0}%
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-xl bg-white border border-slate-200/80 shadow-xs min-w-0">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-1">
            Revenue Performance by Month
          </h3>
          <p className="text-xs text-slate-500 mb-4">Actual closed revenue in USD</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis dataKey="month" stroke="#94a3b8" fontSize={11} />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={11}
                  tickFormatter={(v) => `$${v >= 1000 ? `${v / 1000}k` : v}`}
                />
                <Tooltip
                  formatter={(val: any) => [`$${Number(val).toLocaleString()}`, 'Revenue']}
                  contentStyle={{
                    backgroundColor: '#1e293b',
                    borderRadius: '8px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="revenue" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 rounded-xl bg-white border border-slate-200/80 shadow-xs min-w-0">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-1">
            Lead Channel Distribution
          </h3>
          <p className="text-xs text-slate-500 mb-4">Volume by acquisition source</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <RechartsPie>
                <Pie
                  data={leadSources}
                  dataKey="count"
                  nameKey="source"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={(entry) => `${entry.source}: ${entry.count}`}
                  fontSize={11}
                >
                  {leadSources.map((_: any, index: number) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1e293b',
                    borderRadius: '8px',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
              </RechartsPie>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
          Individual Quota & Conversion Attainment
        </h3>
        <DataTable
          columns={columns}
          data={repPerformance}
          keyExtractor={(rep) => rep.id}
          ariaLabel="Representative performance table"
          emptyTitle="No representative performance records"
          emptyDescription="Representative conversion and revenue metrics will appear once sales reps have assigned leads or deals."
        />
      </div>
    </div>
  );
};
