import React, { useState } from "react";
import { COLORS } from "./shared/Colors";
import Card from "./shared/Card";
import Badge from "./shared/Badge";
import Button from "./shared/Button";
import PageHeader from "./shared/PageHeader";
import RolesScreen from "./RolesScreen";

const COMPANY_FIELDS = [
  ["Restaurant Name", "QualSharp Restaurant"],
  ["Currency", "USD ($)"],
  ["Timezone", "America/New_York"],
  ["Pay Period", "Monthly"],
  ["Business Type", "Restaurant / Food Service"],
];

const OT_RULES = [
  { name: "Standard OT", threshold: "40 hrs/week", multiplier: "1.5x" },
  {
    name: "Weekend OT",
    threshold: "Any weekend hours",
    multiplier: "1.75x",
  },
  {
    name: "Holiday OT",
    threshold: "Any holiday hours",
    multiplier: "2.0x",
  },
];

const TABS = [
  { key: "company", label: "Company Profile" },
  { key: "roles", label: "Roles & Access" },
];

const CompanyProfileTab = () => (
  <>
    <PageHeader
      title="Company Settings"
      subtitle="Configure QualPay for your organization"
    />
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 16,
      }}
    >
      {/* Company Profile */}
      <Card>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>
          Company Profile
        </div>
        {COMPANY_FIELDS.map(([k, v]) => (
          <div key={k} style={{ marginBottom: 14 }}>
            <label
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: COLORS.textSecondary,
                display: "block",
                marginBottom: 4,
              }}
            >
              {k}
            </label>
            <input
              defaultValue={v}
              style={{
                width: "100%",
                padding: "10px 12px",
                border: `1.5px solid ${COLORS.border}`,
                borderRadius: 8,
                fontSize: 14,
                boxSizing: "border-box",
              }}
            />
          </div>
        ))}
        <Button style={{ marginTop: 8 }}>Save Changes</Button>
      </Card>

      {/* Overtime Rules */}
      <Card>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>
          Overtime Rules
        </div>
        {OT_RULES.map((r) => (
          <div
            key={r.name}
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "12px 0",
              borderBottom: `1px solid ${COLORS.border}`,
            }}
          >
            <div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{r.name}</div>
              <div
                style={{ fontSize: 12, color: COLORS.textSecondary }}
              >
                {r.threshold}
              </div>
            </div>
            <Badge text={r.multiplier} color={COLORS.accent} />
          </div>
        ))}
        <Button variant="secondary" style={{ marginTop: 12 }}>
          Add OT Rule
        </Button>
      </Card>
    </div>
  </>
);

const SettingsScreen = () => {
  const [activeTab, setActiveTab] = useState("company");

  return (
    <div>
      {/* Tab Switcher */}
      <div
        style={{
          display: "flex",
          gap: 4,
          marginBottom: 24,
          background: COLORS.border + "60",
          borderRadius: 10,
          padding: 4,
          width: "fit-content",
        }}
      >
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            style={{
              padding: "10px 24px",
              borderRadius: 8,
              border: "none",
              background: activeTab === tab.key ? COLORS.surface : "transparent",
              color: activeTab === tab.key ? COLORS.primary : COLORS.textSecondary,
              fontWeight: activeTab === tab.key ? 700 : 500,
              fontSize: 14,
              cursor: "pointer",
              transition: "all 0.2s",
              boxShadow:
                activeTab === tab.key
                  ? "0 1px 3px rgba(0,0,0,0.1)"
                  : "none",
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === "company" && <CompanyProfileTab />}
      {activeTab === "roles" && <RolesScreen />}
    </div>
  );
};

export default SettingsScreen;
