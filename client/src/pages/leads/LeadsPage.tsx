import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  UserPlus,
  ArrowRight,
  Trash2,
  Mail,
  Phone,
  Pencil,
} from 'lucide-react';
import { useLeads, useLeadMutations } from '../../hooks/useLeads';
import { useLeadScores } from '../../hooks/useSalesMindAI';
import { FollowUpDraftModal, FollowUpTarget } from '../../components/ai/FollowUpDraftModal';
import { useUsers } from '../../hooks/useUsers';
import {
  leadFormSchema,
  LeadFormData,
  leadUpdateSchema,
  LeadUpdateFormData,
  convertLeadFormSchema,
  ConvertLeadFormData,
} from '../../schemas/lead.schema';
import { applyServerValidationErrors, getErrorMessage } from '../../lib/errors';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Textarea } from '../../components/ui/Textarea';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { DataTable, Column } from '../../components/ui/DataTable';
import { Pagination } from '../../components/ui/Pagination';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { PageHeader } from '../../components/ui/PageHeader';

const SOURCE_OPTIONS = [
  { label: 'Website', value: 'WEBSITE' },
  { label: 'Referral', value: 'REFERRAL' },
  { label: 'Cold Call', value: 'COLD_CALL' },
  { label: 'Social Media', value: 'SOCIAL' },
  { label: 'Trade Show', value: 'TRADE_SHOW' },
  { label: 'Other', value: 'OTHER' },
];

const PRIORITY_OPTIONS = [
  { label: 'Low', value: 'LOW' },
  { label: 'Medium', value: 'MEDIUM' },
  { label: 'High', value: 'HIGH' },
  { label: 'Urgent', value: 'URGENT' },
];

const STATUS_OPTIONS = [
  { label: 'New', value: 'NEW' },
  { label: 'Contacted', value: 'CONTACTED' },
  { label: 'Qualified', value: 'QUALIFIED' },
  { label: 'Unqualified', value: 'UNQUALIFIED' },
  { label: 'Converted', value: 'CONVERTED' },
];

