'use client';

import { getAvatarColor, getInitials } from '@/lib/utils/avatar';

interface PatientAvatarProps {
  name?: string | null;
  seed?: string | null;
  color?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  shape?: 'rounded' | 'circle';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PatientAvatarProps['size']>, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
};

export function PatientAvatar({
  name,
  seed,
  color,
  size = 'md',
  shape = 'rounded',
  className = '',
}: PatientAvatarProps) {
  const resolvedColor = color && /^#[0-9a-fA-F]{3,8}$/.test(color) ? color : getAvatarColor(seed || name);
  const initials = getInitials(name);
  const radiusClass = shape === 'circle' ? 'rounded-full' : 'rounded-2xl';

  return (
    <div
      className={`flex shrink-0 items-center justify-center font-bold text-white shadow-sm select-none ${SIZE_CLASSES[size]} ${radiusClass} ${className}`}
      style={{ backgroundColor: resolvedColor }}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}
