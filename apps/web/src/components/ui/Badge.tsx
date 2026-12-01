import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1 font-medium leading-none whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default:  'bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
        primary:  'bg-primary-subtle text-primary-dark border border-primary/30 dark:bg-primary/10 dark:text-primary-light dark:border-primary/40',
        success:  'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
        warning:  'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
        danger:   'bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
        purple:   'bg-violet-50 text-violet-700 border border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
        info:     'bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
        outline:  'bg-transparent text-slate-600 border border-slate-300 dark:text-slate-300 dark:border-slate-600',
      },
      size: {
        xs: 'px-1.5 py-0.5 text-[10px] rounded-md',
        sm: 'px-2 py-0.5 text-xs rounded-md',
        md: 'px-2.5 py-1 text-xs rounded-lg',
        lg: 'px-3 py-1 text-sm rounded-lg',
      },
      dot: {
        true: '',
        false: '',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'sm',
      dot: false,
    },
  },
);

const dotColorMap: Record<string, string> = {
  default: 'bg-slate-400',
  primary: 'bg-[#0E7A8B]',
  success: 'bg-emerald-600',
  warning: 'bg-amber-600',
  danger: 'bg-red-600',
  purple: 'bg-violet-600',
  info: 'bg-sky-600',
  outline: 'bg-slate-500',
};

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  icon?: React.ReactNode;
  dot?: boolean;
}

export function Badge({ className, variant, size, icon, dot, children, ...props }: BadgeProps) {
  const variantKey = (variant ?? 'default') as string;
  return (
    <span className={cn(badgeVariants({ variant, size, dot }), className)} {...props}>
      {dot && (
        <span
          className={cn('shrink-0 rounded-full', dotColorMap[variantKey] ?? 'bg-slate-400')}
          style={{ width: 6, height: 6 }}
          aria-hidden="true"
        />
      )}
      {icon && !dot && (
        <span className="shrink-0 inline-flex items-center" aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
    </span>
  );
}
