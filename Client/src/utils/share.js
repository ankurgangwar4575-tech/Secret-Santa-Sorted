function safeValue(value, fallback) {
  return value === undefined || value === null || value === '' ? fallback : String(value);
}

export function getWhatsAppInviteUrl(event, inviteUrl) {
  const message = [
    `🎅 You're invited to *${safeValue(event?.name, 'Secret Santa')}* (Secret Santa)!`,
    '',
    `💰 Budget: ₹${safeValue(event?.budget, 'Not specified')}`,
    '',
    `📅 Exchange Date: ${safeValue(event?.date ?? event?.eventDate, 'To be announced')}`,
    '',
    `🔑 Invite Code: ${safeValue(event?.inviteCode, 'Not provided')}`,
    '',
    `👉 Join here: ${safeValue(inviteUrl, '')}`,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

function escapeIcs(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function toIcsDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) return null;
  return `${year}${month}${day}`;
}

export function downloadEventIcs(event, inviteUrl) {
  const date = toIcsDate(event?.date ?? event?.eventDate);
  if (!date) throw new Error('A valid exchange date is required to create the calendar file.');
  const nextDateValue = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(4, 6)) - 1, Number(date.slice(6, 8)) + 1));
  const endDate = `${nextDateValue.getUTCFullYear()}${String(nextDateValue.getUTCMonth() + 1).padStart(2, '0')}${String(nextDateValue.getUTCDate()).padStart(2, '0')}`;
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const uid = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}@secret-santa-sorted`;
  const name = safeValue(event?.name, 'Secret Santa');
  const details = [
    'Secret Santa gift exchange.',
    `Budget: ₹${safeValue(event?.budget, 'Not specified')}`,
    `Invite code: ${safeValue(event?.inviteCode, 'Not provided')}`,
    `Join: ${safeValue(inviteUrl, '')}`,
  ].join('\n');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Secret Santa Sorted//Event Calendar//EN',
    'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${escapeIcs(uid)}`,
    `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${date}`, `DTEND;VALUE=DATE:${endDate}`,
    `SUMMARY:${escapeIcs(name)}`, `DESCRIPTION:${escapeIcs(details)}`, 'END:VEVENT', 'END:VCALENDAR', '',
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const filename = name.normalize('NFKD').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'secret-santa-event';
  anchor.href = objectUrl;
  anchor.download = `${filename}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
