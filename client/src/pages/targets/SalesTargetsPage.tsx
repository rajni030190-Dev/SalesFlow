import React, { useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Target,
  Plus,
  RefreshCw,
  TrendingUp,
  DollarSign,
  Award,
  Pencil,
} from 'lucide-react';
import {
  useSalesTargets,
  useSalesTargetMutations,
  SalesTarget,
  calculateTargetAchievement,
} from '../../hooks/useSalesTargets';
import { useUsers, useTeams } from '../../hooks/useUsers';
import {
  salesTargetFormSchema,
  SalesTargetFormData,
  salesTargetUpdateSchema,
  SalesTargetUpdateFormData,
} from '../../schemas/salesTarget.schema';
import { applyServerValidationErrors, getErrorMessage } from '../../lib/errors';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { DatePicker } from '../../components/ui/DatePicker';
import { StatCard } from '../../components/ui/StatCard';
import { DataTable, Column } from '../../components/ui/DataTable';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';

export const SalesTargetsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const canManage = hasRole(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']);

  const [periodFilter, setPeriodFilter] = useState('');
  const [search, setSearch] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<SalesTarget | null>(null);
  const [recalculatingId, setRecalculatingId] = useState<string | null>(null);

  const { data: targets = [], isLoading, isError, error, refetch } = useSalesTargets({
    period: periodFilter || undefined,
  });
  const { createTarget, updateTarget, recalculateTarget } = useSalesTargetMutations();

  const { data: employees = [] } = useUsers({}, canManage);
  const { data: teams = [] } = useTeams(canManage);

  const filteredTargets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return targets;
    return targets.filter((t) => {
      const userName = t.user ? `${t.user.firstName} ${t.user.lastName} ${t.user.email}` : '';
      const teamName = t.team ? t.team.name : '';
      return `${userName} ${teamName} ${t.period}`.toLowerCase().includes(q);
    });
  }, [targets, search]);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SalesTargetFormData>({
    resolver: zodResolver(salesTargetFormSchema),
    defaultValues: {
      assigneeType: 'USER',
      userId: '',
      teamId: '',
      period: 'QUARTERLY',
      revenueTarget: 50000,
      dealCountTarget: 5,
      startDate: new Date().toISOString().split('T')[0],
      endDate: new Date(Date.now() + 90 * 86400000).toISOString().split('T')[0],
    },
  });

  const assigneeType = watch('assigneeType');

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    setError: setEditError,
    formState: { errors: editErrors, isSubmitting: isUpdating },
  } = useForm<SalesTargetUpdateFormData>({
    resolver: zodResolver(salesTargetUpdateSchema),
  });

  const onCreateSubmit = async (data: SalesTargetFormData) => {
    try {
      await createTarget.mutateAsync({
        userId: data.assigneeType === 'USER' ? data.userId : null,
        teamId: data.assigneeType === 'TEAM' ? data.teamId : null,
        period: data.period,
        revenueTarget: data.revenueTarget,
        dealCountTarget: data.dealCountTarget,
        startDate: new Date(data.startDate).toISOString(),
        endDate: new Date(data.endDate).toISOString(),
      });
      setIsCreateOpen(false);
      reset();
    } catch (err) {
      applyServerValidationErrors(err, setError);
    }
  };

  const openEditModal = (target: SalesTarget) => {
    setEditingTarget(target);
    resetEdit({
      period: (target.period as 'MONTHLY' | 'QUARTERLY' | 'ANNUAL') || 'QUARTERLY',
      revenueTarget: target.revenueTarget,
      dealCountTarget: target.dealCountTarget,
      startDate: target.startDate.split('T')[0],
      endDate: target.endDate.split('T')[0],
    });
  };

  const onUpdateSubmit = async (data: SalesTargetUpdateFormData) => {
    if (!editingTarget) return;
    try {
      await updateTarget.mutateAsync({
        id: editingTarget.id,
        data: {
          period: data.period,
          revenueTarget: data.revenueTarget,
          dealCountTarget: data.dealCountTarget,
          startDate: new Date(data.startDate).toISOString(),
          endDate: new Date(data.endDate).toISOString(),
        },
      });
      setEditingTarget(null);
    } catch (err) {
      applyServerValidationErrors(err, setEditError);
    }
  };

  const handleRecalculate = async (id: string) => {
    setRecalculatingId(id);
    try {
      await recalculateTarget.mutateAsync(id);
    } finally {
      setRecalculatingId(null);
    }
  };

  const totalTargetRevenue = filteredTargets.reduce(
    (acc, t) => acc + Number(t.revenueTarget || 0),
    0
  );
  const totalAchievedRevenue = filteredTargets.reduce(
    (acc, t) => acc + Number(t.achievedRevenue || 0),
    0
  );
  const totalWonDeals = filteredTargets.reduce(
    (acc, t) => acc + Number(t.achievedDeals || 0),
    0
  );
  const overallPace =
    totalTargetRevenue > 0
      ? Math.round((totalAchievedRevenue / totalTargetRevenue) * 1000) / 10
      : 0;

  const getProgressColor = (pct: number) => {
    if (pct >= 100) return 'bg-emerald-500';
    if (pct >= 70) return 'bg-indigo-600';
    if (pct >= 40) return 'bg-amber-500';
    return 'bg-rose-500';
  };

  const columns: Column<SalesTarget>[] = [
    {
      header: 'Assignee',
      cell: (row) => (
        <div>
          {row.user ? (
            <>
              <p className="font-bold text-slate-900">
                {row.user.firstName} {row.user.lastName}
              </p>
              <p className="text-[10px] text-slate-400">{row.user.email}</p>
            </>
          ) : row.team ? (
            <>
              <p className="font-bold text-slate-900">{row.team.name}</p>
              <p className="text-[10px] text-indigo-600 font-medium">Team Quota</p>
            </>
          ) : (
            <p className="font-bold text-slate-500">Unassigned</p>
          )}
        </div>
      ),
    },
    {
      header: 'Quota Period',
      cell: (row) => (
        <div>
          <Badge variant="primary" size="sm">
            {row.period}
          </Badge>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {new Date(row.startDate).toLocaleDateString()} -{' '}
            {new Date(row.endDate).toLocaleDateString()}
          </p>
        </div>
      ),
    },
    {
      header: 'Revenue Target vs Achieved',
      cell: (row) => {
        const pct = calculateTargetAchievement(row);
        return (
          <div className="w-48 space-y-1">
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-slate-900">
                ${Number(row.achievedRevenue || 0).toLocaleString()}
              </span>
              <span className="text-slate-400">
                / ${Number(row.revenueTarget || 0).toLocaleString()}
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuenow={Math.min(pct, 100)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`Quota progress ${pct}%`}
              className="w-full bg-slate-100 rounded-full h-2 overflow-hidden"
            >
              <div
                className={`h-2 rounded-full transition-all duration-500 ${getProgressColor(pct)}`}
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
            </div>
          </div>
        );
      },
    },
    {
      header: 'Deal Count',
      cell: (row) => (
        <span className="font-semibold text-slate-700">
          {row.achievedDeals} / {row.dealCountTarget} won
        </span>
      ),
    },
    {
      header: 'Achievement Pace',
      cell: (row) => {
        const pct = calculateTargetAchievement(row);
        return (
          <Badge
            variant={
              pct >= 100 ? 'success' : pct >= 70 ? 'primary' : pct >= 40 ? 'warning' : 'danger'
            }
            size="sm"
          >
            {pct}%
          </Badge>
        );
      },
    },
    {
      header: 'Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      cell: (row) =>
        canManage ? (
          <div className="flex items-center justify-end gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openEditModal(row)}
              leftIcon={<Pencil className="w-3.5 h-3.5" />}
              className="h-8 text-xs"
              aria-label={`Edit target for ${row.user ? `${row.user.firstName} ${row.user.lastName}` : row.team?.name || 'assignee'}`}
            >
              Edit
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleRecalculate(row.id)}
              isLoading={recalculatingId === row.id}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              className="h-8 text-xs"
            >
              Recalculate
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Sales Quotas & Targets
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Real-time quota tracking, closed-won deal aggregation, and performance pacing
          </p>
        </div>

        {canManage && (
          <Button
            size="sm"
            onClick={() => {
              reset();
              setIsCreateOpen(true);
            }}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Assign Quota
          </Button>
        )}
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Quota Assigned"
          value={`$${totalTargetRevenue.toLocaleString()}`}
          icon={Target}
          subtitle="Target pipeline expectation"
        />
        <StatCard
          title="Closed Won Revenue"
          value={`$${totalAchievedRevenue.toLocaleString()}`}
          icon={DollarSign}
          iconColor="text-emerald-600"
          iconBg="bg-emerald-50"
          subtitle="Actual verified closed won"
        />
        <StatCard
          title="Overall Quota Pace"
          value={`${overallPace}%`}
          icon={TrendingUp}
          subtitle="Organization revenue attainment"
        />
        <StatCard
          title="Closed Deals Count"
          value={totalWonDeals.toString()}
          icon={Award}
          subtitle="Total won transactions"
        />
      </div>

      {/* Filter Bar */}
      <SearchFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Filter targets by representative or team..."
        filters={[
          {
            id: 'period',
            label: 'Period',
            value: periodFilter,
            options: [
              { label: 'Monthly', value: 'MONTHLY' },
              { label: 'Quarterly', value: 'QUARTERLY' },
              { label: 'Annual', value: 'ANNUAL' },
            ],
            onChange: setPeriodFilter,
          },
        ]}
        hasActiveFilters={Boolean(search || periodFilter)}
        onResetFilters={() => {
          setSearch('');
          setPeriodFilter('');
        }}
      />

      {/* Targets Data Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Active Quotas</h3>
          <span className="text-xs text-slate-500">{filteredTargets.length} targets active</span>
        </div>

        <DataTable
          columns={columns}
          data={filteredTargets}
          isLoading={isLoading}
          isError={isError}
          errorMessage={getErrorMessage(error, 'Failed to load sales targets.')}
          onRetry={() => refetch()}
          keyExtractor={(row) => row.id}
          ariaLabel="Sales targets"
          emptyTitle="No sales targets assigned"
          emptyDescription="Assign your first sales quota to a representative or team to track won deals performance."
          emptyAction={
            canManage ? (
              <Button size="sm" onClick={() => setIsCreateOpen(true)}>
                Assign Quota
              </Button>
            ) : undefined
          }
        />
      </div>

      {/* Create Target Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Assign Sales Quota"
      >
        <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Target Scope"
              options={[
                { label: 'Individual Representative', value: 'USER' },
                { label: 'Sales Team', value: 'TEAM' },
              ]}
              {...register('assigneeType')}
            />
            {assigneeType === 'USER' ? (
              <Select
                label="Sales Representative"
                required
                placeholder="Select an employee"
                options={employees.map((emp: any) => ({
                  label: `${emp.firstName} ${emp.lastName} (${emp.email})`,
                  value: emp.id,
                }))}
                {...register('userId')}
                error={errors.userId?.message}
              />
            ) : (
              <Select
                label="Sales Team"
                required
                placeholder="Select a team"
                options={teams.map((t: any) => ({
                  label: t.name,
                  value: t.id,
                }))}
                {...register('teamId')}
                error={errors.teamId?.message}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Quota Period"
              options={[
                { label: 'Monthly', value: 'MONTHLY' },
                { label: 'Quarterly', value: 'QUARTERLY' },
                { label: 'Annual', value: 'ANNUAL' },
              ]}
              {...register('period')}
              error={errors.period?.message}
            />
            <Input
              label="Target Revenue ($)"
              type="number"
              step="0.01"
              required
              {...register('revenueTarget')}
              error={errors.revenueTarget?.message}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Target Won Deals"
              type="number"
              {...register('dealCountTarget')}
              error={errors.dealCountTarget?.message}
            />
            <DatePicker
              label="Start Date"
              required
              {...register('startDate')}
              error={errors.startDate?.message}
            />
            <DatePicker
              label="End Date"
              required
              {...register('endDate')}
              error={errors.endDate?.message}
            />
          </div>

          <p className="text-xs text-slate-500 pt-1">
            Achieved revenue is dynamically recalculated from closed-won deals within the timeframe.
          </p>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              Assign Quota
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Target Modal */}
      <Modal
        isOpen={Boolean(editingTarget)}
        onClose={() => setEditingTarget(null)}
        title={`Edit Quota: ${
          editingTarget?.user
            ? `${editingTarget.user.firstName} ${editingTarget.user.lastName}`
            : editingTarget?.team?.name || ''
        }`}
      >
        <form onSubmit={handleEditSubmit(onUpdateSubmit)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Quota Period"
              options={[
                { label: 'Monthly', value: 'MONTHLY' },
                { label: 'Quarterly', value: 'QUARTERLY' },
                { label: 'Annual', value: 'ANNUAL' },
              ]}
              {...registerEdit('period')}
              error={editErrors.period?.message}
            />
            <Input
              label="Target Revenue ($)"
              type="number"
              step="0.01"
              required
              {...registerEdit('revenueTarget')}
              error={editErrors.revenueTarget?.message}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Target Won Deals"
              type="number"
              {...registerEdit('dealCountTarget')}
              error={editErrors.dealCountTarget?.message}
            />
            <DatePicker
              label="Start Date"
              required
              {...registerEdit('startDate')}
              error={editErrors.startDate?.message}
            />
            <DatePicker
              label="End Date"
              required
              {...registerEdit('endDate')}
              error={editErrors.endDate?.message}
            />
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setEditingTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isUpdating}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
