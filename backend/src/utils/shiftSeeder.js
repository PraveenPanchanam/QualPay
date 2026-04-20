/**
 * Shared shift-seeding logic used by:
 *   - Super admin tenant provisioning (POST /api/admin/tenants) — runs inside
 *     the same transaction as schema creation so a new tenant has a working
 *     Shifts calendar from day one.
 *   - Tenant-scoped regenerate (POST /api/shifts/regenerate-from-hours) —
 *     runs inside the request's transaction.
 *
 * Contract:
 *   buildShiftRowsForWeek(operatingHours, reference?)
 *     -> [ { day, date, dayIndex, label, time, hours, color, status } ]
 *
 * One Full Day shift per open day of the week containing `reference` (or
 * today). Closed days are skipped. Times are 12-hour display strings to
 * match the existing Shift.time schema ("HH:MM AM/PM - HH:MM AM/PM").
 *
 * Note: the `date` field is a short month-day string like "Apr 14" — same
 * format the seed data and the current UI use. Keeping this compatibility
 * avoids a migration of the `date` column to ISO format.
 */

const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY_LABEL = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' };
const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function hhmmToDisplay(hhmm) {
  if (!hhmm) return '';
  const [hStr, mStr = '00'] = hhmm.split(':');
  let h = parseInt(hStr, 10);
  const period = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12; else if (h > 12) h -= 12;
  return `${h}:${mStr} ${period}`;
}

function hhmmToMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function currentWeekStart(ref = new Date()) {
  const d = new Date(ref);
  const daysSinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - daysSinceMonday);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * @param {object} operatingHours - {mon:{open,close}|{closed:true},...}
 * @param {object} [opts]
 * @param {Date}  [opts.reference]         - Anchor date; defaults to today.
 * @param {boolean} [opts.splitIntoShifts] - Morning + Evening if >6h.
 * @returns {Array<object>} Shift-row dicts ready for Shift.bulkCreate.
 */
function buildShiftRowsForWeek(operatingHours, opts = {}) {
  const { reference = new Date(), splitIntoShifts = false } = opts;
  const monday = currentWeekStart(reference);

  const rows = [];
  for (let i = 0; i < DAY_ORDER.length; i++) {
    const key = DAY_ORDER[i];
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const displayDate = `${MONTHS_SHORT[d.getMonth()]} ${d.getDate()}`;
    const h = (operatingHours || {})[key];
    if (!h || h.closed) continue;
    const openMin = hhmmToMinutes(h.open);
    const closeMin = hhmmToMinutes(h.close);
    const total = closeMin - openMin;
    if (total <= 0) continue;

    if (splitIntoShifts && total > 360) {
      const midMin = openMin + Math.floor(total / 2);
      const midH = Math.floor(midMin / 60), midM = midMin % 60;
      const midHHMM = `${String(midH).padStart(2, '0')}:${String(midM).padStart(2, '0')}`;
      rows.push({
        day: DAY_LABEL[key], date: displayDate, dayIndex: i,
        label: 'Morning',
        time: `${hhmmToDisplay(h.open)} - ${hhmmToDisplay(midHHMM)}`,
        hours: Math.round(((midMin - openMin) / 60) * 10) / 10,
        color: '#F57F17', status: 'open',
      });
      rows.push({
        day: DAY_LABEL[key], date: displayDate, dayIndex: i,
        label: 'Evening',
        time: `${hhmmToDisplay(midHHMM)} - ${hhmmToDisplay(h.close)}`,
        hours: Math.round(((closeMin - midMin) / 60) * 10) / 10,
        color: '#0D47A1', status: 'open',
      });
    } else {
      rows.push({
        day: DAY_LABEL[key], date: displayDate, dayIndex: i,
        label: 'Full Day',
        time: `${hhmmToDisplay(h.open)} - ${hhmmToDisplay(h.close)}`,
        hours: Math.round((total / 60) * 10) / 10,
        color: '#FF6F00', status: 'open',
      });
    }
  }
  return rows;
}

module.exports = { buildShiftRowsForWeek, currentWeekStart };
