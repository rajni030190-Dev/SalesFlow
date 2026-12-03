import React, { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Save, Users, Briefcase, UserPlus, ShieldCheck } from 'lucide-react';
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
import { PageHeader } from '../../components/ui/PageHeader';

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
      timezone: 'UTC',
      logoUrl: '',
    },
  });

  useEffect(() => {
    if (org) {
      reset({
        name: org.name || '',
        currency: org.currency || 'USD',
        timezone: org.timezone || 'UTC',
        logoUrl: org.logoUrl || '',
      });
    }
  }, [org, reset]);

  const onSubmit = async (data: OrganizationSettingsFormData) => {
    try {
      await updateOrganization.mutateAsync({
        name: data.name,
        currency: data.currency,
        timezone: data.timezone,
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
      <PageHeader
        title="Organization Settings"
        subtitle="Manage tenant identity, base currency preferences, and workspace telemetry"
        actions={
          <Badge variant="primary" size="md">
            {org.billingTier || 'ENTERPRISE'} TIER
          </Badge>
        }
      />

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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Timezone"
              options={[
                { label: 'UTC (Coordinated Universal Time)', value: 'UTC' },
                { label: 'America/New_York (EST/EDT)', value: 'America/New_York' },
                { label: 'America/Los_Angeles (PST/PDT)', value: 'America/Los_Angeles' },
                { label: 'Europe/London (GMT/BST)', value: 'Europe/London' },
                { label: 'Asia/Kolkata (IST)', value: 'Asia/Kolkata' },
                { label: 'Asia/Singapore (SGT)', value: 'Asia/Singapore' },
              ]}
              {...register('timezone')}
              error={errors.timezone?.message}
            />
            <Input
              label="Brand Logo URL"
              placeholder="https://example.com/logo.png"
              helperText="Optional HTTPS URL for organization branding"
              {...register('logoUrl')}
              error={errors.logoUrl?.message}
            />
          </div>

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

      {/* Plan & Entitlements */}
      {org.entitlements && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">Plan &amp; Workspace Entitlements</h3>
            </div>
            <Badge variant="success" size="sm">
              {org.subscriptionStatus || 'ACTIVE'}
            </Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <p className="text-slate-500">Current Tier</p>
              <p className="text-sm font-bold text-slate-900 mt-1">{org.entitlements.displayName}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <p className="text-slate-500">Seat Usage</p>
              <p className="text-sm font-bold text-slate-900 mt-1">
                {org._count?.users ?? 0} / {org.entitlements.maxUsers}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <p className="text-slate-500">Knowledge Docs</p>
              <p className="text-sm font-bold text-slate-900 mt-1">
                {org._count?.documents ?? 0} / {org.entitlements.maxDocuments}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
              <p className="text-slate-500">AI Daily Quota</p>
              <p className="text-sm font-bold text-slate-900 mt-1">
                {org.entitlements.aiDailyUserLimit}/user · {org.entitlements.aiDailyOrgLimit}/org
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
