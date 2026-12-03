import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  subtitle?: string;
  theme?: 'dark' | 'light';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showWordmark = true,
  subtitle = 'Revenue & AI CRM',
  theme = 'dark',
}) => {
  const boxSizes = {
    sm: 'w-8 h-8 rounded-lg',
    md: 'w-9 h-9 rounded-xl',
    lg: 'w-11 h-11 rounded-xl',
  };

  const svgSizes = {
    sm: 'w-4 h-4',
    md: 'w-5 h-5',
    lg: 'w-6 h-6',
  };

  const titleColor = theme === 'dark' ? 'text-white' : 'text-slate-900';
  const subColor = theme === 'dark' ? 'text-slate-400' : 'text-slate-500';

  return (
    <div className="inline-flex items-center gap-3">
      <div
        className={`${boxSizes[size]} bg-indigo-600 flex items-center justify-center text-white shadow-sm ring-1 ring-inset ring-white/15 flex-shrink-0`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={svgSizes[size]}
          aria-hidden="true"
        >
          <path
            d="M4.5 16.5L10 11L13.75 14.25L19.5 7.5"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M15.5 7.5H19.5V11.5"
            stroke="currentColor"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="4.5" cy="16.5" r="1.5" fill="#C7D2FE" />
        </svg>
      </div>

      {showWordmark && (
        <div className="text-left leading-tight">
          <div className="flex items-center gap-1.5">
            <span className={`text-base font-bold tracking-tight ${titleColor}`}>
              SalesMind
            </span>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/25">
              AI
            </span>
          </div>
          {subtitle && (
            <p className={`text-[10px] uppercase font-semibold tracking-wider mt-0.5 ${subColor}`}>
              {subtitle}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
