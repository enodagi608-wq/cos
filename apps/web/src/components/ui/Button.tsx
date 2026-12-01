import { forwardRef } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

const buttonVariants = cva(
  [
    'inline-flex items-center justify-center whitespace-nowrap font-medium',
    'transition-all duration-150 ease-out',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2',
    'disabled:pointer-events-none disabled:opacity-50',
    'select-none',
  ].join(' '),
  {
    variants: {
      variant: {
        primary: [
          'bg-[#0E7A8B] text-white shadow-xs',
          'hover:bg-[#0B5E6B] hover:shadow-sm',
          'active:bg-[#094D58] active:scale-[0.98]',
          'focus-visible:ring-[#0E7A8B]',
        ].join(' '),
        secondary: [
          'bg-white text-slate-900 border border-slate-200 shadow-xs',
          'hover:bg-slate-50 hover:border-slate-300',
          'active:bg-slate-100 active:scale-[0.98]',
          'focus-visible:ring-[#0E7A8B]',
          'dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700 dark:hover:bg-slate-700',
        ].join(' '),
        danger: [
          'bg-red-600 text-white shadow-xs',
          'hover:bg-red-700 hover:shadow-sm',
          'active:bg-red-800 active:scale-[0.98]',
          'focus-visible:ring-red-600',
        ].join(' '),
        success: [
          'bg-emerald-600 text-white shadow-xs',
          'hover:bg-emerald-700 hover:shadow-sm',
          'active:bg-emerald-800 active:scale-[0.98]',
          'focus-visible:ring-emerald-600',
        ].join(' '),
        ghost: [
          'text-slate-500 dark:text-slate-400',
          'hover:bg-slate-100 hover:text-slate-900',
          'active:bg-slate-200 active:scale-[0.98]',
          'focus-visible:ring-[#0E7A8B]',
          'dark:hover:bg-slate-800 dark:hover:text-slate-100',
        ].join(' '),
        outline: [
          'border border-[#0E7A8B] text-[#0E7A8B] bg-transparent',
          'hover:bg-[#0E7A8B]/8',
          'active:bg-[#0E7A8B]/15 active:scale-[0.98]',
          'focus-visible:ring-[#0E7A8B]',
          'dark:border-[#3FA7B6] dark:text-[#3FA7B6] dark:hover:bg-[#0E7A8B]/15',
        ].join(' '),
        link: [
          'text-[#0E7A8B] underline-offset-4',
          'hover:underline',
          'focus-visible:ring-[#0E7A8B]',
          'dark:text-[#3FA7B6]',
        ].join(' '),
      },
      size: {
        xs: 'h-7 px-2.5 text-xs rounded-lg gap-1',
        sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
        md: 'h-10 px-4 text-sm rounded-xl gap-2',
        lg: 'h-11 px-5 text-sm rounded-xl gap-2',
        xl: 'h-12 px-6 text-base rounded-xl gap-2.5',
        icon: 'h-10 w-10 rounded-xl',
        'icon-sm': 'h-8 w-8 rounded-lg',
        'icon-lg': 'h-12 w-12 rounded-xl',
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
  asChild?: boolean;
  loading?: boolean;
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        {...props}
      >
        {loading ? (
          <svg
            className="h-4 w-4 animate-spin shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        ) : null}
        {children}
      </Comp>
    );
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
