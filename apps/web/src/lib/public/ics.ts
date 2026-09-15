export interface IcsAppointment {
  appointmentNumber: string;
  title: string;
  description?: string;
  location?: string;
  start: string; // ISO datetime (UTC)
  end: string; // ISO datetime (UTC)
}

function formatIcsDate(iso: string): string {
  return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

const ICS_LINE_MAX = 74;

function foldLine(line: string): string {
  if (line.length <= ICS_LINE_MAX) return line;
  const parts: string[] = [];
  for (let i = 0; i < line.length; i += ICS_LINE_MAX) {
    parts.push(line.slice(i, i + ICS_LINE_MAX));
  }
  return parts.map((p, idx) => (idx === 0 ? p : ` ${p}`)).join('\r\n');
}

export function generateIcs(appointment: IcsAppointment): string {
  const uid = `cos-${appointment.appointmentNumber}@clinic`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//COS//Appointment//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${formatIcsDate(new Date().toISOString())}`,
    `DTSTART:${formatIcsDate(appointment.start)}`,
    `DTEND:${formatIcsDate(appointment.end)}`,
    `SUMMARY:${escapeIcs(appointment.title)}`,
  ];

  if (appointment.description) lines.push(`DESCRIPTION:${escapeIcs(appointment.description)}`);
  if (appointment.location) lines.push(`LOCATION:${escapeIcs(appointment.location)}`);

  lines.push('END:VEVENT', 'END:VCALENDAR');

  return lines.map(foldLine).join('\r\n') + '\r\n';
}

export function downloadIcs(appointment: IcsAppointment, filename = 'appointment.ics'): void {
  const content = generateIcs(appointment);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
