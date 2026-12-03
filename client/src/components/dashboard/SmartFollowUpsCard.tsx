import React, { useState } from 'react';
import { BellRing, Mail, X, Calendar, Sparkles } from 'lucide-react';
import {
  useDismissRecommendation,
  useRecommendedActions,
  useSmartFollowUps,
} from '../../hooks/useSalesMindAI';
import { FollowUpDraftModal, FollowUpTarget } from '../ai/FollowUpDraftModal';

export const SmartFollowUpsCard: React.FC = () => {
  const { data: followUps = [], isLoading: fuLoading } = useSmartFollowUps();
  const { data: recommendations = [], isLoading: recLoading } = useRecommendedActions();
  const dismissMutation = useDismissRecommendation();

  const [draftTarget, setDraftTarget] = useState<FollowUpTarget | null>(null);
  const [activeTab, setActiveTab] = useState<'actions' | 'followups'>('actions');

  const isLoading = fuLoading || recLoading;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <BellRing className="w-4 h-4 text-indigo-600" aria-hidden="true" />
            AI Sales Assistant — Follow-ups &amp; Next Actions
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Deterministic workspace recommendations (0 AI quota) with one-click AI email drafting.
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('actions')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              activeTab === 'actions'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Next Actions ({recommendations.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('followups')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors ${
              activeTab === 'followups'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Lead Follow-ups ({followUps.length})
          </button>
        </div>
      </div>

      {isLoading ? (
        <p className="text-xs text-slate-400 py-6 text-center">Analyzing follow-ups &amp; next actions...</p>
      ) : activeTab === 'actions' ? (
        recommendations.length === 0 ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            All caught up! No pending recommended actions right now.
          </p>
        ) : (
          <div className="space-y-2.5">
            {recommendations.slice(0, 5).map((rec) => (
              <div
                key={rec.actionKey}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/80 border border-slate-200/80"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        rec.priority === 'HIGH'
                          ? 'bg-rose-50 text-rose-700 border border-rose-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {rec.priority}
                    </span>
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {rec.actionTitle}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    <span className="font-medium text-slate-800">{rec.entityName}</span> ({rec.subtitle}) · {rec.reasoning}
                  </p>
                  <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <Calendar className="w-3 h-3" aria-hidden="true" />
                    Suggested date: {rec.suggestedDate}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftTarget({
                        targetType: rec.entityType,
                        targetId: rec.entityId,
                        label: rec.entityName,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                    Draft Email
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      dismissMutation.mutate({
                        actionKey: rec.actionKey,
                        entityType: rec.entityType,
                        entityId: rec.entityId,
                      })
                    }
                    disabled={dismissMutation.isPending}
                    aria-label={`Dismiss recommendation for ${rec.entityName}`}
                    title="Dismiss recommendation"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : followUps.length === 0 ? (
        <p className="text-xs text-slate-500 py-6 text-center">No leads currently need follow-up.</p>
      ) : (
        <div className="space-y-2.5">
          {followUps.slice(0, 5).map((fu) => (
            <div
              key={fu.leadId}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50/80 border border-slate-200/80"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      fu.urgency === 'CRITICAL'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : fu.urgency === 'HIGH'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {fu.urgency}
                  </span>
                  <span className="text-xs font-semibold text-slate-900">{fu.name}</span>
                  <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-indigo-500" aria-hidden="true" />
                    AI {fu.aiScore}/100
                  </span>
                </div>
                <p className="text-xs text-slate-600">{fu.recommendedAction}</p>
                <p className="text-[11px] text-slate-500">
                  {fu.reasons.join(' · ')} · Suggested: {fu.suggestedFollowUpDate}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setDraftTarget({
                    targetType: 'LEAD',
                    targetId: fu.leadId,
                    label: fu.name,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 transition-colors flex-shrink-0"
              >
                <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                Draft Follow-up
              </button>
            </div>
          ))}
        </div>
      )}

      <FollowUpDraftModal target={draftTarget} onClose={() => setDraftTarget(null)} />
    </div>
  );
};
