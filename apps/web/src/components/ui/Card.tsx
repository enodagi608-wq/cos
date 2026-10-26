import { cn } from '@/lib/utils/cn';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  description?: string;
  headerAction?: React.ReactNode;
  noPadding?: boolean;
  variant?: 'default' | 'outlined' | 'elevated' | 'flat';
}

export function Card({
  className,
  title,
  description,
  headerAction,
  noPadding = false,
  variant = 'default',
  children,
  ...props
}: CardProps) {
  const variantClasses = {
    default: 'rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900',
    outlined: 'rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900',
    elevated: 'rounded-2xl bg-white shadow-lg dark:bg-slate-900',
    flat: 'rounded-2xl bg-slate-50 dark:bg-slate-900/60',
  };

  const hasHeader = title || description || headerAction;

  return (
    <div
      className={cn(
        variantClasses[variant],
        !noPadding && !hasHeader && 'p-6',
        className,
      )}
      {...props}
    >
      {hasHeader && (
        <div className={cn(
          'flex items-start justify-between gap-4',
          noPadding ? 'px-6 pt-6' : 'p-6',
          children ? 'pb-0' : '',
        )}>
          <div className="min-w-0">
            {title && (
              <h3 className="text-base font-semibold text-slate-900 leading-snug dark:text-slate-100">{title}</h3>
            )}
            {description && (
              <p className="mt-0.5 text-sm text-slate-500 leading-relaxed dark:text-slate-400">{description}</p>
            )}
          </div>
          {headerAction && (
            <div className="shrink-0">{headerAction}</div>
          )}
        </div>
      )}
      {children && (
        <div className={cn(
          hasHeader ? (noPadding ? 'px-6 pb-6 pt-4' : 'p-6 pt-4') : '',
        )}>
          {children}
        </div>
      )}
    </div>
  );
}
