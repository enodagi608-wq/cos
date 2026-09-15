import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';

const badgeVariants = cva(
  'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        default: 'bg-[#1E293B] text-[#94A3B8]',
        primary: 'bg-[#3B82F6]/15 text-[#60A5FA]',
        success: 'bg-[#22C55E]/15 text-[#4ADE80]',
        warning: 'bg-[#F59E0B]/15 text-[#FBBF24]',
        danger: 'bg-[#EF4444]/15 text-[#F87171]',
        purple: 'bg-[#A855F7]/15 text-[#C084FC]',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
