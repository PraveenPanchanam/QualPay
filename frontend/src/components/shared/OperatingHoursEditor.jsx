import React from 'react';
import { COLORS } from './Colors';

/**
 * Reusable 7-day operating-hours editor.
 *
 * Props:
 *   value    — { mon: {open,close}|{closed:true}, tue:..., ... }
 *   onChange — (nextValue) => void
 *   disabled — optional, disables all inputs (e.g. during save)
 *
 * Keeps the shape consistent with the backend's validator
 * (backend/src/constants/nicheOperatingHours.js). Client-side validation
 * here is minimal — we rely on the backend to reject bad submissions.
 * The UI just prevents the obvious: toggling "closed" disables the inputs,
 * time inputs use native <input type="time"> for HH:MM enforcement.
 */

const DAYS = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

const OperatingHoursEditor = ({ value, onChange, disabled }) => {
  const current = value || {};

  const updateDay = (day, next) => {
    onChange({ ...current, [day]: next });
  };

  const copyToAllWeekdays = () => {
    const mon = current.mon;
    if (!mon) return;
    const next = { ...current };
    for (const d of ['tue', 'wed', 'thu', 'fri']) next[d] = { ...mon };
    onChange(next);
  };

  const setAll247 = () => {
    const next = {};
    for (const d of DAYS) next[d.key] = { open: '00:00', close: '23:59' };
    onChange(next);
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        <button
          type="button"
          onClick={copyToAllWeekdays}
          disabled={disabled}
          style={miniBtn}
        >
          Copy Mon → Tue–Fri
        </button>
        <button type="button" onClick={setAll247} disabled={disabled} style={miniBtn}>
          Set 24/7
        </button>
      </div>

      <div
        style={{
          border: `1px solid ${COLORS.border}`,
          borderRadius: 8,
          overflow: 'hidden',
        }}
      >
        {DAYS.map((d, i) => {
          const dayVal = current[d.key] || { open: '09:00', close: '18:00' };
          const isClosed = dayVal.closed === true;
          return (
            <div
              key={d.key}
              style={{
                display: 'grid',
                gridTemplateColumns: '60px 1fr 1fr 110px',
                alignItems: 'center',
                gap: 12,
                padding: '10px 12px',
                borderTop: i === 0 ? 'none' : `1px solid ${COLORS.border}`,
                background: isClosed ? '#F7F9FC' : 'white',
              }}
            >
              <div style={{ fontWeight: 600, color: COLORS.textPrimary, fontSize: 14 }}>
                {d.label}
              </div>
              <input
                type="time"
                value={isClosed ? '' : (dayVal.open || '09:00')}
                onChange={(e) =>
                  updateDay(d.key, { open: e.target.value, close: dayVal.close || '18:00' })
                }
                disabled={disabled || isClosed}
                style={timeInput(isClosed)}
              />
              <input
                type="time"
                value={isClosed ? '' : (dayVal.close || '18:00')}
                onChange={(e) =>
                  updateDay(d.key, { open: dayVal.open || '09:00', close: e.target.value })
                }
                disabled={disabled || isClosed}
                style={timeInput(isClosed)}
              />
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 13,
                  color: COLORS.textSecondary,
                  cursor: disabled ? 'default' : 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={isClosed}
                  disabled={disabled}
                  onChange={(e) => {
                    if (e.target.checked) {
                      updateDay(d.key, { closed: true });
                    } else {
                      updateDay(d.key, { open: '09:00', close: '18:00' });
                    }
                  }}
                />
                Closed
              </label>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const miniBtn = {
  background: 'white',
  border: `1px solid ${COLORS.border}`,
  borderRadius: 6,
  padding: '6px 10px',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
  color: COLORS.textPrimary,
};

const timeInput = (isClosed) => ({
  padding: '6px 8px',
  border: `1px solid ${COLORS.border}`,
  borderRadius: 6,
  fontSize: 13,
  background: isClosed ? '#F7F9FC' : 'white',
  color: isClosed ? COLORS.textSecondary : COLORS.textPrimary,
});

export default OperatingHoursEditor;
