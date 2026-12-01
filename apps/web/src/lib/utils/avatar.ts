// Shared deterministic initials & color-coding logic matching DoctorProfile

export const AVATAR_PALETTE = [
  '#0E7A8B',
  '#2563EB',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#DC2626',
  '#0891B2',
  '#4F46E5',
] as const;

export function getInitials(name: string | null | undefined, maxChars = 2): string {
  const cleaned = (name ?? '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return 'P';

  const parts = cleaned.split(' ').filter(Boolean);
  const firstPart = parts[0];
  if (!firstPart) return 'P';

  if (parts.length === 1) {
    return Array.from(firstPart).slice(0, maxChars).join('').toUpperCase();
  }

  return parts
    .slice(0, maxChars)
    .map((part) => Array.from(part)[0] ?? '')
    .join('')
    .toUpperCase();
}

export function getAvatarColor(seed: string | null | undefined): string {
  const value = (seed ?? '').trim();
  if (!value) return AVATAR_PALETTE[0];

  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }

  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length] ?? AVATAR_PALETTE[0];
}
