import { describe, expect, it } from 'vitest';
import { AVATAR_PALETTE, getAvatarColor, getInitials } from '../avatar';

describe('patient avatar initials and deterministic color logic', () => {
  it('computes two-letter uppercase initials for multi-word English names', () => {
    expect(getInitials('Layla Haddad')).toBe('LH');
    expect(getInitials('Karim Jean Mansour')).toBe('KJ');
  });

  it('handles single-word, Arabic, and empty names safely', () => {
    expect(getInitials('Nadia')).toBe('NA');
    expect(getInitials('سارة خوري')).toBe('سخ');
    expect(getInitials('')).toBe('P');
    expect(getInitials(null)).toBe('P');
  });

  it('assigns deterministic colors from the doctor avatar palette', () => {
    const colorA = getAvatarColor('patient-uuid-123');
    const colorB = getAvatarColor('patient-uuid-123');
    expect(colorA).toBe(colorB);
    expect(AVATAR_PALETTE).toContain(colorA);
    expect(getAvatarColor('')).toBe(AVATAR_PALETTE[0]);
  });
});
