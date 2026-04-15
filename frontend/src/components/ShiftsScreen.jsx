import React, { useEffect, useMemo, useState } from "react";
import { COLORS } from "./shared/Colors";
import {
  WEEK_DAYS,
  SHIFT_COLORS,
  freqSuffix,
} from "./shared/constants";
import {
  buildWeekDays,
  buildShiftTemplatesFor,
  defaultFormTimes,
  to12h,
  validateWithinHours,
} from "./shared/shiftHelpers";
import { api } from "../api/client";
import Card from "./shared/Card";
import Badge from "./shared/Badge";
import Button from "./shared/Button";
import Icon from "./shared/Icon";
import StatCard from "./shared/StatCard";
import Table from "./shared/Table";

/**
 * ShiftsScreen -- Full shifts management with calendar / list toggle,
 * create-shift form, approval flow, and employee-hours sidebar.
 *
 * Props
 * -----
 * shifts         -- array of shift objects
 * employees      -- array of employee objects
 * onClaimShift   -- (shiftId, empId) => void
 * onDropShift    -- (shiftId) => void
 * onApproveShift -- (shiftId) => void
 * onRejectShift  -- (shiftId) => void
 * onCreateShift  -- (shiftData) => void
 * onDeleteShift  -- (shiftId) => void
 */
