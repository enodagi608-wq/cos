'use client';

import * as ToastPrimitive from '@radix-ui/react-toast';
import { X, CheckCircle, AlertCircle, AlertTriangle, Info } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

const icons = {
  success: CheckCircle,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const colors = {
  success: 'border-s-emerald-500',
  error: 'border-s-red-500',
  warning: 'border-s-amber-500',
  info: 'border-s-blue-500',
};

interface ToastProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  variant?: keyof typeof icons;
  duration?: number;
}

export function Toast({ open, onOpenChange, title, description, variant = 'info', duration = 4000 }: ToastProps) {
  const Icon = icons[variant];
  return (
    <ToastPrimitive.Provider swipeDirection="right">
      <ToastPrimitive.Root
        open={open}
        onOpenChange={onOpenChange}
        duration={duration}
        className={cn(
          'fixed end-4 top-4 z-[100] flex w-96 max-w-[calc(100vw-2rem)] items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-800 dark:bg-slate-900',
          'border-s-4',
          colors[variant],
          'data-[state=open]:animate-in data-[state=closed]:animate-out',
        )}
      >
        <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', {
          'text-emerald-500': variant === 'success',
          'text-red-500': variant === 'error',
          'text-amber-500': variant === 'warning',
          'text-blue-500': variant === 'info',
        })} />
        <div className="flex-1">
          <ToastPrimitive.Title className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</ToastPrimitive.Title>
          {description && (
            <ToastPrimitive.Description className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</ToastPrimitive.Description>
          )}
        </div>
        <ToastPrimitive.Close
          aria-label="Close"
          className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:text-slate-500 dark:hover:text-slate-300 transition-colors"
        >
          <X className="h-4 w-4" />
        </ToastPrimitive.Close>
      </ToastPrimitive.Root>
      <ToastPrimitive.Viewport />
    </ToastPrimitive.Provider>
  );
}
