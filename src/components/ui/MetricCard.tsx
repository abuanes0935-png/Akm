import React from 'react';

interface MetricCardProps {
  label: string;
  value: string;
  caption?: string;
  tone?: 'default' | 'positive' | 'warning' | 'danger';
  onClick?: () => void;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  caption,
  tone = 'default',
  onClick,
}) => {
  const toneClass =
    tone === 'positive'
      ? 'text-emerald-700'
      : tone === 'warning'
      ? 'text-amber-700'
      : tone === 'danger'
      ? 'text-red-700'
      : 'text-slate-500';

  const Container = onClick ? 'button' : 'div';

  return (
    <Container
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`min-w-0 w-full rounded-xl border border-slate-200 bg-white p-3.5 text-left transition-colors sm:p-5 ${
        onClick
          ? 'cursor-pointer hover:border-blue-300 active:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600'
          : ''
      }`}
    >
      <p className="line-clamp-2 text-[11px] font-medium leading-snug text-slate-500 sm:text-xs">
        {label}
      </p>
      <p className="mt-1.5 break-words font-mono text-base font-semibold leading-tight tracking-tight text-slate-900 tabular-nums sm:mt-2 sm:text-xl xl:text-2xl">
        {value}
      </p>
      {caption && (
        <p className={`mt-1 line-clamp-2 text-[11px] leading-snug sm:mt-1.5 sm:text-xs ${toneClass}`}>
          {caption}
        </p>
      )}
    </Container>
  );
};
