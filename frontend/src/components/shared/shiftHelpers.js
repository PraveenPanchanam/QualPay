/**
 * Helpers that turn a tenant's operating hours into the data structures the
 * Shifts UI needs: a live week of days (with real dates), a set of shift
 * templates sized to each day's hours, and form defaults matching the day
 * the user is scheduling.
 *
 * Operating hours come from GET /api/settings/operating-hours and look like
 *   { mon: {open: "09:00", close: "18:00"}, sat: {closed: true}, ... }
 * Times are 24-hour strings in the tenant's timezone. The legacy UI uses
 * 12-hour strings like "9:00 AM"; these helpers convert between the two.
 */

import { COLORS } from './Colors';

const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_LABEL = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

export function to12h(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return '';
  const [hStr, mStr] = hhmm.split(':');
  let h = parseInt(hStr, 10);
  const m = mStr || '00';
  const period = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;
  return `${h}:${m} ${period}`;
}

export function to24h(display) {
  if (!display || typeof display !== 'string') return '';
  const [time, period] = display.trim().split(/\s+/);
  if (!time) return '';
  let [h, m = '00'] = time.split(':');
  h = parseInt(h, 10);
  if (period === 'PM' && h !== 12) h += 12;
  if (period === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Parse a 12-hour "9:30 AM" into minutes-since-midnight. */
export function parseShiftTime(t) {
  const [time, period] = t.split(' ');
  let [h, m] = time.split(':').map(Number);
  if (period === 'PM' && h !== 12) h += 12;
  if (period === 'AM' && h === 12) h = 0;
  return h * 60 + m;
}

/** "2026-04-14" -> "Apr 14" */
function shortDate(d) {
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/**
 * Returns Mon-Sun for the week containing `reference` (default: today).
 * Each entry includes the tenant's operating hours for that day.
 *
 *   [{ name: 'Mon', date: 'Apr 14', isoDate: '2026-04-14',
 *      type: 'open' | 'closed', open: '09:00', close: '18:00' }, ...]
 */
export function buildWeekDays(operatingHours, reference = new Date()) {
  const ref = new Date(reference);
  // Rewind to Monday of ref's week. JS getDay(): Sun=0, Mon=1, ..., Sat=6.
  const daysSinceMonday = (ref.getDay() + 6) % 7;
  const monday = new Date(ref);
  monday.setDate(ref.getDate() - daysSinceMonday);
  monday.setHours(0, 0, 0, 0);

  return DAY_ORDER.map((key, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const hours = (operatingHours || {})[key] || {};
    const isClosed = hours.closed === true;
    return {
      name: DAY_LABEL[key],
      key,
      isoDate: d.toISOString().slice(0, 10),
      date: shortDate(d),
      type: isClosed ? 'closed' : 'open',
      open: isClosed ? null : (hours.open || '09:00'),
      close: isClosed ? null : (hours.close || '18:00'),
    };
  });
}

/**
 * Generate shift templates from a single day's open/close. Reasonable
 * partitioning for the common 8-12h open window:
 *   Morning = first half
 *   Evening = second half
 *   Full Day = full window
 * For windows ≤ 6h, collapse to a single Full Day template.
 */
export function buildShiftTemplatesFor(day) {
  if (!day || day.type === 'closed') return [];
  const startMin = parseShiftTime(to12h(day.open));
  const endMin = parseShiftTime(to12h(day.close));
  const total = endMin - startMin;
  const totalHours = Math.round((total / 60) * 10) / 10;
  const fullDay = {
    label: 'Full Day',
    time: `${to12h(day.open)} - ${to12h(day.close)}`,
    hours: totalHours,
    color: COLORS.accent,
  };
  if (total <= 360) return [fullDay]; // ≤ 6 hours
  const mid = startMin + Math.floor(total / 2);
  const midHHMM = (() => {
    const h = Math.floor(mid / 60);
    const m = mid % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  })();
  return [
    {
      label: 'Morning',
      time: `${to12h(day.open)} - ${to12h(midHHMM)}`,
      hours: Math.round(((mid - startMin) / 60) * 10) / 10,
      color: COLORS.warning,
    },
    {
      label: 'Evening',
      time: `${to12h(midHHMM)} - ${to12h(day.close)}`,
      hours: Math.round(((endMin - mid) / 60) * 10) / 10,
      color: COLORS.primaryDark,
    },
    fullDay,
  ];
}

/** Default form start/end display times for the selected day. */
export function defaultFormTimes(day) {
  if (!day || day.type === 'closed') {
    return { startTime: '9:00 AM', endTime: '5:00 PM' };
  }
  return { startTime: to12h(day.open), endTime: to12h(day.close) };
}

/**
 * Validate a chosen shift window against the day's operating hours.
 * Returns null if valid, a message string if not.
 */
export function validateWithinHours(day, startDisplay, endDisplay) {
  if (!day || day.type === 'closed') return `${day?.name || 'That day'} is marked closed — pick an open day or update operating hours in Settings.`;
  const open = parseShiftTime(to12h(day.open));
  const close = parseShiftTime(to12h(day.close));
  const s = parseShiftTime(startDisplay);
  let e = parseShiftTime(endDisplay);
  if (e <= s) e += 1440;
  if (s < open) return `Start is before the tenant opens (${to12h(day.open)}).`;
  if (e > close + (e > 1440 ? 1440 : 0)) {
    // Accounts for late-night shifts that wrap midnight (e.g., 11:00 PM – 1:00 AM).
    if (e - 1440 > close) {
      return `End is after the tenant closes (${to12h(day.close)}).`;
    }
  }
  return null;
}
