import { forwardRef } from 'react';
import { cn } from '@/lib/utils/cn';
import { Label } from '@radix-ui/react-label';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  optional?: boolean;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, helperText, id, type, leftIcon, rightIcon, optional, ...props }, ref) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    return (
      <div className="space-y-1.5">
        {label && (
          <div className="flex items-center justify-between">
            <Label
              htmlFor={inputId}
              className="text-sm font-medium text-slate-900 leading-none dark:text-slate-100"
            >
              {label}
              {props.required && (
                <span className="ml-1 text-red-600" aria-hidden="true">*</span>
              )}
            </Label>
            {optional && (
              <span className="text-xs text-slate-400">Optional</span>
            )}
          </div>
        )}
        <div className="relative">
          {leftIcon && (
            <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3 text-slate-400">
              {leftIcon}
            </div>
          )}
          <input
            id={inputId}
            type={type}
            className={cn(
              'flex h-10 w-full rounded-xl border bg-white text-sm text-slate-900',
              'transition-all duration-150',
              'placeholder:text-slate-400',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-0 focus-visible:border-primary',
              'disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400',
              'read-only:bg-slate-50 read-only:cursor-default',
              'dark:bg-slate-900 dark:text-slate-100 dark:border-slate-700 dark:placeholder:text-slate-500',
              'dark:focus-visible:ring-blue-500 dark:focus-visible:border-blue-500',
              'dark:disabled:bg-slate-800 dark:disabled:text-slate-500',
              leftIcon ? 'ps-10 pe-3' : 'px-3',
              rightIcon ? 'pe-10' : '',
              error
                ? 'border-red-500 bg-red-50/50 focus-visible:ring-red-500 dark:bg-red-950/20 dark:border-red-700'
                : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600',
              className,
            )}
            ref={ref}
            aria-invalid={!!error}
            aria-describedby={
              error
                ? `${inputId}-error`
                : helperText
                ? `${inputId}-helper`
                : undefined
            }
            {...props}
          />
          {rightIcon && (
            <div className="absolute inset-y-0 end-0 flex items-center pe-3 text-slate-400">
              {rightIcon}
            </div>
          )}
        </div>
        {error && (
          <p
            id={`${inputId}-error`}
            className="flex items-center gap-1.5 text-xs text-red-600 dark:text-red-400"
            role="alert"
          >
            <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
            </svg>
            {error}
          </p>
        )}
        {helperText && !error && (
          <p id={`${inputId}-helper`} className="text-xs text-slate-500 dark:text-slate-400">
            {helperText}
          </p>
        )}
      </div>
    );
  },
);
Input.displayName = 'Input';

export { Input };
