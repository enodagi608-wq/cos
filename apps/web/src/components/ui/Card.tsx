import { cn } from '@/lib/utils/cn';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  description?: string;
}

export function Card({ className, title, description, children, ...props }: CardProps) {
  return (
    <div className={cn('rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm', className)} {...props}>
      {title && <h3 className="text-lg font-semibold text-[#0F172A]">{title}</h3>}
      {description && <p className="mt-1 text-sm text-[#64748B]">{description}</p>}
      {children && <div className={title || description ? 'mt-4' : ''}>{children}</div>}
    </div>
  );
}
