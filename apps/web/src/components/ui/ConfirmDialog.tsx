'use client';

import { useEffect, useRef, useState, ReactNode } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  children,
}: ConfirmDialogProps) {
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [open, onClose]);

  if (!open) return null;

  const confirmButtonClass = variant === 'danger'
    ? 'bg-red-600 hover:bg-red-700 focus:ring-red-500'
    : variant === 'warning'
      ? 'bg-amber-500 hover:bg-amber-600 focus:ring-amber-400'
      : 'bg-[#0E7A8B] hover:bg-[#0B5E6B] focus:ring-[#0E7A8B]';

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === overlayRef.current) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        className={cn(
          'w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900',
          'animate-scale-in',
        )}
      >
        <div className="flex items-start gap-4">
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
              variant === 'danger' ? 'bg-red-50 dark:bg-red-500/10' : 'bg-amber-50 dark:bg-amber-500/10',
            )}
          >
            <AlertTriangle
              className={cn(
                'h-5 w-5',
                variant === 'danger' ? 'text-red-600' : 'text-amber-600',
              )}
            />
          </div>
          <div className="flex-1">
            <h3 id="confirm-dialog-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </h3>
            {description && (
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">{description}</p>
            )}
            {children}
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {cancelLabel}
          </button>
          <button
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={cn('rounded-xl px-4 py-2 text-sm font-medium text-white focus:outline-none focus:ring-2', confirmButtonClass)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function useConfirmDialog() {
  const [state, setState] = useState<{ open: boolean; title: string; description?: string; onConfirm: () => void; variant: 'danger' | 'warning' | 'primary' }>({
    open: false,
    title: '',
    onConfirm: () => {},
    variant: 'primary',
  });

  const confirm = (opts: { title: string; description?: string; onConfirm: () => void; variant?: 'danger' | 'warning' | 'primary' }) => {
    setState({ open: true, ...opts, variant: opts.variant ?? 'danger' });
  };
  const close = () => setState((s) => ({ ...s, open: false }));

  const Dialog = () => (
    <ConfirmDialog
      open={state.open}
      onClose={close}
      onConfirm={state.onConfirm}
      title={state.title}
      description={state.description}
      variant={state.variant}
    />
  );

  return { confirm, ConfirmDialog: Dialog };
}