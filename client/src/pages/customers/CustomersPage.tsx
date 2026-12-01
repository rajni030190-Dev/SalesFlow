import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Globe, MapPin, Pencil, UserPlus } from 'lucide-react';
import { useCustomers, useCustomer, useCustomerMutations } from '../../hooks/useCustomers';
import {
  customerFormSchema,
  CustomerFormData,
  customerUpdateSchema,
  CustomerUpdateFormData,
  contactFormSchema,
  ContactFormData,
} from '../../schemas/customer.schema';
import { applyServerValidationErrors, getErrorMessage } from '../../lib/errors';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { DataTable, Column } from '../../components/ui/DataTable';
import { Pagination } from '../../components/ui/Pagination';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { ErrorState } from '../../components/ui/ErrorState';
import { CardSkeleton } from '../../components/ui/Skeleton';

export const CustomersPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [detailCustomerId, setDetailCustomerId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<any>(null);
  const [isAddContactOpen, setIsAddContactOpen] = useState(false);

  const { data, isLoading, isError, error, refetch } = useCustomers({
    page,
    limit: 15,
    search: search || undefined,
  });

  const {
    data: selectedCustomer,
    isLoading: isLoadingDetail,
    isError: isDetailError,
    error: detailError,
    refetch: refetchDetail,
  } = useCustomer(detailCustomerId);

  const { createCustomer, updateCustomer, addContact } = useCustomerMutations();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormData>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      companyName: '',
      website: '',
      industry: '',
      city: '',
      country: 'United States',
      contactFirstName: '',
      contactLastName: '',
      contactEmail: '',
      contactPhone: '',
      contactJobTitle: '',
    },
  });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    setError: setEditError,
    formState: { errors: editErrors, isSubmitting: isUpdating },
  } = useForm<CustomerUpdateFormData>({
    resolver: zodResolver(customerUpdateSchema),
  });

  const {
    register: registerContact,
    handleSubmit: handleContactSubmit,
    reset: resetContact,
    setError: setContactError,
    formState: { errors: contactErrors, isSubmitting: isAddingContact },
  } = useForm<ContactFormData>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      jobTitle: '',
      isPrimary: false,
    },
  });

  const onCreateCustomer = async (formData: CustomerFormData) => {
    try {
      await createCustomer.mutateAsync({
        companyName: formData.companyName,
        website: formData.website || undefined,
        industry: formData.industry || undefined,
        addressLine: formData.addressLine || undefined,
        city: formData.city || undefined,
        state: formData.state || undefined,
        country: formData.country || undefined,
        postalCode: formData.postalCode || undefined,
        primaryContact: {
          firstName: formData.contactFirstName,
          lastName: formData.contactLastName,
          email: formData.contactEmail,
          phone: formData.contactPhone || undefined,
          jobTitle: formData.contactJobTitle || undefined,
        },
      });
      setIsCreateOpen(false);
      reset();
    } catch (err) {
      applyServerValidationErrors(err, setError);
    }
  };

  const openEditModal = (customer: any) => {
    setEditingCustomer(customer);
    resetEdit({
      companyName: customer.companyName || '',
      website: customer.website || '',
      industry: customer.industry || '',
      addressLine: customer.addressLine || '',
      city: customer.city || '',
      state: customer.state || '',
      country: customer.country || '',
      postalCode: customer.postalCode || '',
    });
  };

  const onUpdateCustomer = async (formData: CustomerUpdateFormData) => {
    if (!editingCustomer) return;
    try {
      await updateCustomer.mutateAsync({
        id: editingCustomer.id,
        data: {
          companyName: formData.companyName,
          website: formData.website || null,
          industry: formData.industry || null,
          addressLine: formData.addressLine || null,
          city: formData.city || null,
          state: formData.state || null,
          country: formData.country || null,
          postalCode: formData.postalCode || null,
        },
      });
      setEditingCustomer(null);
    } catch (err) {
      applyServerValidationErrors(err, setEditError);
    }
  };

  const onAddContact = async (formData: ContactFormData) => {
    if (!detailCustomerId) return;
    try {
      await addContact.mutateAsync({
        customerId: detailCustomerId,
        contactData: {
          firstName: formData.firstName,
          lastName: formData.lastName,
          email: formData.email,
          phone: formData.phone || undefined,
          jobTitle: formData.jobTitle || undefined,
          isPrimary: formData.isPrimary,
        },
      });
      setIsAddContactOpen(false);
      resetContact();
    } catch (err) {
      applyServerValidationErrors(err, setContactError);
    }
  };

  const columns: Column<any>[] = [
    {
      header: 'Company Name',
      cell: (row) => (
        <div>
          <p className="font-bold text-slate-900">{row.companyName}</p>
          {row.website && (
            <a
              href={row.website.startsWith('http') ? row.website : `https://${row.website}`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-[10px] text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 mt-0.5"
            >
              <Globe className="w-2.5 h-2.5" aria-hidden="true" />
              {row.website}
            </a>
          )}
        </div>
      ),
    },
    {
      header: 'Industry',
      cell: (row) => (
        <span className="font-medium text-slate-700">{row.industry || 'General Business'}</span>
      ),
    },
    {
      header: 'Location',
      cell: (row) => (
        <div className="flex items-center gap-1 text-slate-600">
          <MapPin className="w-3 h-3 text-slate-400" aria-hidden="true" />
          <span>{[row.city, row.country].filter(Boolean).join(', ') || 'Global'}</span>
        </div>
      ),
    },
    {
      header: 'Contacts',
      cell: (row) => (
        <Badge variant="primary" size="sm">
          {row._count?.contacts || row.contacts?.length || 0} Contacts
        </Badge>
      ),
    },
    {
      header: 'Deals',
      cell: (row) => (
        <span className="font-semibold text-slate-700">
          {row._count?.deals || 0} Deals
        </span>
      ),
    },
    {
      header: 'Actions',
      headerClassName: 'text-right',
      className: 'text-right',
      cell: (row) => (
        <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openEditModal(row)}
            className="h-7 text-[11px] px-2"
            aria-label={`Edit ${row.companyName}`}
          >
            <Pencil className="w-3 h-3 mr-1" aria-hidden="true" />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDetailCustomerId(row.id)}
            className="h-7 text-[11px] px-2.5"
          >
            View Profile
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">Customer Accounts</h2>
          <p className="text-xs text-slate-500 mt-1">
            Maintain 360-degree company profiles, verified contacts, and contractual agreements
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            reset();
            setIsCreateOpen(true);
          }}
          leftIcon={<Plus className="w-3.5 h-3.5" />}
        >
          Add Customer
        </Button>
      </div>

      <SearchFilterBar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search customers by company name, city, or industry..."
        hasActiveFilters={Boolean(search)}
        onResetFilters={() => {
          setSearch('');
          setPage(1);
        }}
      />

      <div className="space-y-0">
        <DataTable
          columns={columns}
          data={data?.customers || []}
          isLoading={isLoading}
          isError={isError}
          errorMessage={getErrorMessage(error, 'Failed to load customer accounts.')}
          onRetry={() => refetch()}
          keyExtractor={(row) => row.id}
          onRowClick={(row) => setDetailCustomerId(row.id)}
          ariaLabel="Customer accounts table"
          emptyTitle="No customer accounts found"
          emptyDescription="Create your first customer company profile to manage accounts and contacts."
          emptyAction={
            <Button size="sm" onClick={() => setIsCreateOpen(true)}>
              Add Customer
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

      {/* Create Customer Modal */}
      <Modal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create Customer Organization"
      >
        <form onSubmit={handleSubmit(onCreateCustomer)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Company Name"
              required
              {...register('companyName')}
              error={errors.companyName?.message}
            />
            <Input
              label="Website"
              placeholder="acme.com"
              {...register('website')}
              error={errors.website?.message}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Industry"
              placeholder="Technology, Logistics..."
              {...register('industry')}
              error={errors.industry?.message}
            />
            <Input label="City" {...register('city')} error={errors.city?.message} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="State" {...register('state')} error={errors.state?.message} />
            <Input label="Country" {...register('country')} error={errors.country?.message} />
          </div>

          <div className="pt-2 border-t border-slate-100">
            <p className="text-xs font-bold text-slate-800 mb-2">Primary Contact Details</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="First Name"
                required
                {...register('contactFirstName')}
                error={errors.contactFirstName?.message}
              />
              <Input
                label="Last Name"
                required
                {...register('contactLastName')}
                error={errors.contactLastName?.message}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
              <Input
                label="Email"
                type="email"
                required
                {...register('contactEmail')}
                error={errors.contactEmail?.message}
              />
              <Input
                label="Phone"
                {...register('contactPhone')}
                error={errors.contactPhone?.message}
              />
            </div>
            <div className="mt-2">
              <Input
                label="Job Title"
                placeholder="CTO, Procurement Dir."
                {...register('contactJobTitle')}
                error={errors.contactJobTitle?.message}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting}>
              Create Customer
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Customer Modal */}
      <Modal
        isOpen={Boolean(editingCustomer)}
        onClose={() => setEditingCustomer(null)}
        title={`Edit Customer: ${editingCustomer?.companyName || ''}`}
      >
        <form onSubmit={handleEditSubmit(onUpdateCustomer)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Company Name"
              required
              {...registerEdit('companyName')}
              error={editErrors.companyName?.message}
            />
            <Input
              label="Website"
              {...registerEdit('website')}
              error={editErrors.website?.message}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Industry"
              {...registerEdit('industry')}
              error={editErrors.industry?.message}
            />
            <Input
              label="Address"
              {...registerEdit('addressLine')}
              error={editErrors.addressLine?.message}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input label="City" {...registerEdit('city')} error={editErrors.city?.message} />
            <Input label="State" {...registerEdit('state')} error={editErrors.state?.message} />
            <Input label="Country" {...registerEdit('country')} error={editErrors.country?.message} />
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
            <Button variant="ghost" type="button" onClick={() => setEditingCustomer(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isUpdating}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Customer Detail Drawer Modal */}
      <Modal
        isOpen={Boolean(detailCustomerId)}
        onClose={() => {
          setDetailCustomerId(null);
          setIsAddContactOpen(false);
        }}
        title={
          selectedCustomer
            ? `Company Profile: ${selectedCustomer.companyName}`
            : 'Company Profile'
        }
        maxWidth="2xl"
      >
        {isLoadingDetail ? (
          <CardSkeleton />
        ) : isDetailError ? (
          <ErrorState
            compact
            message={getErrorMessage(detailError, 'Failed to load customer details.')}
            onRetry={() => refetchDetail()}
          />
        ) : selectedCustomer ? (
          <div className="space-y-5">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-slate-400">Industry</p>
                <p className="font-bold text-slate-800 mt-0.5">
                  {selectedCustomer.industry || 'Not specified'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Headquarters</p>
                <p className="font-bold text-slate-800 mt-0.5">
                  {[selectedCustomer.city, selectedCustomer.country].filter(Boolean).join(', ') ||
                    'Global'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Website</p>
                <p className="font-bold text-indigo-600 mt-0.5">
                  {selectedCustomer.website || 'None'}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Total Deals</p>
                <p className="font-bold text-slate-800 mt-0.5">
                  {selectedCustomer.deals?.length || 0} Deals
                </p>
              </div>
            </div>

            {/* Contacts Sub-table */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                  Associated Contacts ({selectedCustomer.contacts?.length || 0})
                </h4>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    resetContact();
                    setIsAddContactOpen((prev) => !prev);
                  }}
                  leftIcon={<UserPlus className="w-3.5 h-3.5" />}
                  className="h-7 text-xs"
                >
                  {isAddContactOpen ? 'Cancel' : 'Add Contact'}
                </Button>
              </div>

              {isAddContactOpen && (
                <form
                  onSubmit={handleContactSubmit(onAddContact)}
                  className="mb-3 p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/40 space-y-3"
                  noValidate
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Input
                      label="First Name"
                      required
                      {...registerContact('firstName')}
                      error={contactErrors.firstName?.message}
                    />
                    <Input
                      label="Last Name"
                      required
                      {...registerContact('lastName')}
                      error={contactErrors.lastName?.message}
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <Input
                      label="Email"
                      type="email"
                      required
                      {...registerContact('email')}
                      error={contactErrors.email?.message}
                    />
                    <Input
                      label="Phone"
                      {...registerContact('phone')}
                      error={contactErrors.phone?.message}
                    />
                    <Input
                      label="Job Title"
                      {...registerContact('jobTitle')}
                      error={contactErrors.jobTitle?.message}
                    />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" isLoading={isAddingContact}>
                      Save Contact
                    </Button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
                {!selectedCustomer.contacts || selectedCustomer.contacts.length === 0 ? (
                  <p className="p-4 text-center text-xs text-slate-400 bg-white">
                    No contacts added yet
                  </p>
                ) : (
                  selectedCustomer.contacts.map((c: any) => (
                    <div
                      key={c.id}
                      className="p-3 bg-white flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">
                          {c.firstName} {c.lastName}{' '}
                          {c.isPrimary && (
                            <Badge variant="success" size="sm" className="ml-1 text-[9px]">
                              Primary
                            </Badge>
                          )}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {c.designation || c.jobTitle || 'Contact'}
                        </p>
                      </div>
                      <div className="text-right text-slate-500">
                        <div>{c.email}</div>
                        <div className="text-[10px] text-slate-400">{c.phone || ''}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="outline" size="sm" onClick={() => setDetailCustomerId(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};
