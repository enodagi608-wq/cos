import { forwardRef } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/cn';
import { Loader2 } from 'lucide-react';

const buttonVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0E7A8B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F172A] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-[#0E7A8B] text-white hover:bg-[#0B5E6B]',
        secondary: 'bg-[#1E293B] text-[#E2E8F0] border border-[#334155] hover:bg-[#293548]',
        danger: 'bg-[#EF4444] text-white hover:bg-[#DC2626]',
        success: 'bg-[#22C55E] text-white hover:bg-[#16A34A]',
        ghost: 'text-[#94A3B8] hover:bg-[#1E293B] hover:text-[#E2E8F0]',
        outline: 'border border-[#334155] bg-transparent text-[#E2E8F0] hover:bg-[#1E293B]',
      },
      size: {
        sm: 'h-8 px-3 text-xs',
        md: 'h-10 px-4 text-sm',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading, disabled, children, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : children}
    </button>
  ),
);
Button.displayName = 'Button';

export { Button, buttonVariants };
