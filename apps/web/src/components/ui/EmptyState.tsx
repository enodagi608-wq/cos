import { cn } from '@/lib/utils/cn';
import { Button } from './Button';

interface EmptyStateAction {
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'secondary' | 'outline';
  icon?: React.ReactNode;
}

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center animate-fade-in',
        compact ? 'py-8 px-4' : 'py-16 px-6',
        className,
      )}
    >
      {icon && (
        <div className={cn(
          'mb-5 flex items-center justify-center rounded-2xl shadow-xs',
          compact
            ? 'h-14 w-14 bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
            : 'h-20 w-20 bg-gradient-to-br from-blue-50 to-emerald-50 text-slate-400 dark:from-slate-800 dark:to-slate-850 dark:text-slate-400 border border-slate-100 dark:border-slate-800',
        )}>
          {icon}
        </div>
      )}
      <h3 className={cn(
        'font-bold text-slate-900 dark:text-slate-100',
        compact ? 'text-base' : 'text-lg',
      )}>
        {title}
      </h3>
      {description && (
        <p className={cn(
          'mt-2 text-slate-500 leading-relaxed dark:text-slate-400',
          compact ? 'max-w-xs text-sm' : 'max-w-sm text-sm',
        )}>
          {description}
        </p>
      )}
      {(action || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {action && (
            <Button
              variant={action.variant ?? 'primary'}
              size="md"
              onClick={action.onClick}
              className="gap-2"
            >
              {action.icon}
              {action.label}
            </Button>
          )}
          {secondaryAction && (
            <Button
              variant={secondaryAction.variant ?? 'secondary'}
              size="md"
              onClick={secondaryAction.onClick}
              className="gap-2"
            >
              {secondaryAction.icon}
              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
