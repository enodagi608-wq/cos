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
  success: 'border-l-[#22C55E]',
  error: 'border-l-[#EF4444]',
  warning: 'border-l-[#F59E0B]',
  info: 'border-l-[#3B82F6]',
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
          'fixed right-4 top-4 z-[100] flex w-96 items-start gap-3 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-lg',
          'border-l-4',
          colors[variant],
          'data-[state=open]:animate-in data-[state=closed]:animate-out',
        )}
      >
        <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', {
          'text-[#22C55E]': variant === 'success',
          'text-[#EF4444]': variant === 'error',
          'text-[#F59E0B]': variant === 'warning',
          'text-[#3B82F6]': variant === 'info',
        })} />
        <div className="flex-1">
          <ToastPrimitive.Title className="text-sm font-medium text-[#0F172A]">{title}</ToastPrimitive.Title>
          {description && (
            <ToastPrimitive.Description className="mt-1 text-sm text-[#64748B]">{description}</ToastPrimitive.Description>
          )}
        </div>
        <ToastPrimitive.Close className="shrink-0 rounded-lg p-1 text-[#64748B] hover:bg-[#F1F5F9]">
          <X className="h-4 w-4" />
        </ToastPrimitive.Close>
      </ToastPrimitive.Root>
      <ToastPrimitive.Viewport />
    </ToastPrimitive.Provider>
  );
}
