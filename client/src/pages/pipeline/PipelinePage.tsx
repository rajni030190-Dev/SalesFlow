import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, CheckCircle2, XCircle, Pencil, Mail } from 'lucide-react';
import { useKanban, useDealMutations } from '../../hooks/useDeals';
import { useDealProbabilities } from '../../hooks/useSalesMindAI';
import { FollowUpDraftModal, FollowUpTarget } from '../../components/ai/FollowUpDraftModal';
import { useCustomers } from '../../hooks/useCustomers';
import {
  dealFormSchema,
  DealFormData,
  dealUpdateSchema,
  DealUpdateFormData,
  closeDealSchema,
  CloseDealFormData,
} from '../../schemas/deal.schema';
import { applyServerValidationErrors, getErrorMessage } from '../../lib/errors';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Textarea } from '../../components/ui/Textarea';
import { DatePicker } from '../../components/ui/DatePicker';
import { Skeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageHeader } from '../../components/ui/PageHeader';

export const PipelinePage: React.FC = () => {
  const { data: columns = [], isLoading, isError, error, refetch } = useKanban();
  const { data: dealProbabilities = [] } = useDealProbabilities(true);
  const dealProbMap = new Map(dealProbabilities.map((p) => [p.dealId, p]));
  const { data: customerData } = useCustomers({ limit: 100 });
  const customers = customerData?.customers || [];

  const { createDeal, updateDeal, updateStage, closeDeal } = useDealMutations();

  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [isNewDealOpen, setIsNewDealOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<any>(null);
  const [draftTarget, setDraftTarget] = useState<FollowUpTarget | null>(null);
  const [closingDeal, setClosingDeal] = useState<{
    id: string;
    isWon: boolean;
    title: string;
  } | null>(null);

  const {
    register: registerCreate,
    handleSubmit: handleCreateSubmit,
    reset: resetCreate,
    setError: setCreateError,
    formState: { errors: createErrors, isSubmitting: isCreating },
  } = useForm<DealFormData>({
    resolver: zodResolver(dealFormSchema),
    defaultValues: {
      customerId: '',
      stageId: '',
      title: '',
      value: 10000,
      probability: 50,
      expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      notes: '',
    },
  });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    setError: setEditError,
    formState: { errors: editErrors, isSubmitting: isUpdating },
  } = useForm<DealUpdateFormData>({
    resolver: zodResolver(dealUpdateSchema),
  });

  const {
    register: registerClose,
    handleSubmit: handleCloseSubmit,
    reset: resetClose,
    setError: setCloseError,
    formState: { errors: closeErrors, isSubmitting: isClosing },
  } = useForm<CloseDealFormData>({
    resolver: zodResolver(closeDealSchema),
  });

  const handleOpenNewDeal = () => {
    resetCreate({
      customerId: customers[0]?.id || '',
      stageId: columns[0]?.id || '',
      title: '',
      value: 10000,
      probability: 50,
      expectedCloseDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
      notes: '',
    });
    setIsNewDealOpen(true);
  };

  const onCreateDeal = async (data: DealFormData) => {
    try {
      await createDeal.mutateAsync({
        customerId: data.customerId,
        stageId: data.stageId,
        title: data.title,
        value: data.value,
        probability: data.probability,
        expectedCloseDate: data.expectedCloseDate
          ? new Date(data.expectedCloseDate).toISOString()
          : undefined,
        notes: data.notes || undefined,
      });
      setIsNewDealOpen(false);
      resetCreate();
    } catch (err) {
      applyServerValidationErrors(err, setCreateError);
    }
  };

  const openEditModal = (deal: any) => {
    setEditingDeal(deal);
    resetEdit({
      title: deal.title || '',
      value: deal.value || 0,
      probability: deal.probability ?? 50,
      expectedCloseDate: deal.expectedCloseDate ? deal.expectedCloseDate.split('T')[0] : '',
      notes: deal.notes || '',
    });
  };

  const onUpdateDeal = async (data: DealUpdateFormData) => {
    if (!editingDeal) return;
    try {
      await updateDeal.mutateAsync({
        id: editingDeal.id,
        data: {
          title: data.title,
          value: data.value,
          probability: data.probability,
          expectedCloseDate: data.expectedCloseDate
            ? new Date(data.expectedCloseDate).toISOString()
            : null,
          notes: data.notes || null,
        },
      });
      setEditingDeal(null);
    } catch (err) {
      applyServerValidationErrors(err, setEditError);
    }
  };

  const openCloseModal = (deal: any, isWon: boolean) => {
    setClosingDeal({ id: deal.id, isWon, title: deal.title });
    resetClose({
      winLossReason: isWon
        ? 'Client accepted proposal & signed contract'
        : 'Budget constraints / Competitor selected',
    });
  };

  const onConfirmClose = async (data: CloseDealFormData) => {
    if (!closingDeal) return;
    try {
      await closeDeal.mutateAsync({
        id: closingDeal.id,
        isWon: closingDeal.isWon,
        winLossReason: data.winLossReason,
      });
      setClosingDeal(null);
    } catch (err) {
      applyServerValidationErrors(err, setCloseError);
    }
  };

  const handleDrop = async (targetStageId: string) => {
    if (!draggedDealId) return;
    const id = draggedDealId;
    setDraggedDealId(null);
    await updateStage.mutateAsync({ id, stageId: targetStageId });
  };

  const totalPipelineValue = columns.reduce(
    (acc: number, col: any) => acc + Number(col.totalValue || 0),
    0
  );
  const totalDealsCount = columns.reduce(
    (acc: number, col: any) => acc + (col.dealCount ?? col.deals?.length ?? 0),
    0
  );

  return (
    <div className="space-y-6 max-w-7xl mx-auto flex flex-col min-h-[calc(100vh-8rem)]">
      {/* Header */}
      <PageHeader
        title="Sales Pipeline Kanban"
        subtitle="Drag-and-drop or select stages to move opportunities and forecast revenue"
        badge={
          <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/60 tabular-nums">
            ${totalPipelineValue.toLocaleString()} ({totalDealsCount} Deals)
          </span>
        }
        actions={
          <Button
            size="sm"
            onClick={handleOpenNewDeal}
            leftIcon={<Plus className="w-3.5 h-3.5" />}
          >
            Add Opportunity
          </Button>
        }
      />

      {/* Kanban Board Container */}
      <div className="flex-1 overflow-x-auto pb-4">
        {isLoading ? (
          <div className="flex gap-4 min-w-[960px] h-full">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex-1 bg-slate-100/60 rounded-xl p-3 space-y-3">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-24 w-full rounded-lg" />
                <Skeleton className="h-24 w-full rounded-lg" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <ErrorState
            title="Unable to load sales pipeline"
            message={getErrorMessage(error, 'Failed to fetch pipeline stages and deals.')}
            onRetry={() => refetch()}
          />
        ) : (
          <div className="flex gap-4 min-w-[960px] items-start">
            {columns.map((column: any) => {
              const isStageTerminal = Boolean(column.isWon || column.isLost);
              return (
                <section
                  key={column.id}
                  aria-label={`${column.name} stage`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDrop(column.id)}
                  className="flex-1 min-w-[240px] max-w-[300px] bg-slate-100/70 border border-slate-200/80 rounded-xl flex flex-col"
                >
                  {/* Column Header */}
                  <div className="p-3 border-b border-slate-200/80 bg-white/70 rounded-t-xl flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          column.isWon
                            ? 'bg-emerald-500'
                            : column.isLost
                            ? 'bg-rose-500'
                            : 'bg-indigo-600'
                        }`}
                      />
                      <h3 className="text-xs font-bold text-slate-900 tracking-tight truncate">
                        {column.name}
                      </h3>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 shrink-0">
                        {column.deals?.length || 0}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-slate-700 shrink-0">
                      ${Number(column.totalValue || 0).toLocaleString()}
                    </span>
                  </div>

                  {/* Cards Container */}
                  <div className="p-2 space-y-2.5 overflow-y-auto min-h-[160px] max-h-[65vh]">
                    {column.deals?.map((deal: any) => {
                      const isClosed = Boolean(deal.closedAt || isStageTerminal);
                      return (
                        <article
                          key={deal.id}
                          draggable
                          onDragStart={() => setDraggedDealId(deal.id)}
                          className="p-3 bg-white rounded-lg border border-slate-200/90 shadow-xs hover:shadow-md transition-all cursor-grab active:cursor-grabbing space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-slate-900 leading-snug">
                              {deal.title}
                            </p>
                            <div className="flex items-center gap-1 shrink-0">
                              {!isClosed && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftTarget({
                                      targetType: 'DEAL',
                                      targetId: deal.id,
                                      label: deal.title,
                                    })
                                  }
                                  title="Draft Follow-up Email"
                                  aria-label={`Draft follow-up email for ${deal.title}`}
                                  className="p-1 text-slate-400 hover:text-indigo-600 rounded hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                  <Mail className="w-3 h-3" aria-hidden="true" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditModal(deal)}
                                title="Edit Deal"
                                aria-label={`Edit deal ${deal.title}`}
                                className="p-1 text-slate-400 hover:text-indigo-600 rounded hover:bg-slate-100 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-500"
                              >
                                <Pencil className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-indigo-600 font-bold">
                              ${Number(deal.value || 0).toLocaleString()}
                            </span>
                            <span className="text-slate-400 text-[10px] truncate max-w-[120px]">
                              {deal.customer?.companyName}
                            </span>
                          </div>

                          {!isClosed && dealProbMap.has(deal.id) && (() => {
                            const prob = dealProbMap.get(deal.id)!;
                            const tooltip = [
                              `Stage Baseline: ${prob.stageBaseline}% | Confidence: ${prob.confidence}`,
                              ...prob.positiveFactors.map((f) => `+ ${f.detail}`),
                              ...prob.negativeFactors.map((f) => `- ${f.detail}`),
                              prob.disclaimer,
                            ].join('\n');
                            return (
                              <div
                                title={tooltip}
                                className="flex items-center justify-between text-[10px] px-2 py-1 rounded bg-indigo-50/70 border border-indigo-100 text-indigo-700 cursor-help"
                              >
                                <span className="font-semibold">Est. Win: {prob.estimatedProbability}%</span>
                                <span className="text-indigo-500">{prob.confidence} conf.</span>
                              </div>
                            );
                          })()}

                          {/* Accessible Stage Selector */}
                          <div>
                            <label htmlFor={`stage-${deal.id}`} className="sr-only">
                              Move {deal.title} to stage
                            </label>
                            <select
                              id={`stage-${deal.id}`}
                              value={deal.stageId}
                              onChange={(e) => {
                                if (e.target.value !== deal.stageId) {
                                  updateStage.mutate({ id: deal.id, stageId: e.target.value });
                                }
                              }}
                              className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            >
                              {columns.map((col: any) => (
                                <option key={col.id} value={col.id}>
                                  Stage: {col.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          {/* Card Footer Actions */}
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px]">
                            <span className="text-slate-400">{deal.probability}% win prob</span>
                            {!isClosed && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openCloseModal(deal, true)}
                                  title="Mark as Won"
                                  aria-label={`Mark ${deal.title} as Won`}
                                  className="p-1 hover:bg-emerald-50 text-slate-400 hover:text-emerald-600 rounded transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openCloseModal(deal, false)}
                                  title="Mark as Lost"
                                  aria-label={`Mark ${deal.title} as Lost`}
                                  className="p-1 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded transition-colors focus:outline-none focus:ring-2 focus:ring-rose-500"
                                >
                                  <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {/* New Opportunity Modal */}
      <Modal
        isOpen={isNewDealOpen}
        onClose={() => setIsNewDealOpen(false)}
        title="Add Deal Opportunity"
      >
        <form onSubmit={handleCreateSubmit(onCreateDeal)} className="space-y-4" noValidate>
          <Input
            label="Deal Title"
            required
            placeholder="e.g. Acme Corp - Annual Enterprise License"
            {...registerCreate('title')}
            error={createErrors.title?.message}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Customer Account"
              required
              placeholder="Select customer"
              options={customers.map((c: any) => ({
                label: c.companyName,
                value: c.id,
              }))}
              {...registerCreate('customerId')}
              error={createErrors.customerId?.message}
            />
            <Select
              label="Initial Pipeline Stage"
              required
              placeholder="Select stage"
              options={columns.map((col: any) => ({
                label: col.name,
                value: col.id,
              }))}
              {...registerCreate('stageId')}
              error={createErrors.stageId?.message}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Deal Value ($)"
              type="number"
              step="0.01"
              required
              {...registerCreate('value')}
              error={createErrors.value?.message}
            />
            <Input
              label="Win Prob (%)"
              type="number"
              min="0"
              max="100"
              {...registerCreate('probability')}
              error={createErrors.probability?.message}
            />
            <DatePicker
              label="Expected Close"
              {...registerCreate('expectedCloseDate')}
              error={createErrors.expectedCloseDate?.message}
            />
          </div>

          <Textarea
            label="Deal Notes"
            placeholder="Key stakeholders, requirements, or risks..."
            {...registerCreate('notes')}
            error={createErrors.notes?.message}
          />

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setIsNewDealOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isCreating}>
              Create Deal
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Deal Modal */}
      <Modal
        isOpen={Boolean(editingDeal)}
        onClose={() => setEditingDeal(null)}
        title={`Edit Deal: ${editingDeal?.title || ''}`}
      >
        <form onSubmit={handleEditSubmit(onUpdateDeal)} className="space-y-4" noValidate>
          <Input
            label="Deal Title"
            required
            {...registerEdit('title')}
            error={editErrors.title?.message}
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input
              label="Deal Value ($)"
              type="number"
              step="0.01"
              required
              {...registerEdit('value')}
              error={editErrors.value?.message}
            />
            <Input
              label="Win Prob (%)"
              type="number"
              min="0"
              max="100"
              {...registerEdit('probability')}
              error={editErrors.probability?.message}
            />
            <DatePicker
              label="Expected Close"
              {...registerEdit('expectedCloseDate')}
              error={editErrors.expectedCloseDate?.message}
            />
          </div>
          <Textarea label="Deal Notes" {...registerEdit('notes')} error={editErrors.notes?.message} />
          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setEditingDeal(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isUpdating}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Close Deal Modal */}
      <Modal
        isOpen={Boolean(closingDeal)}
        onClose={() => setClosingDeal(null)}
        title={`Close Opportunity: ${closingDeal?.title || ''}`}
      >
        <form onSubmit={handleCloseSubmit(onConfirmClose)} className="space-y-4" noValidate>
          <p className="text-xs text-slate-600">
            Marking this deal as{' '}
            <strong className={closingDeal?.isWon ? 'text-emerald-600' : 'text-rose-600'}>
              {closingDeal?.isWon ? 'Won' : 'Lost'}
            </strong>{' '}
            will lock its pipeline stage and update organization analytics and rep quotas.
          </p>

          <Input
            label="Win / Loss Reason"
            required
            placeholder="Reason for win/loss decision..."
            {...registerClose('winLossReason')}
            error={closeErrors.winLossReason?.message}
          />

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setClosingDeal(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={closingDeal?.isWon ? 'primary' : 'danger'}
              isLoading={isClosing}
            >
              {closingDeal?.isWon ? 'Confirm Won Deal' : 'Confirm Lost Deal'}
            </Button>
          </div>
        </form>
      </Modal>

      <FollowUpDraftModal target={draftTarget} onClose={() => setDraftTarget(null)} />
    </div>
  );
};
