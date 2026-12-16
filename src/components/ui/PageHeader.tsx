import React from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  meta?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, action, meta }) => {
  return (
    <div className="mb-4 flex flex-col gap-3 border-b border-slate-200 pb-4 sm:mb-6 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:pb-5">
      <div className="min-w-0">
        {meta && <p className="mb-1 truncate text-xs font-medium text-slate-500">{meta}</p>}
        <h1 className="font-display text-xl font-semibold tracking-tight text-slate-900 text-balance sm:text-2xl">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-xs text-slate-600 sm:text-sm">{subtitle}</p>}
      </div>
      {action && <div className="flex w-full shrink-0 items-center gap-2.5 sm:w-auto sm:gap-3">{action}</div>}
    </div>
  );
};
