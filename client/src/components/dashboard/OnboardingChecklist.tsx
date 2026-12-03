import React from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Circle, Database, Trash2, X, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useOnboardingStatus, useOrganizationMutations } from '../../hooks/useOrganization';
import { Button } from '../ui/Button';

export const OnboardingChecklist: React.FC = () => {
  const { hasRole } = useAuth();
  const isAdmin = hasRole(['SUPER_ADMIN', 'COMPANY_ADMIN']);
  const { data: onboarding } = useOnboardingStatus(true);
  const { loadSampleData, clearSampleData, dismissOnboarding } = useOrganizationMutations();

  if (!onboarding || onboarding.onboardingCompleted) {
    return null;
  }

  const steps = [
    {
      key: 'profile',
      label: 'Configure workspace profile & currency',
      done: Boolean(onboarding.steps?.profileConfigured),
      to: '/settings',
    },
    {
      key: 'team',
      label: 'Invite a teammate or sales manager',
      done: Boolean(onboarding.steps?.teamInvited),
      to: '/teams',
    },
    {
      key: 'crm',
      label: 'Add your first lead or load sample CRM data',
      done: Boolean(onboarding.steps?.leadAdded),
      to: '/leads',
    },
    {
      key: 'ai',
      label: 'Upload a playbook to AI Knowledge Base',
      done: Boolean(onboarding.steps?.aiDocUploaded),
      to: '/salesmind',
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  return (
    <section
      aria-label="Workspace setup checklist"
      className="rounded-2xl border border-indigo-200/80 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-bold text-slate-900">Workspace Setup Checklist</h3>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200/70">
              {completedCount}/{steps.length} complete
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Get your team and SalesMind AI copilot ready in minutes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && !onboarding.hasSampleData && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => loadSampleData.mutate()}
              isLoading={loadSampleData.isPending}
              leftIcon={<Database className="w-3.5 h-3.5 text-indigo-600" />}
            >
              Load Sample Data
            </Button>
          )}
          {isAdmin && onboarding.hasSampleData && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => clearSampleData.mutate()}
              isLoading={clearSampleData.isPending}
              leftIcon={<Trash2 className="w-3.5 h-3.5 text-rose-500" />}
            >
              Clear Sample Data
            </Button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => dismissOnboarding.mutate()}
              disabled={dismissOnboarding.isPending}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label="Dismiss setup checklist"
              title="Dismiss setup checklist"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-4">
        {steps.map((step) => (
          <Link
            key={step.key}
            to={step.to}
            className={`flex items-center justify-between gap-2 p-3 rounded-xl border text-xs transition-colors ${
              step.done
                ? 'bg-emerald-50/50 border-emerald-200/70 text-emerald-900'
                : 'bg-slate-50/70 border-slate-200/80 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/30'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {step.done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              )}
              <span className="font-medium truncate">{step.label}</span>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
};
