import React, { useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Plus,
  Phone,
  Video,
  Mail,
  CheckCircle,
  Clock,
  Trash2,
  Calendar,
  Pencil,
} from 'lucide-react';
import { useActivities, useActivityMutations } from '../../hooks/useActivities';
import {
  activityFormSchema,
  ActivityFormData,
  activityUpdateSchema,
  ActivityUpdateFormData,
} from '../../schemas/activity.schema';
import { applyServerValidationErrors, getErrorMessage } from '../../lib/errors';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Textarea } from '../../components/ui/Textarea';
import { DatePicker } from '../../components/ui/DatePicker';
import { DataTable, Column } from '../../components/ui/DataTable';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';

const ACTIVITY_TYPE_OPTIONS = [
  { label: 'Phone Call', value: 'CALL' },
  { label: 'Client Meeting', value: 'MEETING' },
  { label: 'Email Follow-up', value: 'EMAIL' },
  { label: 'Note', value: 'NOTE' },
  { label: 'To-do Task', value: 'TASK' },
];

export const ActivitiesPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [editingActivity, setEditingActivity] = useState<any>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const { data: activities = [], isLoading, isError, error, refetch } = useActivities({
    status: statusFilter || undefined,
    type: typeFilter || undefined,
  });

  const { createActivity, updateActivity, deleteActivity } = useActivityMutations();

  const filteredActivities = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activities;
    return activities.filter((act: any) =>
      `${act.subject || ''} ${act.description || ''}`.toLowerCase().includes(q)
    );
  }, [activities, search]);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ActivityFormData>({
    resolver: zodResolver(activityFormSchema),
    defaultValues: {
      type: 'CALL',
      subject: '',
      description: '',
      scheduledAt: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    },
  });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    setError: setEditError,
    formState: { errors: editErrors, isSubmitting: isUpdating },
  } = useForm<ActivityUpdateFormData>({
    resolver: zodResolver(activityUpdateSchema),
  });

  const onCreateActivity = async (formData: ActivityFormData) => {
    try {
      await createActivity.mutateAsync({
        type: formData.type,
        subject: formData.subject,
        description: formData.description || undefined,
        scheduledAt: new Date(formData.scheduledAt).toISOString(),
      });
      setIsScheduleOpen(false);
      reset({
        type: 'CALL',
        subject: '',
        description: '',
        scheduledAt: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
      });
    } catch (err) {
      applyServerValidationErrors(err, setError);
    }
  };

  const openEditModal = (activity: any) => {
    setEditingActivity(activity);
    resetEdit({
      type: activity.type || 'CALL',
      subject: activity.subject || '',
      description: activity.description || '',
      scheduledAt: activity.scheduledAt
        ? new Date(activity.scheduledAt).toISOString().slice(0, 16)
        : '',
      status: activity.status || 'PENDING',
    });
  };

  const onUpdateActivity = async (formData: ActivityUpdateFormData) => {
    if (!editingActivity) return;
    try {
      await updateActivity.mutateAsync({
        id: editingActivity.id,
        data: {
          type: formData.type,
          subject: formData.subject,
          description: formData.description || null,
          scheduledAt: new Date(formData.scheduledAt).toISOString(),
          status: formData.status,
        },
      });
      setEditingActivity(null);
    } catch (err) {
      applyServerValidationErrors(err, setEditError);
    }
  };

  const handleToggleComplete = async (id: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'COMPLETED' ? 'PENDING' : 'COMPLETED';
    await updateActivity.mutateAsync({
      id,
      data: { status: nextStatus },
    });
  };

  const onConfirmDelete = async () => {
    if (!deleteTargetId) return;
    await deleteActivity.mutateAsync(deleteTargetId);
    setDeleteTargetId(null);
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'CALL':
        return <Phone className="w-3.5 h-3.5 text-blue-500" aria-hidden="true" />;
      case 'MEETING':
        return <Video className="w-3.5 h-3.5 text-indigo-500" aria-hidden="true" />;
      case 'EMAIL':
        return <Mail className="w-3.5 h-3.5 text-emerald-500" aria-hidden="true" />;
      default:
        return <Clock className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />;
    }
  };

  const columns: Column<any>[] = [
    {
      header: 'Task & Details',
      cell: (row) => (
        <div className="flex items-start gap-2.5">
          <button
            type="button"
            onClick={() => handleToggleComplete(row.id, row.status)}
            className={`mt-0.5 p-1 rounded-md border transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
              row.status === 'COMPLETED'
                ? 'bg-emerald-500 border-emerald-500 text-white'
                : 'border-slate-300 text-transparent hover:border-slate-400'
            }`}
            title={row.status === 'COMPLETED' ? 'Mark Pending' : 'Mark Completed'}
            aria-label={`Mark "${row.subject}" as ${
              row.status === 'COMPLETED' ? 'pending' : 'completed'
            }`}
            aria-pressed={row.status === 'COMPLETED'}
          >
            <CheckCircle className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
          </button>
          <div>
            <p
              className={`font-bold ${
                row.status === 'COMPLETED' ? 'line-through text-slate-400' : 'text-slate-900'
              }`}
            >
              {row.subject}
            </p>
            {row.description && <p className="text-[11px] text-slate-500 mt-0.5">{row.description}</p>}
          </div>
        </div>
      ),
    },
    {
      header: 'Type',
      cell: (row) => (
        <div className="flex items-center gap-1.5 font-medium text-slate-700">
          {getTypeIcon(row.type)}
          <span>{row.type}</span>
        </div>
      ),
    },
    {
      header: 'Scheduled Date & Time',
      cell: (row) => (
        <div className="flex items-center gap-1.5 text-slate-600">
          <Calendar className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span>
            {new Date(row.scheduledAt).toLocaleDateString()}{' '}
            {new Date(row.scheduledAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </div>
      ),
    },
    {
      header: 'Assigned To',
      cell: (row) => (
        <span className="text-slate-600">
          {row.user ? `${row.user.firstName} ${row.user.lastName}` : 'Unassigned'}
        </span>
      ),
    },
    {
      header: 'Status',
      cell: (row) => (
        <Badge
          variant={
            row.status === 'COMPLETED'
              ? 'success'
              : row.status === 'CANCELLED'
              ? 'neutral'
              : 'warning'
          }
          size="sm"
        >
          {row.status}
        </Badge>
      ),
    },
    {
      header: 'Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => openEditModal(row)}
            className="p-1.5 text-slate-400 hover:text-indigo-600 rounded-md hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
            title="Edit Activity"
            aria-label={`Edit activity ${row.subject}`}
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTargetId(row.id)}
            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500"
            title="Delete Activity"
            aria-label={`Delete activity ${row.subject}`}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Follow-ups & Tasks</h2>
          <p className="text-xs text-slate-500 mt-1">
            Track call notes, sales appointments, follow-up reminders, and client communications
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            reset();
            setIsScheduleOpen(true);
          }}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          Schedule Activity
        </Button>
      </div>

      <SearchFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Filter activities by subject or description..."
        filters={[
          {
            id: 'status',
            label: 'Status',
            value: statusFilter,
            options: [
              { label: 'Pending', value: 'PENDING' },
              { label: 'Completed', value: 'COMPLETED' },
              { label: 'Cancelled', value: 'CANCELLED' },
            ],
            onChange: setStatusFilter,
          },
          {
            id: 'type',
            label: 'Type',
            value: typeFilter,
            options: ACTIVITY_TYPE_OPTIONS,
            onChange: setTypeFilter,
          },
        ]}
        hasActiveFilters={Boolean(search || statusFilter || typeFilter)}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('');
          setTypeFilter('');
        }}
      />

      <DataTable
        columns={columns}
        data={filteredActivities}
        isLoading={isLoading}
        isError={isError}
        errorMessage={getErrorMessage(error, 'Failed to fetch activities.')}
        onRetry={() => refetch()}
        keyExtractor={(row) => row.id}
        ariaLabel="Activities table"
        emptyTitle="No activities scheduled"
        emptyDescription="All clear! You have no pending follow-up activities matching your filters."
        emptyAction={
          <Button size="sm" onClick={() => setIsScheduleOpen(true)}>
            Schedule Activity
          </Button>
        }
      />

      {/* Schedule Activity Modal */}
      <Modal
        isOpen={isScheduleOpen}
        onClose={() => setIsScheduleOpen(false)}
        title="Schedule Sales Activity"
      >
        <form onSubmit={handleSubmit(onCreateActivity)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Activity Type"
              options={ACTIVITY_TYPE_OPTIONS}
              {...register('type')}
              error={errors.type?.message}
            />
            <DatePicker
              mode="datetime-local"
              label="Date & Time"
              required
              {...register('scheduledAt')}
              error={errors.scheduledAt?.message}
            />
          </div>

          <Input
            label="Subject"
            required
            placeholder="e.g. Q4 Contract Review Call"
            {...register('subject')}
            error={errors.subject?.message}
          />

          <Textarea
            label="Description & Agenda"
            placeholder="Meeting agenda, phone notes, or requirements..."
            {...register('description')}
            error={errors.description?.message}
          />

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setIsScheduleOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              Schedule Activity
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Activity Modal */}
      <Modal
        isOpen={Boolean(editingActivity)}
        onClose={() => setEditingActivity(null)}
        title="Edit Sales Activity"
      >
        <form onSubmit={handleEditSubmit(onUpdateActivity)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Activity Type"
              options={ACTIVITY_TYPE_OPTIONS}
              {...registerEdit('type')}
              error={editErrors.type?.message}
            />
            <Select
              label="Status"
              options={[
                { label: 'Pending', value: 'PENDING' },
                { label: 'Completed', value: 'COMPLETED' },
                { label: 'Cancelled', value: 'CANCELLED' },
              ]}
              {...registerEdit('status')}
            />
            <DatePicker
              mode="datetime-local"
              label="Date & Time"
              required
              {...registerEdit('scheduledAt')}
              error={editErrors.scheduledAt?.message}
            />
          </div>

          <Input
            label="Subject"
            required
            {...registerEdit('subject')}
            error={editErrors.subject?.message}
          />

          <Textarea
            label="Description & Agenda"
            {...registerEdit('description')}
            error={editErrors.description?.message}
          />

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setEditingActivity(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isUpdating}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Activity Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={onConfirmDelete}
        title="Remove Activity"
        description="Are you sure you want to remove this scheduled activity?"
        confirmText="Remove Activity"
        variant="danger"
        isLoading={deleteActivity.isPending}
      />
    </div>
  );
};