export const LeadsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const canManageAll = hasRole(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<any>(null);
  const [draftTarget, setDraftTarget] = useState<FollowUpTarget | null>(null);
  const [isConvertOpen, setIsConvertOpen] = useState(false);
  const [selectedLead, setSelectedLead] = useState<any>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const { data, isLoading, isError, error, refetch } = useLeads({
    page,
    limit: 15,
    search: search || undefined,
    status: statusFilter || undefined,
    priority: priorityFilter || undefined,
  });

  const { data: users = [] } = useUsers({}, canManageAll);
  const { data: leadScores = [] } = useLeadScores(true);
  const leadScoreMap = new Map(leadScores.map((s) => [s.leadId, s]));
  const { createLead, updateLead, deleteLead, convertLead } = useLeadMutations();

  const {
    register: registerCreate,
    handleSubmit: handleCreateSubmit,
    reset: resetCreate,
    setError: setCreateError,
    formState: { errors: createErrors, isSubmitting: isCreating },
  } = useForm<LeadFormData>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      companyName: '',
      email: '',
      phone: '',
      source: 'WEBSITE',
      priority: 'MEDIUM',
      estimatedValue: 0,
      notes: '',
      assignedUserId: '',
    },
  });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    setError: setEditError,
    formState: { errors: editErrors, isSubmitting: isUpdating },
  } = useForm<LeadUpdateFormData>({
    resolver: zodResolver(leadUpdateSchema),
  });

  const {
    register: registerConvert,
    handleSubmit: handleConvertSubmit,
    reset: resetConvert,
    setError: setConvertError,
    formState: { errors: convertErrors, isSubmitting: isConverting },
  } = useForm<ConvertLeadFormData>({
    resolver: zodResolver(convertLeadFormSchema),
    defaultValues: {
      createDeal: true,
      dealTitle: '',
      dealValue: 0,
    },
  });

  const onCreateLead = async (formData: LeadFormData) => {
    try {
      await createLead.mutateAsync({
        ...formData,
        companyName: formData.companyName || undefined,
        phone: formData.phone || undefined,
        notes: formData.notes || undefined,
        assignedUserId: formData.assignedUserId || undefined,
      });
      setIsCreateOpen(false);
      resetCreate();
    } catch (err) {
      applyServerValidationErrors(err, setCreateError);
    }
  };

  const onOpenEdit = (lead: any) => {
    setEditingLead(lead);
    resetEdit({
      firstName: lead.firstName || '',
      lastName: lead.lastName || '',
      companyName: lead.companyName || '',
      email: lead.email || '',
      phone: lead.phone || '',
      source: lead.source || 'WEBSITE',
      status: lead.status || 'NEW',
      priority: lead.priority || 'MEDIUM',
      estimatedValue: lead.estimatedValue || 0,
      notes: lead.notes || '',
      assignedUserId: lead.assignedUserId || '',
    });
  };

  const onUpdateLead = async (formData: LeadUpdateFormData) => {
    if (!editingLead) return;
    try {
      await updateLead.mutateAsync({
        id: editingLead.id,
        data: {
          ...formData,
          companyName: formData.companyName || null,
          phone: formData.phone || null,
          notes: formData.notes || null,
          assignedUserId: canManageAll ? formData.assignedUserId || null : undefined,
        },
      });
      setEditingLead(null);
    } catch (err) {
      applyServerValidationErrors(err, setEditError);
    }
  };

  const onOpenConvert = (lead: any) => {
    setSelectedLead(lead);
    resetConvert({
      createDeal: true,
      dealTitle: `${lead.companyName || lead.firstName} - Opportunity`,
      dealValue: lead.estimatedValue || 0,
    });
    setIsConvertOpen(true);
  };

  const onConvertLead = async (formData: ConvertLeadFormData) => {
    if (!selectedLead) return;
    try {
      await convertLead.mutateAsync({ id: selectedLead.id, data: formData });
      setIsConvertOpen(false);
      setSelectedLead(null);
      resetConvert();
    } catch (err) {
      applyServerValidationErrors(err, setConvertError);
    }
  };

  const onConfirmDelete = async () => {
    if (!deleteTargetId) return;
    await deleteLead.mutateAsync(deleteTargetId);
    setDeleteTargetId(null);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'NEW':
        return <Badge variant="primary">New</Badge>;
      case 'CONTACTED':
        return <Badge variant="warning">Contacted</Badge>;
      case 'QUALIFIED':
        return <Badge variant="success">Qualified</Badge>;
      case 'CONVERTED':
        return <Badge variant="info">Converted</Badge>;
      default:
        return <Badge variant="neutral">Unqualified</Badge>;
    }
  };

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'URGENT':
        return <Badge variant="danger" size="sm">Urgent</Badge>;
      case 'HIGH':
        return <Badge variant="warning" size="sm">High</Badge>;
      case 'MEDIUM':
        return <Badge variant="neutral" size="sm">Medium</Badge>;
      default:
        return <Badge variant="neutral" size="sm">Low</Badge>;
    }
  };

  const columns: Column<any>[] = [
    {
      header: 'Prospect Name',
      cell: (row) => (
        <div>
          <p className="font-bold text-slate-900">
            {row.firstName} {row.lastName}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 mt-0.5">
            <span className="flex items-center gap-1">
              <Mail className="w-3 h-3" aria-hidden="true" /> {row.email}
            </span>
            {row.phone && (
              <span className="flex items-center gap-1">
                <Phone className="w-3 h-3" aria-hidden="true" /> {row.phone}
              </span>
            )}
          </div>
        </div>
      ),
    },
    {
      header: 'Company & Source',
      cell: (row) => (
        <div>
          <p className="font-semibold text-slate-800">{row.companyName || 'Individual'}</p>
          <span className="text-[10px] text-slate-400 uppercase tracking-wider">{row.source}</span>
        </div>
      ),
    },
    {
      header: 'Status',
      cell: (row) => getStatusBadge(row.status),
    },
    {
      header: 'Priority',
      cell: (row) => getPriorityBadge(row.priority),
    },
    {
      header: 'AI Score',
      cell: (row) => {
        const scored = leadScoreMap.get(row.id);
        if (!scored) {
          return <span className="text-xs text-slate-400">—</span>;
        }
        const tooltip = [
          `Confidence: ${scored.confidence}`,
          ...scored.factors.map((f) => `• ${f.detail}`),
          scored.missingFields.length > 0 ? `Missing: ${scored.missingFields.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join('\n');
        const variant =
          scored.priority === 'High'
            ? 'success'
            : scored.priority === 'Medium'
            ? 'warning'
            : 'neutral';
        return (
          <span title={tooltip} className="inline-block cursor-help">
            <Badge variant={variant} size="sm">
              {scored.score}/100 ({scored.priority})
            </Badge>
          </span>
        );
      },
    },
    {
      header: 'Est. Value',
      cell: (row) => (
        <span className="font-bold text-slate-900">
          ${Number(row.estimatedValue || 0).toLocaleString()}
        </span>
      ),
    },
    {
      header: 'Assigned Rep',
      cell: (row) => (
        <span className="text-slate-600">
          {row.assignedUser
            ? `${row.assignedUser.firstName} ${row.assignedUser.lastName}`
            : 'Unassigned'}
        </span>
      ),
    },
    {
      header: 'Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          {row.status !== 'CONVERTED' && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setDraftTarget({
                    targetType: 'LEAD',
                    targetId: row.id,
                    label: `${row.firstName} ${row.lastName}`,
                  })
                }
                className="h-7 text-[11px] px-2 text-indigo-600"
                aria-label={`Draft follow-up email for ${row.firstName} ${row.lastName}`}
              >
                <Mail className="w-3 h-3 mr-1" aria-hidden="true" />
                Draft
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpenEdit(row)}
                className="h-7 text-[11px] px-2"
                aria-label={`Edit lead ${row.firstName} ${row.lastName}`}
              >
                <Pencil className="w-3 h-3 mr-1" aria-hidden="true" />
                Edit
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onOpenConvert(row)}
                leftIcon={<ArrowRight className="w-3 h-3" />}
                className="h-7 text-[11px] px-2"
              >
                Convert
              </Button>
            </>
          )}

          {canManageAll && (
            <button
              type="button"
              onClick={() => setDeleteTargetId(row.id)}
              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500"
              title="Delete Lead"
              aria-label={`Delete lead ${row.firstName} ${row.lastName}`}
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="Leads & Prospects"
        subtitle="Capture, qualify, and convert incoming leads into customer accounts and pipeline deals"
        actions={
          <Button
            size="sm"
            onClick={() => {
              resetCreate();
              setIsCreateOpen(true);
            }}
            leftIcon={<UserPlus className="w-3.5 h-3.5" />}
          >
            Add New Lead
          </Button>
        }
      />

      <SearchFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search leads by name, email, or company..."
        filters={[
          {
            id: 'status',
            label: 'Status',
            value: statusFilter,
            options: STATUS_OPTIONS,
            onChange: (val) => {
              setStatusFilter(val);
              setPage(1);
            },
          },
          {
            id: 'priority',
            label: 'Priority',
            value: priorityFilter,
            options: PRIORITY_OPTIONS,
            onChange: (val) => {
              setPriorityFilter(val);
              setPage(1);
            },
          },
        ]}
        hasActiveFilters={Boolean(search || statusFilter || priorityFilter)}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('');
          setPriorityFilter('');
          setPage(1);
        }}
      />

      <div className="space-y-0">
        <DataTable
          columns={columns}
          data={data?.leads || []}
          isLoading={isLoading}
          isError={isError}
          errorMessage={getErrorMessage(error, 'Failed to fetch leads.')}
          onRetry={() => refetch()}
          keyExtractor={(row) => row.id}
          ariaLabel="Leads table"
          emptyTitle="No leads found"
          emptyDescription="There are no leads matching your search criteria. Click below to add a new lead."
          emptyAction={
            <Button size="sm" onClick={() => setIsCreateOpen(true)}>
              Add New Lead
            </Button>
          }
        />

        {!isError && (
          <Pagination
            currentPage={page}
            totalPages={data?.meta?.totalPages || 1}
            totalCount={data?.meta?.totalCount}
            pageSize={15}
            onPageChange={setPage}
            hasNextPage={data?.meta?.hasNextPage}
            hasPreviousPage={data?.meta?.hasPreviousPage}
          />
        )}
      </div>

      {/* Create Lead Modal */}
      <Modal isOpen={isCreateOpen} onClose={() => setIsCreateOpen(false)} title="Create New Lead">
        <form onSubmit={handleCreateSubmit(onCreateLead)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="First Name"
              required
              {...registerCreate('firstName')}
              error={createErrors.firstName?.message}
            />
            <Input
              label="Last Name"
              required
              {...registerCreate('lastName')}
              error={createErrors.lastName?.message}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Email"
              type="email"
              required
              {...registerCreate('email')}
              error={createErrors.email?.message}
            />
            <Input label="Phone" {...registerCreate('phone')} error={createErrors.phone?.message} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Company Name"
              {...registerCreate('companyName')}
              error={createErrors.companyName?.message}
            />
            <Input
              label="Estimated Value ($)"
              type="number"
              step="0.01"
              {...registerCreate('estimatedValue')}
              error={createErrors.estimatedValue?.message}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select label="Lead Source" options={SOURCE_OPTIONS} {...registerCreate('source')} />
            <Select label="Priority" options={PRIORITY_OPTIONS} {...registerCreate('priority')} />
          </div>

          {canManageAll && (
            <Select
              label="Assign Representative"
              placeholder="Auto-assign to me"
              options={users.map((u: any) => ({
                label: `${u.firstName} ${u.lastName}`,
                value: u.id,
              }))}
              {...registerCreate('assignedUserId')}
            />
          )}

          <Textarea
            label="Notes"
            placeholder="Background context or requirements..."
            {...registerCreate('notes')}
            error={createErrors.notes?.message}
          />

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isCreating}>
              Create Lead
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Lead Modal */}
      <Modal
        isOpen={Boolean(editingLead)}
        onClose={() => setEditingLead(null)}
        title={`Edit Lead: ${editingLead?.firstName || ''} ${editingLead?.lastName || ''}`}
      >
        <form onSubmit={handleEditSubmit(onUpdateLead)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="First Name"
              required
              {...registerEdit('firstName')}
              error={editErrors.firstName?.message}
            />
            <Input
              label="Last Name"
              required
              {...registerEdit('lastName')}
              error={editErrors.lastName?.message}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Email"
              type="email"
              required
              {...registerEdit('email')}
              error={editErrors.email?.message}
            />
            <Input label="Phone" {...registerEdit('phone')} error={editErrors.phone?.message} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Company Name"
              {...registerEdit('companyName')}
              error={editErrors.companyName?.message}
            />
            <Input
              label="Estimated Value ($)"
              type="number"
              step="0.01"
              {...registerEdit('estimatedValue')}
              error={editErrors.estimatedValue?.message}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Status"
              options={STATUS_OPTIONS.filter((s) => s.value !== 'CONVERTED')}
              {...registerEdit('status')}
            />
            <Select label="Priority" options={PRIORITY_OPTIONS} {...registerEdit('priority')} />
            <Select label="Source" options={SOURCE_OPTIONS} {...registerEdit('source')} />
          </div>

          {canManageAll && (
            <Select
              label="Assigned Representative"
              placeholder="Unassigned"
              options={users.map((u: any) => ({
                label: `${u.firstName} ${u.lastName}`,
                value: u.id,
              }))}
              {...registerEdit('assignedUserId')}
            />
          )}

          <Textarea
            label="Notes"
            placeholder="Background context or requirements..."
            {...registerEdit('notes')}
            error={editErrors.notes?.message}
          />

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setEditingLead(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isUpdating}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Convert Lead Modal */}
      <Modal
        isOpen={isConvertOpen}
        onClose={() => setIsConvertOpen(false)}
        title={`Convert Lead: ${selectedLead?.firstName || ''} ${selectedLead?.lastName || ''}`}
      >
        <form onSubmit={handleConvertSubmit(onConvertLead)} className="space-y-4" noValidate>
          <p className="text-xs text-slate-600 leading-relaxed">
            Converting this lead will automatically create a verified{' '}
            <strong className="text-slate-900">Customer Account</strong> with primary contact, and
            open a corresponding <strong className="text-slate-900">Sales Deal</strong> in your
            pipeline.
          </p>

          <Input
            label="Deal Title"
            required
            {...registerConvert('dealTitle')}
            error={convertErrors.dealTitle?.message}
          />

          <Input
            label="Deal Value ($)"
            type="number"
            step="0.01"
            {...registerConvert('dealValue')}
            error={convertErrors.dealValue?.message}
          />

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setIsConvertOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isConverting}>
              Confirm Conversion
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Lead Confirm Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={onConfirmDelete}
        title="Delete Lead Record"
        description="Are you sure you want to soft-delete this lead? This action can only be undone by an administrator."
        confirmText="Delete Lead"
        variant="danger"
        isLoading={deleteLead.isPending}
      />

      <FollowUpDraftModal target={draftTarget} onClose={() => setDraftTarget(null)} />
    </div>
  );
};
