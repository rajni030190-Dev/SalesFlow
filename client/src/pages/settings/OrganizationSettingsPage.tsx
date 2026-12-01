import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Save, Users, Briefcase, UserPlus } from 'lucide-react';
import { useCurrentOrganization, useOrganizationMutations } from '../../hooks/useOrganization';
import {
  organizationSettingsSchema,
  OrganizationSettingsFormData,
} from '../../schemas/organization.schema';
import { applyServerValidationErrors, getErrorMessage } from '../../lib/errors';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Badge } from '../../components/ui/Badge';
import { CardSkeleton } from '../../components/ui/Skeleton';
import { ErrorState } from '../../components/ui/ErrorState';

export const OrganizationSettingsPage: React.FC = () => {
  const { data: org, isLoading, isError, error, refetch } = useCurrentOrganization();
  const { updateOrganization } = useOrganizationMutations();

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<OrganizationSettingsFormData>({
    resolver: zodResolver(organizationSettingsSchema),
    defaultValues: {
      name: '',
      currency: 'USD',
      logoUrl: '',
    },
  });

  useEffect(() => {
    if (org) {
      reset({
        name: org.name || '',
        currency: org.currency || 'USD',
        logoUrl: org.logoUrl || '',
      });
    }
  }, [org, reset]);

  const onSubmit = async (data: OrganizationSettingsFormData) => {
    try {
      await updateOrganization.mutateAsync({
        name: data.name,
        currency: data.currency,
        logoUrl: data.logoUrl ? data.logoUrl : null,
      });
    } catch (err) {
      applyServerValidationErrors(err, setError);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (isError || !org) {
    return (
      <div className="max-w-4xl mx-auto">
        <ErrorState
          title="Unable to load organization settings"
          message={getErrorMessage(error, 'Failed to fetch current organization profile.')}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight">
            Organization Settings
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Manage tenant identity, base currency preferences, and workspace telemetry
          </p>
        </div>
        <Badge variant="primary" size="md">
          {org.billingTier || 'ENTERPRISE'} TIER
        </Badge>
      </div>

      {/* Tenant Resource Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Users className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
            <span>Team Members</span>
          </div>
          <p className="text-xl font-bold text-slate-900 mt-1">{org._count?.users ?? 0}</p>
        </div>
        <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <UserPlus className="w-3.5 h-3.5 text-sky-600" aria-hidden="true" />
            <span>Total Leads</span>
          </div>
          <p className="text-xl font-bold text-slate-900 mt-1">{org._count?.leads ?? 0}</p>
        </div>
        <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Building2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            <span>Customers</span>
          </div>
          <p className="text-xl font-bold text-slate-900 mt-1">{org._count?.customers ?? 0}</p>
        </div>
        <div className="p-4 rounded-xl bg-white border border-slate-200/80 shadow-xs">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Briefcase className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
            <span>Deals</span>
          </div>
          <p className="text-xl font-bold text-slate-900 mt-1">{org._count?.deals ?? 0}</p>
        </div>
      </div>

      {/* Settings Form */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
        <h3 className="text-sm font-bold text-slate-900 mb-4">Workspace Profile</h3>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Organization Name"
              required
              {...register('name')}
              error={errors.name?.message}
            />
            <Select
              label="Default Currency"
              options={[
                { label: 'USD - US Dollar', value: 'USD' },
                { label: 'EUR - Euro', value: 'EUR' },
                { label: 'GBP - British Pound', value: 'GBP' },
                { label: 'INR - Indian Rupee', value: 'INR' },
                { label: 'CAD - Canadian Dollar', value: 'CAD' },
                { label: 'AUD - Australian Dollar', value: 'AUD' },
              ]}
              {...register('currency')}
              error={errors.currency?.message}
            />
          </div>

          <Input
            label="Brand Logo URL"
            placeholder="https://example.com/logo.png"
            helperText="Optional HTTPS URL for organization branding"
            {...register('logoUrl')}
            error={errors.logoUrl?.message}
          />

          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <p className="text-xs text-slate-400">
              Tenant Slug: <code className="text-slate-600 font-mono">{org.slug}</code>
            </p>
            <Button
              type="submit"
              isLoading={isSubmitting}
              disabled={!isDirty}
              leftIcon={<Save className="w-4 h-4" />}
            >
              Save Organization Settings
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
