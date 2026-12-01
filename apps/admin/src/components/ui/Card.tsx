import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function Card({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-xl border border-[#1E293B] bg-[#111B30] p-5', className)}>
      {(title || actions) && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-sm font-semibold text-[#F1F5F9]">{title}</h2>}
            {description && <p className="mt-1 text-xs text-[#94A3B8]">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[#1E293B] bg-[#111B30] p-5">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-[#94A3B8]">{label}</p>
        {icon && <span className="text-[#3FA7B6]">{icon}</span>}
      </div>
      <p className="mt-2 text-2xl font-bold tabular-nums text-[#F1F5F9]">{value}</p>
      {hint && <p className="mt-1 text-xs text-[#64748B]">{hint}</p>}
    </div>
  );
}
