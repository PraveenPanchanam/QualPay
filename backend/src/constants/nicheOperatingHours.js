/**
 * Niche-driven operating hours defaults.
 *
 * Seeded into tenant_settings.operating_hours on provisioning (same pattern
 * as departments). Owners can edit freely afterwards; super admin can reset
 * to niche defaults via the admin API.
 *
 * Day keys: mon, tue, wed, thu, fri, sat, sun (lowercase, ISO weekday-like
 * but Monday-first). Value is either { closed: true } or { open: "HH:MM",
 * close: "HH:MM" } in the tenant's local timezone.
 */

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

function mkHours(spec) {
  // spec is { mon: [open,close]|'closed', ... } — compact authoring.
  const out = {};
  for (const day of DAYS) {
    const v = spec[day];
    if (!v || v === 'closed') {
      out[day] = { closed: true };
    } else {
      out[day] = { open: v[0], close: v[1] };
    }
  }
  return out;
}

// Generic office hours — Mon–Fri 9–6, weekends closed. The fallback for
// niches we don't have a strong opinion on.
const GENERIC = mkHours({
  mon: ['09:00', '18:00'],
  tue: ['09:00', '18:00'],
  wed: ['09:00', '18:00'],
  thu: ['09:00', '18:00'],
  fri: ['09:00', '18:00'],
  sat: 'closed',
  sun: 'closed',
});

const OPERATING_HOURS = {
  restaurant: mkHours({
    mon: ['11:00', '22:00'], tue: ['11:00', '22:00'], wed: ['11:00', '22:00'],
    thu: ['11:00', '22:00'], fri: ['11:00', '23:00'], sat: ['11:00', '23:00'],
    sun: ['11:00', '21:00'],
  }),
  cafe: mkHours({
    mon: ['07:00', '19:00'], tue: ['07:00', '19:00'], wed: ['07:00', '19:00'],
    thu: ['07:00', '19:00'], fri: ['07:00', '19:00'], sat: ['08:00', '19:00'],
    sun: ['08:00', '17:00'],
  }),
  bakery: mkHours({
    mon: ['06:00', '18:00'], tue: ['06:00', '18:00'], wed: ['06:00', '18:00'],
    thu: ['06:00', '18:00'], fri: ['06:00', '19:00'], sat: ['07:00', '17:00'],
    sun: ['07:00', '14:00'],
  }),
  bar: mkHours({
    mon: ['16:00', '23:59'], tue: ['16:00', '23:59'], wed: ['16:00', '23:59'],
    thu: ['16:00', '23:59'], fri: ['16:00', '23:59'], sat: ['12:00', '23:59'],
    sun: ['12:00', '22:00'],
  }),
  fast_food: mkHours({
    mon: ['10:00', '23:00'], tue: ['10:00', '23:00'], wed: ['10:00', '23:00'],
    thu: ['10:00', '23:00'], fri: ['10:00', '23:59'], sat: ['10:00', '23:59'],
    sun: ['10:00', '22:00'],
  }),
  food_truck: mkHours({
    mon: 'closed', tue: ['11:00', '21:00'], wed: ['11:00', '21:00'],
    thu: ['11:00', '21:00'], fri: ['11:00', '22:00'], sat: ['11:00', '22:00'],
    sun: ['11:00', '20:00'],
  }),
  catering: mkHours({
    mon: ['08:00', '18:00'], tue: ['08:00', '18:00'], wed: ['08:00', '18:00'],
    thu: ['08:00', '18:00'], fri: ['08:00', '18:00'], sat: ['09:00', '18:00'],
    sun: ['09:00', '15:00'],
  }),
  grocery: mkHours({
    mon: ['07:00', '22:00'], tue: ['07:00', '22:00'], wed: ['07:00', '22:00'],
    thu: ['07:00', '22:00'], fri: ['07:00', '22:00'], sat: ['07:00', '22:00'],
    sun: ['08:00', '21:00'],
  }),
  retail: mkHours({
    mon: ['10:00', '21:00'], tue: ['10:00', '21:00'], wed: ['10:00', '21:00'],
    thu: ['10:00', '21:00'], fri: ['10:00', '21:00'], sat: ['10:00', '21:00'],
    sun: ['11:00', '18:00'],
  }),
  pharmacy: mkHours({
    mon: ['08:00', '20:00'], tue: ['08:00', '20:00'], wed: ['08:00', '20:00'],
    thu: ['08:00', '20:00'], fri: ['08:00', '20:00'], sat: ['09:00', '19:00'],
    sun: ['09:00', '18:00'],
  }),
  clinic: mkHours({
    mon: ['08:00', '18:00'], tue: ['08:00', '18:00'], wed: ['08:00', '18:00'],
    thu: ['08:00', '18:00'], fri: ['08:00', '18:00'], sat: ['09:00', '13:00'],
    sun: 'closed',
  }),
  salon: mkHours({
    mon: 'closed', tue: ['09:00', '19:00'], wed: ['09:00', '19:00'],
    thu: ['09:00', '20:00'], fri: ['09:00', '20:00'], sat: ['09:00', '18:00'],
    sun: 'closed',
  }),
  spa: mkHours({
    mon: ['10:00', '20:00'], tue: ['10:00', '20:00'], wed: ['10:00', '20:00'],
    thu: ['10:00', '20:00'], fri: ['10:00', '21:00'], sat: ['09:00', '21:00'],
    sun: ['09:00', '18:00'],
  }),
  gym: mkHours({
    mon: ['05:00', '22:00'], tue: ['05:00', '22:00'], wed: ['05:00', '22:00'],
    thu: ['05:00', '22:00'], fri: ['05:00', '22:00'], sat: ['07:00', '20:00'],
    sun: ['07:00', '20:00'],
  }),
  hotel: mkHours({
    // 24/7 approximated as 00:00–23:59 each day (avoids a special-case flag
    // in the storage model; the UI can render this as "24 hours").
    mon: ['00:00', '23:59'], tue: ['00:00', '23:59'], wed: ['00:00', '23:59'],
    thu: ['00:00', '23:59'], fri: ['00:00', '23:59'], sat: ['00:00', '23:59'],
    sun: ['00:00', '23:59'],
  }),
  professional_services: GENERIC,
  construction: mkHours({
    mon: ['07:00', '17:00'], tue: ['07:00', '17:00'], wed: ['07:00', '17:00'],
    thu: ['07:00', '17:00'], fri: ['07:00', '17:00'], sat: ['07:00', '13:00'],
    sun: 'closed',
  }),
  automotive: mkHours({
    mon: ['08:00', '18:00'], tue: ['08:00', '18:00'], wed: ['08:00', '18:00'],
    thu: ['08:00', '18:00'], fri: ['08:00', '18:00'], sat: ['08:00', '15:00'],
    sun: 'closed',
  }),
  cleaning_services: mkHours({
    mon: ['08:00', '18:00'], tue: ['08:00', '18:00'], wed: ['08:00', '18:00'],
    thu: ['08:00', '18:00'], fri: ['08:00', '18:00'], sat: ['09:00', '15:00'],
    sun: 'closed',
  }),
  education: mkHours({
    mon: ['08:00', '17:00'], tue: ['08:00', '17:00'], wed: ['08:00', '17:00'],
    thu: ['08:00', '17:00'], fri: ['08:00', '17:00'], sat: 'closed', sun: 'closed',
  }),
  nonprofit: GENERIC,
  other: GENERIC,
};

