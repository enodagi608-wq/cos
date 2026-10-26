import { forwardRef } from 'react';
import { cn } from '@/lib/utils/cn';
import { Label } from '@radix-ui/react-label';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> { label?: string; error?: string; helperText?: string; optional?: boolean; }

const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, label, error, helperText, id, optional, ...props }, ref) => { const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') : undefined); return (<div className='space-y-1.5'>{label && (<div className='flex items-center justify-between'><Label htmlFor={inputId} className='text-sm font-medium text-slate-900'>{label}{props.required && <span className='ml-1 text-red-600'>*</span>}</Label>{optional && <span className='text-xs text-slate-400'>Optional</span>}</div>)}<textarea id={inputId} className={cn('flex min-h-[100px] w-full rounded-xl border bg-white px-3 py-2 text-sm', error && 'border-red-500', className)} ref={ref} {...props} />{error && <p className='text-xs font-medium text-red-600' role='alert'>{error}</p>}{helperText && !error && <p className='text-xs text-slate-500'>{helperText}</p>}</div>);}); Textarea.displayName = 'Textarea'; export { Textarea };
