import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        default: 'bg-[#F1F5F9] text-[#64748B]',
        primary: 'bg-[#2563EB]/10 text-[#2563EB]',
        success: 'bg-[#22C55E]/10 text-[#16A34A]',
        warning: 'bg-[#F59E0B]/10 text-[#D97706]',
        danger: 'bg-[#EF4444]/10 text-[#DC2626]',
        purple: 'bg-[#8B5CF6]/10 text-[#7C3AED]',
      },
      size: {
        sm: 'px-2 py-0.5 text-xs',
        md: 'px-3 py-1 text-sm',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'sm',
    },
  },
);

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  icon?: React.ReactNode;
}

export function Badge({ className, variant, size, icon, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, size }), className)} {...props}>
      {icon && <span className="mr-1">{icon}</span>}
      {children}
    </span>
  );
}
