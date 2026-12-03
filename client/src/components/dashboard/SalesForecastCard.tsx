import React, { useState } from 'react';
import { Sparkles, Info } from 'lucide-react';
import { useSalesForecast } from '../../hooks/useSalesMindAI';
import { Badge } from '../ui/Badge';

export const SalesForecastCard: React.FC = () => {
  const [period, setPeriod] = useState<'THIS_MONTH' | 'NEXT_MONTH' | 'THIS_QUARTER'>('THIS_MONTH');
  const { data: forecast } = useSalesForecast(period, true);

  if (!forecast || typeof forecast.expectedTotalForecast !== 'number') {
    return null;
  }

  const confidenceVariant =
    forecast.confidence === 'High'
      ? 'success'
      : forecast.confidence === 'Medium'
      ? 'warning'
      : 'neutral';

  return (
    <section
      aria-label="AI Sales Forecast"
      className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-900">AI Sales Forecast</h3>
            <Badge variant={confidenceVariant} size="sm">
              {forecast.confidence} Confidence
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Period: {forecast.periodStart} to {forecast.periodEnd}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
          {(
            [
              { id: 'THIS_MONTH', label: 'This Month' },
              { id: 'NEXT_MONTH', label: 'Next Month' },
              { id: 'THIS_QUARTER', label: 'This Quarter' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                period === opt.id
                  ? 'bg-white text-indigo-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/70">
          <p className="text-emerald-700 font-medium">Actual Won</p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
            ${Math.round(forecast.actualWonRevenue).toLocaleString('en-US')}
          </p>
          <p className="text-[11px] text-emerald-700 mt-0.5">{forecast.actualWonDeals} closed won</p>
        </div>
        <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200/70">
          <p className="text-indigo-700 font-medium">Predicted (Weighted)</p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
            ${Math.round(forecast.predictedWeightedRevenue).toLocaleString('en-US')}
          </p>
          <p className="text-[11px] text-indigo-700 mt-0.5">Open pipeline estimate</p>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <p className="text-slate-500 font-medium">Expected Total</p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
            ${Math.round(forecast.expectedTotalForecast).toLocaleString('en-US')}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Conservative: ${Math.round(forecast.conservativeForecast).toLocaleString('en-US')}
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
          <p className="text-slate-500 font-medium">Upside (Best Case)</p>
          <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">
            ${Math.round(forecast.upsideForecast).toLocaleString('en-US')}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Unscheduled: ${Math.round(forecast.unscheduledOpenPipeline).toLocaleString('en-US')}
          </p>
        </div>
      </div>

      {forecast.assumptions.length > 0 && (
        <div className="pt-2 border-t border-slate-100 flex flex-col gap-1 text-[11px] text-slate-500">
          <div className="flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{forecast.disclaimer} {forecast.assumptions[2]}</span>
          </div>
        </div>
      )}
    </section>
  );
};
