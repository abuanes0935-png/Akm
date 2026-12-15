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
      className={`w-full rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors ${
        onClick ? 'cursor-pointer hover:border-blue-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600' : ''
      }`}
    >
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-2 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
        {value}
      </p>
      {caption && <p className={`mt-1.5 text-xs ${toneClass}`}>{caption}</p>}
    </Container>
  );
};
