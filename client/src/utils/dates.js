// Small date helpers. Dates travel as plain text "YYYY-MM-DD" (no time zone surprises).

export function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// "2026-12-15" -> a Date at local midnight (not UTC midnight)
export function fromISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso, n) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

// Monday of the week that contains this date
export function mondayOf(iso) {
  const d = fromISO(iso);
  const day = (d.getDay() + 6) % 7; // Monday = 0 ... Sunday = 6
  d.setDate(d.getDate() - day);
  return toISO(d);
}

export const todayISO = () => toISO(new Date());

// The 7 dates of a week, Monday first
export const weekDays = (monday) => Array.from({ length: 7 }, (_, i) => addDays(monday, i));

// "Tue 15 Dec"
export const niceDate = (iso) =>
  fromISO(iso).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });

// 510 -> "8h 30m"
export function hoursText(minutes) {
  if (minutes == null) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}