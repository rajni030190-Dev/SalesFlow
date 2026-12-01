import React, { useState, useMemo } from 'react';
import { useForm, useFieldArray, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2, CheckCircle, Eye, Printer, Send } from 'lucide-react';
import {
  useQuotations,
  useQuotation,
  useProducts,
  useQuotationMutations,
} from '../../hooks/useQuotations';
import { useCustomers } from '../../hooks/useCustomers';
import { quotationFormSchema, QuotationFormData } from '../../schemas/quotation.schema';
import { applyServerValidationErrors, getErrorMessage } from '../../lib/errors';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Textarea } from '../../components/ui/Textarea';
import { DatePicker } from '../../components/ui/DatePicker';
import { DataTable, Column } from '../../components/ui/DataTable';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/ErrorState';

const getDefaultExpiryDate = () => {
  const exp = new Date();
  exp.setDate(exp.getDate() + 30);
  return exp.toISOString().split('T')[0];
};

export const QuotationsPage: React.FC = () => {
  const { hasRole } = useAuth();
  const canApprove = hasRole(['SUPER_ADMIN', 'COMPANY_ADMIN', 'SALES_MANAGER']);

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [previewQuotationId, setPreviewQuotationId] = useState<string | null>(null);

  const { data: quotations = [], isLoading, isError, error, refetch } = useQuotations({
    status: statusFilter || undefined,
  });
  const {
    data: previewQuotation,
    isLoading: isLoadingPreview,
    isError: isPreviewError,
    error: previewError,
    refetch: refetchPreview,
  } = useQuotation(previewQuotationId);
  const { data: products = [] } = useProducts();
  const { data: customerData } = useCustomers({ limit: 100 });
  const customers = customerData?.customers || [];

  const { createQuotation, updateStatus } = useQuotationMutations();

  const filteredQuotations = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return quotations;
    return quotations.filter((row: any) =>
      `${row.quotationNumber || ''} ${row.customer?.companyName || ''}`.toLowerCase().includes(q)
    );
  }, [quotations, search]);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<QuotationFormData>({
    resolver: zodResolver(quotationFormSchema),
    defaultValues: {
      customerId: '',
      dealId: '',
      expiryDate: getDefaultExpiryDate(),
      notes: 'Includes dedicated solution onboarding and SLA warranty.',
      terms: 'Net 30 days from acceptance.',
      items: [
        {
          productId: '',
          description: '',
          quantity: 1,
          unitPrice: 0,
          discountPercentage: 0,
          taxRate: 8.5,
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  });

  const watchedItems = useWatch({ control, name: 'items' });

  const { calculatedSubtotal, calculatedDiscount, calculatedTax, calculatedTotal } = useMemo(() => {
    let subtotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;

    for (const item of watchedItems || []) {
      const qty = Number(item.quantity) || 0;
      const price = Number(item.unitPrice) || 0;
      const discPct = Number(item.discountPercentage) || 0;
      const taxRate = Number(item.taxRate) || 0;

      const lineBase = qty * price;
      const lineDisc = lineBase * (discPct / 100);
      const lineNet = lineBase - lineDisc;
      const lineTax = lineNet * (taxRate / 100);

      subtotal += lineBase;
      discountTotal += lineDisc;
      taxTotal += lineTax;
    }

    return {
      calculatedSubtotal: subtotal,
      calculatedDiscount: discountTotal,
      calculatedTax: taxTotal,
      calculatedTotal: subtotal - discountTotal + taxTotal,
    };
  }, [watchedItems]);

  const handleProductSelect = (index: number, prodId: string) => {
    setValue(`items.${index}.productId`, prodId);
    const prod = products.find((p: any) => p.id === prodId);
    if (prod) {
      setValue(`items.${index}.description`, prod.name, { shouldValidate: true });
      setValue(`items.${index}.unitPrice`, prod.unitPrice, { shouldValidate: true });
      setValue(`items.${index}.taxRate`, prod.taxRate, { shouldValidate: true });
    }
  };

  const handleOpenCreate = () => {
    reset({
      customerId: customers[0]?.id || '',
      dealId: '',
      expiryDate: getDefaultExpiryDate(),
      notes: 'Includes dedicated solution onboarding and SLA warranty.',
      terms: 'Net 30 days from acceptance.',
      items: [
        {
          productId: '',
          description: '',
          quantity: 1,
          unitPrice: 0,
          discountPercentage: 0,
          taxRate: 8.5,
        },
      ],
    });
    setIsCreateOpen(true);
  };

  const onCreateQuotation = async (formData: QuotationFormData) => {
    try {
      await createQuotation.mutateAsync({
        customerId: formData.customerId,
        dealId: formData.dealId || undefined,
        expiryDate: new Date(formData.expiryDate).toISOString(),
        notes: formData.notes || undefined,
        terms: formData.terms || undefined,
        items: formData.items.map((item) => ({
          productId: item.productId || undefined,
          description: item.description,
          quantity: Number(item.quantity) || 1,
          unitPrice: Number(item.unitPrice) || 0,
          discountPercentage: Number(item.discountPercentage) || 0,
          taxRate: Number(item.taxRate) || 0,
        })),
      });
      setIsCreateOpen(false);
    } catch (err) {
      applyServerValidationErrors(err, setError);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'DRAFT':
        return <Badge variant="neutral">Draft</Badge>;
      case 'SENT':
        return <Badge variant="primary">Sent</Badge>;
      case 'ACCEPTED':
        return <Badge variant="success">Accepted</Badge>;
      case 'REJECTED':
        return <Badge variant="danger">Rejected</Badge>;
      default:
        return <Badge variant="warning">{status}</Badge>;
    }
  };

  const columns: Column<any>[] = [
    {
      header: 'Quote # & Customer',
      cell: (row) => (
        <div>
          <p className="font-bold text-slate-900">{row.quotationNumber}</p>
          <p className="text-[10px] text-slate-500 font-medium">{row.customer?.companyName}</p>
        </div>
      ),
    },
    {
      header: 'Items Count',
      cell: (row) => (
        <span className="text-slate-600 font-semibold">
          {row._count?.items ?? row.items?.length ?? 0} Line Items
        </span>
      ),
    },
    {
      header: 'Grand Total',
      cell: (row) => (
        <span className="font-bold text-indigo-600 text-sm">
          ${Number(row.grandTotal || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      header: 'Expiry Date',
      cell: (row) => (
        <span className="text-slate-500 text-xs">
          {row.expiryDate ? new Date(row.expiryDate).toLocaleDateString() : '—'}
        </span>
      ),
    },
    {
      header: 'Status',
      cell: (row) => getStatusBadge(row.status),
    },
    {
      header: 'Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPreviewQuotationId(row.id)}
            className="h-7 text-[11px] px-2"
          >
            <Eye className="w-3 h-3 mr-1" aria-hidden="true" />
            View
          </Button>

          {row.status === 'DRAFT' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => updateStatus.mutate({ id: row.id, status: 'SENT' })}
              className="h-7 text-[11px] px-2"
            >
              <Send className="w-3 h-3 mr-1" aria-hidden="true" />
              Send
            </Button>
          )}

          {canApprove && row.status !== 'ACCEPTED' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => updateStatus.mutate({ id: row.id, status: 'ACCEPTED' })}
              className="h-7 text-[11px] px-2 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
            >
              <CheckCircle className="w-3 h-3 mr-1" aria-hidden="true" />
              Accept
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Quotations & Pricing</h2>
          <p className="text-xs text-slate-500 mt-1">
            Generate formal commercial pricing proposals with itemized taxes, discounts, and banker&apos;s rounding
          </p>
        </div>
        <Button
          size="sm"
          onClick={handleOpenCreate}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          Create Quotation
        </Button>
      </div>

      <SearchFilterBar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by quote number or customer..."
        filters={[
          {
            id: 'status',
            label: 'Status',
            value: statusFilter,
            options: [
              { label: 'Draft', value: 'DRAFT' },
              { label: 'Sent', value: 'SENT' },
              { label: 'Accepted', value: 'ACCEPTED' },
              { label: 'Rejected', value: 'REJECTED' },
              { label: 'Expired', value: 'EXPIRED' },
            ],
            onChange: setStatusFilter,
          },
        ]}
        hasActiveFilters={Boolean(search || statusFilter)}
        onResetFilters={() => {
          setSearch('');
          setStatusFilter('');
        }}
      />

      <DataTable
        columns={columns}
        data={filteredQuotations}
        isLoading={isLoading}
        isError={isError}
        errorMessage={getErrorMessage(error, 'Failed to fetch quotations.')}
        onRetry={() => refetch()}
        keyExtractor={(row) => row.id}
        ariaLabel="Quotations table"
        emptyTitle="No commercial quotations generated"
        emptyDescription="Create your first price quotation with automated Banker's rounding calculations."
        emptyAction={
          <Button size="sm" onClick={handleOpenCreate}>
            Create Quotation
          </Button>
        }
      />

      {/* Create Quotation Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Generate Commercial Quotation"
        maxWidth="2xl"
      >
        <form onSubmit={handleSubmit(onCreateQuotation)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Target Customer"
              required
              placeholder="Select customer"
              options={customers.map((c: any) => ({
                label: c.companyName,
                value: c.id,
              }))}
              {...register('customerId')}
              error={errors.customerId?.message}
            />
            <DatePicker
              label="Expiry Date"
              required
              {...register('expiryDate')}
              error={errors.expiryDate?.message}
            />
          </div>

          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-bold text-slate-900">Line Items & Pricing</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  append({
                    productId: '',
                    description: '',
                    quantity: 1,
                    unitPrice: 0,
                    discountPercentage: 0,
                    taxRate: 8.5,
                  })
                }
                className="h-7 text-xs"
              >
                <Plus className="w-3 h-3 mr-1" aria-hidden="true" /> Add Item
              </Button>
            </div>

            {errors.items?.root?.message && (
              <p role="alert" className="text-xs text-rose-600 mb-2">
                {errors.items.root.message}
              </p>
            )}

            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {fields.map((field, idx) => (
                <div
                  key={field.id}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Select
                      aria-label={`Catalog product for item ${idx + 1}`}
                      placeholder="Catalog Product (optional)"
                      options={products.map((p: any) => ({
                        label: `${p.name} ($${p.unitPrice})`,
                        value: p.id,
                      }))}
                      value={watchedItems?.[idx]?.productId || ''}
                      onChange={(e) => handleProductSelect(idx, e.target.value)}
                      className="h-8 text-xs py-1"
                    />

                    <Input
                      placeholder="Item description"
                      aria-label={`Description for item ${idx + 1}`}
                      {...register(`items.${idx}.description`)}
                      error={errors.items?.[idx]?.description?.message}
                      className="h-8 text-xs py-1"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-start">
                    <Input
                      label="Qty"
                      type="number"
                      min="1"
                      {...register(`items.${idx}.quantity`)}
                      error={errors.items?.[idx]?.quantity?.message}
                      className="h-8 text-xs py-1"
                    />
                    <Input
                      label="Unit Price ($)"
                      type="number"
                      step="0.01"
                      {...register(`items.${idx}.unitPrice`)}
                      error={errors.items?.[idx]?.unitPrice?.message}
                      className="h-8 text-xs py-1"
                    />
                    <Input
                      label="Discount %"
                      type="number"
                      min="0"
                      max="100"
                      {...register(`items.${idx}.discountPercentage`)}
                      error={errors.items?.[idx]?.discountPercentage?.message}
                      className="h-8 text-xs py-1"
                    />
                    <div className="flex items-end gap-1">
                      <Input
                        label="Tax %"
                        type="number"
                        step="0.1"
                        {...register(`items.${idx}.taxRate`)}
                        error={errors.items?.[idx]?.taxRate?.message}
                        className="h-8 text-xs py-1"
                      />
                      {fields.length > 1 && (
                        <button
                          type="button"
                          onClick={() => remove(idx)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded mb-0.5 focus:outline-none focus:ring-2 focus:ring-rose-500"
                          aria-label={`Remove line item ${idx + 1}`}
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Textarea label="Notes" rows={2} {...register('notes')} />
            <Textarea label="Payment Terms" rows={2} {...register('terms')} />
          </div>

          {/* Totals Summary */}
          <div className="p-3 bg-slate-100 rounded-lg space-y-1 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal:</span>
              <span>${calculatedSubtotal.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Discounts:</span>
              <span>-${calculatedDiscount.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Taxes:</span>
              <span>${calculatedTax.toFixed(2)}</span>
            </div>
            <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-1 text-sm">
              <span>Estimated Grand Total:</span>
              <span className="text-indigo-600">${calculatedTotal.toFixed(2)}</span>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" type="button" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              Issue Quotation
            </Button>
          </div>
        </form>
      </Modal>

      {/* Preview Quotation Modal */}
      <Modal
        isOpen={Boolean(previewQuotationId)}
        onClose={() => setPreviewQuotationId(null)}
        title={
          previewQuotation
            ? `Quotation: ${previewQuotation.quotationNumber}`
            : 'Quotation Details'
        }
        maxWidth="xl"
      >
        {isLoadingPreview ? (
          <CardSkeleton />
        ) : isPreviewError ? (
          <ErrorState
            compact
            message={getErrorMessage(previewError, 'Failed to load quotation details.')}
            onRetry={() => refetchPreview()}
          />
        ) : previewQuotation ? (
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-slate-50 rounded-lg flex justify-between items-center">
              <div>
                <p className="font-bold text-slate-900">{previewQuotation.customer?.companyName}</p>
                <p className="text-slate-500">
                  Expires: {new Date(previewQuotation.expiryDate).toLocaleDateString()}
                </p>
              </div>
              <div>{getStatusBadge(previewQuotation.status)}</div>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
              {previewQuotation.items?.map((item: any) => (
                <div key={item.id} className="p-2.5 flex justify-between items-center bg-white">
                  <div>
                    <p className="font-bold text-slate-900">{item.description}</p>
                    <p className="text-[10px] text-slate-400">
                      {item.quantity} units @ ${Number(item.unitPrice || 0).toFixed(2)} (
                      {item.discountPercentage}% disc, {item.taxRate}% tax)
                    </p>
                  </div>
                  <span className="font-bold text-slate-800">
                    ${Number(item.lineTotal || 0).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>

            <div className="p-3 bg-slate-100 rounded-lg space-y-1 font-semibold text-right">
              <div>Subtotal: ${Number(previewQuotation.subtotal || 0).toFixed(2)}</div>
              <div>Discounts: -${Number(previewQuotation.discountTotal || 0).toFixed(2)}</div>
              <div>Taxes: ${Number(previewQuotation.taxTotal || 0).toFixed(2)}</div>
              <div className="text-indigo-600 text-sm font-bold border-t border-slate-200 pt-1">
                Grand Total: ${Number(previewQuotation.grandTotal || 0).toFixed(2)}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.print()}
                leftIcon={<Printer className="w-3.5 h-3.5" />}
              >
                Print
              </Button>
              <Button size="sm" onClick={() => setPreviewQuotationId(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
