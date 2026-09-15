import { describe, it, expect } from 'vitest';
import { generateIcs } from '../ics';

describe('generateIcs', () => {
  const base = {
    appointmentNumber: 'A-2026-0001',
    title: 'Checkup — Dr. Sara',
    start: '2026-08-10T09:00:00.000Z',
    end: '2026-08-10T09:30:00.000Z',
  };

  it('produces a valid VCALENDAR envelope', () => {
    const ics = generateIcs(base);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('VERSION:2.0');
    expect(ics).toContain('PRODID:-//COS//Appointment//EN');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('END:VEVENT');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics.endsWith('\r\n')).toBe(true);
  });

  it('formats UTC datetimes as basic format without milliseconds', () => {
    const ics = generateIcs(base);
    expect(ics).toContain('DTSTART:20260810T090000Z');
    expect(ics).toContain('DTEND:20260810T093000Z');
    expect(ics).not.toContain('.000');
  });

  it('uses a stable UID from appointment number', () => {
    const ics = generateIcs(base);
    expect(ics).toContain('UID:cos-A-2026-0001@clinic');
  });

  it('escapes ICS control characters in title/description/location', () => {
    const ics = generateIcs({
      ...base,
      title: 'Checkup, General; Dr. X\\Y',
      description: 'First line\nSecond line',
      location: 'Hope Clinic, 12 Main St',
    });
    expect(ics).toContain('SUMMARY:Checkup\\, General\\; Dr. X\\\\Y');
    expect(ics).toContain('DESCRIPTION:First line\\nSecond line');
    expect(ics).toContain('LOCATION:Hope Clinic\\, 12 Main St');
  });

  it('folds lines longer than 74 octets with a leading space', () => {
    const longDescription = 'D'.repeat(100);
    const ics = generateIcs({ ...base, description: longDescription });
    const descLine = ics.split('\r\n').find(l => l.startsWith('DESCRIPTION:'));
    expect(descLine).toBeDefined();
    expect(descLine!.length).toBeLessThanOrEqual(74);
    const continuation = ics.split('\r\n').find(l => l.startsWith(' ') && l.includes('D'));
    expect(continuation).toBeDefined();
    expect(continuation!.length).toBeLessThanOrEqual(75);
  });

  it('omits optional description and location when absent', () => {
    const ics = generateIcs(base);
    expect(ics).not.toContain('DESCRIPTION:');
    expect(ics).not.toContain('LOCATION:');
  });

  it('includes description and location when provided', () => {
    const ics = generateIcs({ ...base, description: 'desc', location: 'loc' });
    expect(ics).toContain('DESCRIPTION:desc');
    expect(ics).toContain('LOCATION:loc');
  });
});
