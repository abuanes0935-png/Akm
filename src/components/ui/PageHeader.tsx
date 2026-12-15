import React from 'react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  meta?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, action, meta }) => {
  return (
    <div className="mb-6 flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {meta && <p className="mb-1 text-xs font-medium text-slate-500">{meta}</p>}
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 text-balance">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-3">{action}</div>}
    </div>
  );
};