const ShiftsScreen = ({
  employees = [],
  shifts = [],
  onClaimShift,
  onDropShift,
  onApproveShift,
  onRejectShift,
  onCreateShift,
  onDeleteShift,
}) => {
  const [view, setView] = useState("calendar");
  const [filterDay, setFilterDay] = useState("All");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [operatingHours, setOperatingHours] = useState(null);
  const [formError, setFormError] = useState(null);

  // Pull the tenant's operating hours so we can drive defaults + validation.
  // Falls back to the legacy WEEK_DAYS if the call fails (e.g. during logout).
  useEffect(() => {
    let cancelled = false;
    api.get('/settings/operating-hours')
      .then((r) => { if (!cancelled) setOperatingHours(r?.operatingHours || null); })
      .catch(() => { if (!cancelled) setOperatingHours(null); });
    return () => { cancelled = true; };
  }, []);

  // Compute the current week + each day's open/close from operating hours.
  const dynamicWeekDays = useMemo(() => {
    if (!operatingHours) return null;
    return buildWeekDays(operatingHours);
  }, [operatingHours]);

  // Use dynamic week if operating hours loaded; otherwise fall back to the
  // legacy hardcoded WEEK_DAYS so the screen still renders during the fetch.
  const activeWeekDays = dynamicWeekDays || WEEK_DAYS;

  // First open day becomes the default selected day for new shifts.
  const firstOpenDay = (activeWeekDays.find((d) => d.type !== 'closed') || activeWeekDays[0]);

  const [newShift, setNewShift] = useState({
    day: firstOpenDay?.name || 'Tue',
    label: "",
    startTime: "9:00 AM",
    endTime: "5:00 PM",
    color: "#1E88E5",
  });

  // When operating hours arrive (or the user picks a new day), reset the
  // form times to that day's open/close window.
  useEffect(() => {
    if (!activeWeekDays) return;
    const dayInfo = activeWeekDays.find((d) => d.name === newShift.day);
    if (!dayInfo) return;
    const times = defaultFormTimes(dayInfo);
    setNewShift((prev) => ({ ...prev, startTime: times.startTime, endTime: times.endTime }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newShift.day, operatingHours]);

  const ptEmps = employees.filter((e) => e.trackHours);
  const empById = {};
  employees.forEach((e) => {
    empById[e.id] = e;
  });

  const openCount = shifts.filter((s) => s.status === "open").length;
  const takenCount = shifts.filter((s) => s.status === "taken").length;
  const pendingCount = shifts.filter(
    (s) => s.status === "pending_approval"
  ).length;
  const totalHoursTaken = shifts
    .filter((s) => s.status === "taken")
    .reduce((s, sh) => s + Number(sh.hours || 0), 0);

  // Helper: parse "10:30 AM" to minutes since midnight
  const parseTime = (t) => {
    const [time, period] = t.split(" ");
    let [h, m] = time.split(":").map(Number);
    if (period === "PM" && h !== 12) h += 12;
    if (period === "AM" && h === 12) h = 0;
    return h * 60 + m;
  };

  const handleSubmitShift = () => {
    setFormError(null);
    if (!newShift.label.trim()) { setFormError('Shift label is required'); return; }
    const dayInfo = activeWeekDays.find((d) => d.name === newShift.day);
    if (!dayInfo) { setFormError('Pick a day'); return; }
    if (dayInfo.type === 'closed') {
      setFormError(`${dayInfo.name} is closed — pick an open day or update operating hours in Settings.`);
      return;
    }
    const outOfHours = validateWithinHours(dayInfo, newShift.startTime, newShift.endTime);
    if (outOfHours) { setFormError(outOfHours); return; }

    const startMin = parseTime(newShift.startTime);
    let endMin = parseTime(newShift.endTime);
    if (endMin <= startMin) endMin += 1440; // handle midnight wrap
    const hours = Math.round(((endMin - startMin) / 60) * 10) / 10;
    if (hours <= 0) { setFormError('Shift length must be greater than zero'); return; }

    onCreateShift({
      day: dayInfo.name,
      date: dayInfo.date,
      dayIndex: activeWeekDays.indexOf(dayInfo),
      label: newShift.label.trim(),
      time: `${newShift.startTime} - ${newShift.endTime}`,
      hours,
      color: newShift.color,
    });
    // Reset to defaults for the same day (so repeated adds don't surprise).
    const nextDay = activeWeekDays.find((d) => d.type !== 'closed') || activeWeekDays[0];
    const times = defaultFormTimes(nextDay);
    setNewShift({
      day: nextDay?.name || 'Tue',
      label: "",
      startTime: times.startTime,
      endTime: times.endTime,
      color: "#1E88E5",
    });
    setShowCreateForm(false);
  };

  // Hours per employee this week
  const empHours = {};
  ptEmps.forEach((e) => {
    empHours[e.id] = 0;
  });
  shifts
    .filter((s) => s.assignedTo)
    .forEach((s) => {
      empHours[s.assignedTo] = (empHours[s.assignedTo] || 0) + Number(s.hours || 0);
    });

  const filteredShifts =
    filterDay === "All" ? shifts : shifts.filter((s) => s.day === filterDay);

  const START_TIMES = [
    "6:00 AM", "6:30 AM", "7:00 AM", "7:30 AM",
    "8:00 AM", "8:30 AM", "9:00 AM", "9:30 AM",
    "10:00 AM", "10:30 AM", "11:00 AM", "11:30 AM",
    "12:00 PM", "12:30 PM", "1:00 PM", "1:30 PM",
    "2:00 PM", "2:30 PM", "3:00 PM", "3:30 PM",
    "4:00 PM", "4:30 PM", "5:00 PM", "5:30 PM",
    "6:00 PM", "6:30 PM", "7:00 PM", "7:30 PM",
    "8:00 PM",
  ];

  const END_TIMES = [
    "9:00 AM", "9:30 AM", "10:00 AM", "10:30 AM",
    "11:00 AM", "11:30 AM", "12:00 PM", "12:30 PM",
    "1:00 PM", "1:30 PM", "2:00 PM", "2:30 PM",
    "3:00 PM", "3:30 PM", "4:00 PM", "4:30 PM",
    "5:00 PM", "5:30 PM", "6:00 PM", "6:30 PM",
    "7:00 PM", "7:30 PM", "8:00 PM", "8:30 PM",
    "9:00 PM", "9:30 PM", "10:00 PM", "10:30 PM",
    "11:00 PM", "11:30 PM", "12:00 AM",
  ];

  return (
    <div>
      {/* ── Stat Cards ── */}
      <div style={{ display: "flex", gap: 16, marginBottom: 20 }}>
        <StatCard
          title="Open Shifts"
          value={openCount}
          subtitle="Available to claim"
          icon="clock"
          color={COLORS.success}
        />
        <StatCard
          title="Assigned Shifts"
          value={takenCount}
          subtitle={`${totalHoursTaken}h total this week`}
          icon="check"
          color={COLORS.primary}
        />
        <StatCard
          title="Part-Time Staff"
          value={ptEmps.length}
          subtitle="Can self-assign shifts"
          icon="people"
          color={COLORS.partTime}
        />
      </div>

      {/* ── Create Shift / Regenerate Toggle ── */}
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: 8,
          marginBottom: 12,
        }}
      >
        <button
          type="button"
          onClick={async () => {
            const ok = window.confirm(
              'Regenerate shifts from operating hours?\n\n' +
              'This will DELETE ALL existing shifts for this tenant (all weeks, ' +
              'including historical) and create a fresh Full Day shift per ' +
              'open day of the CURRENT week using the tenant\'s operating hours. ' +
              'All existing assignments will be lost.'
            );
            if (!ok) return;
            try {
              const res = await api.post('/shifts/regenerate-from-hours', {});
              window.alert(`Created ${res.created} shifts for the week of ${res.weekStart}.`);
              window.location.reload();
            } catch (err) {
              window.alert(err?.message || 'Failed to regenerate shifts');
            }
          }}
          style={{
            background: 'white',
            color: COLORS.primary,
            border: `1px solid ${COLORS.primary}`,
            borderRadius: 6,
            padding: '8px 12px',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
          title="Delete all current-week shifts and recreate them from the tenant's operating hours"
        >
          ↻ Regenerate from Operating Hours
        </button>
        <Button
          onClick={() => setShowCreateForm(!showCreateForm)}
          icon="invite"
        >
          {showCreateForm ? "Cancel" : "+ Create Shift"}
        </Button>
      </div>

      {/* ── Create Shift Form ── */}
      {showCreateForm && (
        <Card
          style={{ marginBottom: 16, border: `2px solid ${COLORS.primary}` }}
        >
          <div
            style={{
              fontWeight: 700,
              fontSize: 15,
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Icon name="clock" size={20} color={COLORS.primary} />
            New Shift
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr 1fr auto",
              gap: 12,
              alignItems: "end",
            }}
          >
            {/* Day */}
            <div>
              <label
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: COLORS.textSecondary,
                  display: "block",
                  marginBottom: 4,
                }}
              >
                Day
              </label>
              <select
                value={newShift.day}
                onChange={(e) =>
                  setNewShift((p) => ({ ...p, day: e.target.value }))
                }
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  border: `1.5px solid ${COLORS.border}`,
                  borderRadius: 8,
                  fontSize: 13,
                }}
              >
                {activeWeekDays.filter((d) => d.type !== "closed").map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name} ({d.date})
                  </option>
                ))}
              </select>
            </div>

            {/* Shift Name */}
            <div>
              <label
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: COLORS.textSecondary,
                  display: "block",
                  marginBottom: 4,
                }}
              >
                Shift Name
              </label>
              <input
                value={newShift.label}
                onChange={(e) =>
                  setNewShift((p) => ({ ...p, label: e.target.value }))
                }
                placeholder="e.g. Late Night, Split"
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  border: `1.5px solid ${COLORS.border}`,
                  borderRadius: 8,
                  fontSize: 13,
                  boxSizing: "border-box",
                }}
              />
            </div>

            {/* Start Time */}
            <div>
              <label
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: COLORS.textSecondary,
                  display: "block",
                  marginBottom: 4,
                }}
              >
                Start Time
              </label>
              <select
                value={newShift.startTime}
                onChange={(e) =>
                  setNewShift((p) => ({ ...p, startTime: e.target.value }))
                }
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  border: `1.5px solid ${COLORS.border}`,
                  borderRadius: 8,
                  fontSize: 13,
                }}
              >
                {START_TIMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {/* End Time */}
            <div>
              <label
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: COLORS.textSecondary,
                  display: "block",
                  marginBottom: 4,
                }}
              >
                End Time
              </label>
              <select
                value={newShift.endTime}
                onChange={(e) =>
                  setNewShift((p) => ({ ...p, endTime: e.target.value }))
                }
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  border: `1.5px solid ${COLORS.border}`,
                  borderRadius: 8,
                  fontSize: 13,
                }}
              >
                {END_TIMES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {/* Add Shift button */}
            <Button onClick={handleSubmitShift} style={{ whiteSpace: "nowrap" }}>
              Add Shift
            </Button>
          </div>

          {/* Color picker row */}
          <div
            style={{
              marginTop: 10,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <label
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: COLORS.textSecondary,
              }}
            >
              Color:
            </label>
            {SHIFT_COLORS.map((c) => (
              <div
                key={c.value}
                onClick={() =>
                  setNewShift((p) => ({ ...p, color: c.value }))
                }
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  background: c.value,
                  cursor: "pointer",
                  border:
                    newShift.color === c.value
                      ? "3px solid #333"
                      : "2px solid transparent",
                  boxSizing: "border-box",
                }}
                title={c.label}
              />
            ))}
          </div>

          {/* Form-level error (out-of-hours, closed day, etc.) */}
          {formError && (
            <div
              role="alert"
              style={{
                marginTop: 12,
                background: `${COLORS.error}15`,
                border: `1px solid ${COLORS.error}40`,
                color: COLORS.error,
                borderRadius: 8,
                padding: '10px 12px',
                fontSize: 13,
              }}
            >
              {formError}
            </div>
          )}

          {/* Hint: show the tenant's operating window for the selected day */}
          {(() => {
            const dayInfo = activeWeekDays.find((d) => d.name === newShift.day);
            if (!dayInfo) return null;
            if (dayInfo.type === 'closed') {
              return (
                <div style={{ marginTop: 10, fontSize: 12, color: COLORS.textSecondary }}>
                  <b>{dayInfo.name}</b> is marked as closed in your tenant's operating hours — update it in Settings if you want to schedule here.
                </div>
              );
            }
            return (
              <div style={{ marginTop: 10, fontSize: 12, color: COLORS.textSecondary }}>
                <b>{dayInfo.name}</b> operating hours: {to12h(dayInfo.open)} – {to12h(dayInfo.close)}
              </div>
            );
          })()}
        </Card>
      )}

      {/* ── Pending Approval Banner ── */}
      {pendingCount > 0 && (
        <Card
          style={{
            marginBottom: 16,
            border: `2px solid ${COLORS.warning}`,
            background: "#FFF8E1",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginBottom: 12,
            }}
          >
            <Icon name="clock" size={22} color={COLORS.warning} />
            <div
              style={{ fontWeight: 700, fontSize: 15, color: COLORS.warning }}
            >
              Manager Approval Required ({pendingCount})
            </div>
          </div>

          <div
            style={{
              fontSize: 12,
              color: COLORS.textSecondary,
              marginBottom: 12,
            }}
          >
            Mon–Thu shifts need manager approval when a Full Day shift is
            already assigned on the same day.
          </div>

          {shifts
            .filter((s) => s.status === "pending_approval")
            .map((s) => {
              const emp = empById[s.assignedTo];
              return (
                <div
                  key={s.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 14px",
                    background: "#fff",
                    borderRadius: 8,
                    marginBottom: 6,
                    border: `1px solid ${COLORS.border}`,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: s.color,
                        display: "inline-block",
                      }}
                    />
                    <span style={{ fontWeight: 600 }}>
                      {s.day} {s.date}
                    </span>
                    <span>{"\u00B7"}</span>
                    <span>
                      {s.label} ({s.time})
                    </span>
                    <span>{"\u00B7"}</span>
                    <span style={{ fontWeight: 600 }}>
                      {emp ? emp.name : "?"}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <Button
                      style={{
                        padding: "4px 14px",
                        fontSize: 12,
                        background: COLORS.success,
                        color: "#fff",
                      }}
                      onClick={() => onApproveShift(s.id)}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="ghost"
                      style={{
                        padding: "4px 14px",
                        fontSize: 12,
                        color: COLORS.error,
                      }}
                      onClick={() => onRejectShift(s.id)}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              );
            })}
        </Card>
      )}

      {/* ── Weekly Hours by Employee ── */}
      <Card style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 16 }}>
          Weekly Hours by Employee
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${ptEmps.length}, 1fr)`,
            gap: 16,
          }}
        >
          {ptEmps.map((e) => {
            const hrs = empHours[e.id] || 0;
            const maxHrs = e.hourAllowance
              ? Math.round(e.hourAllowance / 4.33)
              : 40;
            return (
              <div key={e.id} style={{ textAlign: "center" }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: "50%",
                    background: COLORS.partTime,
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 18,
                    fontWeight: 700,
                    margin: "0 auto 8px",
                  }}
                >
                  {e.name.charAt(0)}
                </div>
                <div style={{ fontWeight: 600, fontSize: 13 }}>{e.name}</div>
                <div
                  style={{ fontSize: 11, color: COLORS.textSecondary }}
                >
                  {e.designation} {"\u00B7"} ${e.rate}
                  {freqSuffix(e.frequency)}
                </div>
                <div
                  style={{
                    fontSize: 22,
                    fontWeight: 700,
                    color: COLORS.primary,
                    margin: "4px 0",
                  }}
                >
                  {hrs}h
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: COLORS.textSecondary,
                    marginBottom: 4,
                  }}
                >
                  of ~{maxHrs}h weekly target
                </div>
                <div
                  style={{
                    height: 6,
                    background: COLORS.border,
                    borderRadius: 3,
                    overflow: "hidden",
                    width: "80%",
                    margin: "0 auto",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.min(100, (hrs / maxHrs) * 100)}%`,
                      background: `linear-gradient(90deg, ${COLORS.primary}, ${COLORS.partTime})`,
                      borderRadius: 3,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* ── View Toggle ── */}
      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <Button
          variant={view === "calendar" ? "primary" : "secondary"}
          onClick={() => setView("calendar")}
          icon="leave"
        >
          Calendar View
        </Button>
        <Button
          variant={view === "list" ? "primary" : "secondary"}
          onClick={() => setView("list")}
          icon="chart"
        >
          List View
        </Button>
      </div>

      {/* ── Calendar View ── */}
      {view === "calendar" && (
        <Card>
          <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 12 }}>
            Weekly Shift Calendar — Mar 30 - Apr 5, 2026
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, 1fr)",
              gap: 2,
            }}
          >
            {/* Day headers */}
            {activeWeekDays.map((d) => (
              <div
                key={d.name}
                style={{
                  padding: "8px 4px",
                  textAlign: "center",
                  fontSize: 11,
                  fontWeight: 700,
                  color: d.type === 'closed' ? COLORS.textSecondary : COLORS.primary,
                  textTransform: "uppercase",
                  background: (d.type === 'closed' ? COLORS.textSecondary : COLORS.primary) + "12",
                  borderRadius: 6,
                }}
              >
                <div>{d.name}{d.type === 'closed' ? ' · Closed' : ''}</div>
                <div style={{ fontSize: 10, fontWeight: 400, opacity: 0.7 }}>
                  {d.date}
                </div>
              </div>
            ))}

            {/* Day cells */}
            {activeWeekDays.map((d) => {
              const dayShifts = shifts.filter((s) => s.day === d.name);
              return (
                <div
                  key={"c-" + d.name}
                  style={{
                    minHeight: 80,
                    background: "#fff",
                    border: `1px solid ${COLORS.border}`,
                    borderRadius: 6,
                    padding: 4,
                    fontSize: 11,
                  }}
                >
                  {d.type === "closed" ? (
                    <div
                      style={{
                        color: "#ccc",
                        fontSize: 11,
                        textAlign: "center",
                        paddingTop: 20,
                        fontStyle: "italic",
                      }}
                    >
                      Closed
                    </div>
                  ) : (
                    dayShifts.map((s) => {
                      const emp = s.assignedTo
                        ? empById[s.assignedTo]
                        : null;
                      return (
                        <div
                          key={s.id}
                          style={{
                            padding: "4px 6px",
                            borderRadius: 4,
                            marginBottom: 2,
                            fontSize: 10,
                            borderLeft: `3px solid ${s.color}`,
                            background:
                              s.status === "open"
                                ? "#e8f5e9"
                                : s.status === "pending_approval"
                                ? "#FFF8E1"
                                : "#e8eaf6",
                            cursor: "pointer",
                            position: "relative",
                          }}
                        >
                          <div style={{ fontWeight: 700 }}>{s.label}</div>
                          <div style={{ fontSize: 9, opacity: 0.8 }}>
                            {s.time}
                          </div>

                          {s.status === "pending_approval" ? (
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                marginTop: 1,
                              }}
                            >
                              <span
                                style={{
                                  fontSize: 8,
                                  fontWeight: 700,
                                  color: COLORS.warning,
                                }}
                              >
                                {"\u23F3"} Pending
                              </span>
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDropShift(s.id);
                                }}
                                title="Unassign"
                                style={{
                                  fontSize: 11,
                                  color: COLORS.error,
                                  cursor: "pointer",
                                  fontWeight: 700,
                                  lineHeight: 1,
                                }}
                              >
                                {"\u00D7"}
                              </span>
                            </div>
                          ) : emp ? (
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                marginTop: 1,
                              }}
                            >
                              <span
                                style={{ fontSize: 9, fontWeight: 600 }}
                              >
                                {emp.name.split(" ")[0]}
                              </span>
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDropShift(s.id);
                                }}
                                title="Unassign"
                                style={{
                                  fontSize: 11,
                                  color: COLORS.error,
                                  cursor: "pointer",
                                  fontWeight: 700,
                                  lineHeight: 1,
                                }}
                              >
                                {"\u00D7"}
                              </span>
                            </div>
                          ) : (
                            <div
                              style={{
                                fontSize: 9,
                                fontStyle: "italic",
                                marginTop: 1,
                              }}
                            >
                              {"\u2713"} Open
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* ── List View ── */}
      {view === "list" && (
        <Card>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 16,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 15 }}>
              Available &amp; Assigned Shifts
            </div>
            <div style={{ display: "flex", gap: 4 }}>
              {["All", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
                <Button
                  key={d}
                  variant={filterDay === d ? "primary" : "ghost"}
                  style={{ padding: "4px 10px", fontSize: 12 }}
                  onClick={() => setFilterDay(d)}
                >
                  {d}
                </Button>
              ))}
            </div>
          </div>

          <Table
            columns={[
              {
                label: "Day",
                key: "day",
                render: (r) => (
                  <span style={{ fontWeight: 600 }}>{r.day}</span>
                ),
              },
              { label: "Date", key: "date" },
              {
                label: "Shift",
                render: (r) => (
                  <span
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: r.color,
                        display: "inline-block",
                      }}
                    />
                    {r.label}
                  </span>
                ),
              },
              { label: "Time", key: "time" },
              {
                label: "Hours",
                render: (r) => (
                  <span style={{ fontWeight: 600 }}>{r.hours}h</span>
                ),
              },
              {
                label: "Status",
                render: (r) => (
                  <Badge
                    text={
                      r.status === "open"
                        ? "Open"
                        : r.status === "pending_approval"
                        ? "Pending"
                        : "Assigned"
                    }
                    color={
                      r.status === "open"
                        ? COLORS.success
                        : r.status === "pending_approval"
                        ? COLORS.warning
                        : COLORS.primary
                    }
                  />
                ),
              },
              {
                label: "Assigned To",
                render: (r) => {
                  const emp = r.assignedTo ? empById[r.assignedTo] : null;
                  return emp ? (
                    <span
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <span
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: "50%",
                          background: COLORS.partTime,
                          color: "#fff",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 9,
                          fontWeight: 600,
                        }}
                      >
                        {emp.name.charAt(0)}
                      </span>
                      {emp.name}
                    </span>
                  ) : (
                    <span
                      style={{
                        color: COLORS.textSecondary,
                        fontStyle: "italic",
                      }}
                    >
                      — Unassigned
                    </span>
                  );
                },
              },
              {
                label: "Action",
                render: (r) => (
                  <div
                    style={{
                      display: "flex",
                      gap: 4,
                      alignItems: "center",
                    }}
                  >
                    {r.status === "open" ? (
                      <select
                        style={{
                          padding: "4px 8px",
                          borderRadius: 6,
                          border: `1px solid ${COLORS.border}`,
                          fontSize: 12,
                          cursor: "pointer",
                        }}
                        onChange={(e) => {
                          if (e.target.value)
                            onClaimShift(r.id, Number(e.target.value));
                          e.target.value = "";
                        }}
                      >
                        <option value="">Assign...</option>
                        {ptEmps.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name}
                          </option>
                        ))}
                      </select>
                    ) : r.status === "pending_approval" ? (
                      <>
                        <Button
                          style={{
                            padding: "4px 10px",
                            fontSize: 11,
                            background: COLORS.success,
                            color: "#fff",
                          }}
                          onClick={() => onApproveShift(r.id)}
                        >
                          Approve
                        </Button>
                        <Button
                          variant="ghost"
                          style={{
                            padding: "4px 10px",
                            fontSize: 11,
                            color: COLORS.error,
                          }}
                          onClick={() => onRejectShift(r.id)}
                        >
                          Reject
                        </Button>
                        <Button
                          variant="ghost"
                          style={{ padding: "4px 10px", fontSize: 11 }}
                          onClick={() => onDropShift(r.id)}
                        >
                          Unassign
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="ghost"
                        style={{ padding: "4px 10px", fontSize: 12 }}
                        onClick={() => onDropShift(r.id)}
                      >
                        Release
                      </Button>
                    )}
                    <button
                      onClick={() => onDeleteShift(r.id)}
                      title="Delete shift"
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        color: COLORS.textSecondary,
                        fontSize: 16,
                        padding: "2px 6px",
                        borderRadius: 4,
                        lineHeight: 1,
                      }}
                      onMouseOver={(e) =>
                        (e.target.style.color = COLORS.error)
                      }
                      onMouseOut={(e) =>
                        (e.target.style.color = COLORS.textSecondary)
                      }
                    >
                      {"\u00D7"}
                    </button>
                  </div>
                ),
              },
            ]}
            data={filteredShifts}
          />
        </Card>
      )}
    </div>
  );
};

export default ShiftsScreen;
