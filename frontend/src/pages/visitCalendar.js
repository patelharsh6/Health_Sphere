export const visitStart = visit => new Date(visit.date.slice(0, 10) + 'T' + visit.time + ':00+05:30');

const stamp = date => date.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';

// Keep patient, provider and clinical details out of shared calendars.
export function calendarEvent(visit) {
  const start = visitStart(visit);
  const minutes = Number(visit.slotDuration);
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HealthSphere//Appointments//EN',
    'BEGIN:VEVENT', 'UID:' + visit._id + '@healthsphere', 'DTSTAMP:' + stamp(new Date()),
    'DTSTART:' + stamp(start),
    ...(minutes > 0 ? ['DTEND:' + stamp(new Date(start.getTime() + minutes * 60000))] : []),
    'SUMMARY:Appointment', 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

export function saveCalendar(visit) {
  const file = new Blob([calendarEvent(visit)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'appointment-' + visit.date.slice(0, 10) + '.ics';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