function getOperatingHoursForNiche(niche) {
  if (!niche || typeof niche !== 'string') return { ...GENERIC };
  return OPERATING_HOURS[niche] ? { ...OPERATING_HOURS[niche] } : { ...GENERIC };
}

// Validate a submitted operating-hours object. Returns { ok:true } or
// { ok:false, error: 'message' }. Not an exception — callers should format
// the 400 response themselves.
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

function validateOperatingHours(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'operatingHours must be an object keyed by day' };
  }
  for (const day of DAYS) {
    if (!Object.prototype.hasOwnProperty.call(obj, day)) {
      return { ok: false, error: `missing day "${day}"` };
    }
    const v = obj[day];
    if (!v || typeof v !== 'object') {
      return { ok: false, error: `${day} must be an object` };
    }
    if (v.closed === true) continue;
    if (typeof v.open !== 'string' || typeof v.close !== 'string') {
      return { ok: false, error: `${day} must be either {closed:true} or {open,close} strings` };
    }
    if (!TIME_RE.test(v.open) || !TIME_RE.test(v.close)) {
      return { ok: false, error: `${day} open/close must be HH:MM (24-hour)` };
    }
    // Simple "close after open" — does not handle midnight rollovers.
    if (v.open >= v.close) {
      return { ok: false, error: `${day} close must be later than open (use 23:59 for late-night)` };
    }
  }
  // Reject extra keys — prevents typos like "fr" silently being ignored.
  for (const key of Object.keys(obj)) {
    if (!DAYS.includes(key)) {
      return { ok: false, error: `unexpected key "${key}"` };
    }
  }
  return { ok: true };
}

module.exports = {
  DAYS,
  GENERIC_OPERATING_HOURS: GENERIC,
  OPERATING_HOURS,
  getOperatingHoursForNiche,
  validateOperatingHours,
};
