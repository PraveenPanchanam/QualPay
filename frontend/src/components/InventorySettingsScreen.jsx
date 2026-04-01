import React, { useState, useEffect, useCallback } from "react";
import { COLORS } from "./shared/Colors";
import Card from "./shared/Card";
import PageHeader from "./shared/PageHeader";
import { api } from "../api/client";

/* ─── Styles ─── */
const labelStyle = {
  fontSize: 12,
  fontWeight: 600,
  color: COLORS.textSecondary,
  display: "block",
  marginBottom: 4,
};

const inputStyle = {
  width: "100%",
  padding: "10px 12px 10px 38px",
  border: `1.5px solid ${COLORS.border}`,
  borderRadius: 8,
  fontSize: 14,
  boxSizing: "border-box",
  fontFamily: "inherit",
};

const sectionTitleStyle = {
  fontSize: 16,
  fontWeight: 600,
  marginBottom: 4,
  color: COLORS.textPrimary,
};

const sectionSubtitleStyle = {
  fontSize: 13,
  color: COLORS.textSecondary,
  marginBottom: 20,
};

const btnBase = {
  padding: "10px 20px",
  borderRadius: 8,
  fontSize: 14,
  fontWeight: 600,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  transition: "opacity 0.2s",
};

const statusDot = (configured) => ({
  width: 10,
  height: 10,
  borderRadius: "50%",
  background: configured ? "#2E7D32" : "#ccc",
  display: "inline-block",
  marginRight: 8,
  flexShrink: 0,
});

/* ─── Toggle switch ─── */
const Toggle = ({ checked, onChange }) => (
  <div
    onClick={() => onChange(!checked)}
    style={{
      width: 44,
      height: 24,
      borderRadius: 12,
      background: checked ? COLORS.primary : "#ccc",
      cursor: "pointer",
      position: "relative",
      transition: "background 0.2s",
      flexShrink: 0,
    }}
  >
    <div
      style={{
        width: 20,
        height: 20,
        borderRadius: "50%",
        background: "#fff",
        position: "absolute",
        top: 2,
        left: checked ? 22 : 2,
        transition: "left 0.2s",
        boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
      }}
    />
  </div>
);

/* ─── Spinner ─── */
const Spinner = () => (
  <span
    style={{
      display: "inline-block",
      width: 16,
      height: 16,
      border: `2px solid ${COLORS.border}`,
      borderTopColor: COLORS.primary,
      borderRadius: "50%",
      animation: "inv-spin 0.6s linear infinite",
    }}
  />
);

/* ═══════════════════════════════════════════════════════════
   Inventory Settings Screen
   ═══════════════════════════════════════════════════════════ */
const InventorySettingsScreen = () => {
  const [apiKey, setApiKey] = useState("");
  const [keyConfigured, setKeyConfigured] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null); // { ok, msg }
  const [saveResult, setSaveResult] = useState(null); // { ok, msg }
  const [googleApiKey, setGoogleApiKey] = useState("");
  const [googleKeyConfigured, setGoogleKeyConfigured] = useState(false);
  const [googleTesting, setGoogleTesting] = useState(false);
  const [googleTestResult, setGoogleTestResult] = useState(null);
  const [googleSaveResult, setGoogleSaveResult] = useState(null);
  const [autoCreateVendors, setAutoCreateVendors] = useState(true);
  const [autoCreateItems, setAutoCreateItems] = useState(true);
  const [loading, setLoading] = useState(true);

  /* Clear status messages after 5 seconds */
  const autoClear = useCallback((setter) => {
    const timer = setTimeout(() => setter(null), 5000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (testResult) return autoClear(setTestResult);
  }, [testResult, autoClear]);

  useEffect(() => {
    if (saveResult) return autoClear(setSaveResult);
  }, [saveResult, autoClear]);

  useEffect(() => {
    if (googleTestResult) return autoClear(setGoogleTestResult);
  }, [googleTestResult, autoClear]);

  useEffect(() => {
    if (googleSaveResult) return autoClear(setGoogleSaveResult);
  }, [googleSaveResult, autoClear]);

  /* Load existing settings */
  useEffect(() => {
    (async () => {
      try {
        const settings = await api.get("/settings");
        const map = {};
        settings.forEach((s) => {
          map[s.key] = s.value;
        });

        if (map.anthropic_api_key) {
          setApiKey(map.anthropic_api_key); // masked value from server
          setKeyConfigured(true);
        }
        if (map.google_api_key) {
          setGoogleApiKey(map.google_api_key); // masked value from server
          setGoogleKeyConfigured(true);
        }
        if (map.auto_create_vendors !== undefined) {
          setAutoCreateVendors(map.auto_create_vendors === "true");
        }
        if (map.auto_create_items !== undefined) {
          setAutoCreateItems(map.auto_create_items === "true");
        }
      } catch (err) {
        console.error("Failed to load settings:", err);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  /* Test API key connection */
  const handleTestConnection = async () => {
    if (!apiKey.trim()) {
      setTestResult({ ok: false, msg: "Please enter an API key first." });
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.post("/settings/test-api-key", { key: apiKey });
      setTestResult({ ok: true, msg: res.message || "Connected successfully!" });
    } catch (err) {
      setTestResult({ ok: false, msg: err.message || "Connection failed." });
    } finally {
      setTesting(false);
    }
  };

  /* Save API key */
  const handleSaveKey = async () => {
    if (!apiKey.trim()) {
      setSaveResult({ ok: false, msg: "Please enter an API key." });
      return;
    }
    try {
      await api.put("/settings/anthropic_api_key", {
        value: apiKey,
        isSensitive: true,
      });
      setKeyConfigured(true);
      setSaveResult({ ok: true, msg: "API key saved successfully!" });
    } catch (err) {
      setSaveResult({ ok: false, msg: err.message || "Failed to save." });
    }
  };

  /* Test Google API key connection */
  const handleTestGoogleConnection = async () => {
    if (!googleApiKey.trim()) {
      setGoogleTestResult({ ok: false, msg: "Please enter a Google API key first." });
      return;
    }
    setGoogleTesting(true);
    setGoogleTestResult(null);
    try {
      // Save key first, then try listing root to verify it works
      await api.put("/settings/google_api_key", {
        value: googleApiKey,
        isSensitive: true,
      });
      const res = await api.get("/gdrive/folder/root");
      setGoogleTestResult({ ok: true, msg: "Connected to Google Drive successfully!" });
    } catch (err) {
      setGoogleTestResult({ ok: false, msg: err.message || "Connection failed. Check your API key." });
    } finally {
      setGoogleTesting(false);
    }
  };

  /* Save Google API key */
  const handleSaveGoogleKey = async () => {
    if (!googleApiKey.trim()) {
      setGoogleSaveResult({ ok: false, msg: "Please enter a Google API key." });
      return;
    }
    try {
      await api.put("/settings/google_api_key", {
        value: googleApiKey,
        isSensitive: true,
      });
      setGoogleKeyConfigured(true);
      setGoogleSaveResult({ ok: true, msg: "Google API key saved successfully!" });
    } catch (err) {
      setGoogleSaveResult({ ok: false, msg: err.message || "Failed to save." });
    }
  };

  /* Save a toggle setting */
  const handleToggle = async (key, value, setter) => {
    setter(value);
    try {
      await api.put(`/settings/${key}`, {
        value: String(value),
        isSensitive: false,
      });
    } catch (err) {
      console.error(`Failed to save ${key}:`, err);
      setter(!value); // revert on failure
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 24, textAlign: "center", color: COLORS.textSecondary }}>
        Loading settings...
      </div>
    );
  }

  return (
    <div>
      {/* Inject keyframe for spinner */}
      <style>{`@keyframes inv-spin { to { transform: rotate(360deg); } }`}</style>

      <PageHeader
        title="Inventory Settings"
        subtitle="Configure inventory module preferences and integrations"
      />

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        {/* ── API Configuration Card ── */}
        <Card>
          <div style={sectionTitleStyle}>API Configuration</div>
          <div style={sectionSubtitleStyle}>
            Configure external service connections for receipt scanning
          </div>

          {/* Status indicator */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              marginBottom: 16,
              fontSize: 13,
              color: keyConfigured ? "#2E7D32" : COLORS.textSecondary,
            }}
          >
            <span style={statusDot(keyConfigured)} />
            {keyConfigured ? "Configured" : "Not configured"}
          </div>

          {/* Anthropic API Key */}
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>Anthropic API Key (for Receipt Scanning)</label>
            <div style={{ position: "relative" }}>
              {/* Lock icon */}
              <span
                style={{
                  position: "absolute",
                  left: 12,
                  top: "50%",
                  transform: "translateY(-50%)",
                  fontSize: 15,
                  color: COLORS.textSecondary,
                  pointerEvents: "none",
                }}
              >
                {"\uD83D\uDD12"}
              </span>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => {
                  setApiKey(e.target.value);
                  // If user edits, clear configured status if it was a masked value
                }}
                placeholder="sk-ant-..."
                style={inputStyle}
              />
            </div>
            <div style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 4 }}>
              Get your API key from{" "}
              <a
                href="https://console.anthropic.com"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: COLORS.primary }}
              >
                console.anthropic.com
              </a>
            </div>
          </div>

          {/* Action buttons */}
          <div style={{ display: "flex", gap: 10, marginBottom: 8 }}>
            <button
              onClick={handleTestConnection}
              disabled={testing}
              style={{
                ...btnBase,
                background: "transparent",
                color: COLORS.primary,
                border: `1.5px solid ${COLORS.primary}`,
                opacity: testing ? 0.7 : 1,
              }}
              onMouseEnter={(e) => { if (!testing) e.target.style.opacity = 0.85; }}
              onMouseLeave={(e) => { e.target.style.opacity = testing ? 0.7 : 1; }}
            >
              {testing && <Spinner />}
              Test Connection
            </button>
            <button
              onClick={handleSaveKey}
              style={{
                ...btnBase,
                background: COLORS.primary,
                color: "#fff",
                border: "none",
              }}
              onMouseEnter={(e) => (e.target.style.opacity = 0.85)}
              onMouseLeave={(e) => (e.target.style.opacity = 1)}
            >
              Save Key
            </button>
          </div>

          {/* Status messages */}
          {testResult && (
            <div
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: testResult.ok ? "#2E7D32" : COLORS.error,
                marginTop: 4,
              }}
            >
              {testResult.msg}
            </div>
          )}
          {saveResult && (
            <div
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: saveResult.ok ? "#2E7D32" : COLORS.error,
                marginTop: 4,
              }}
            >
              {saveResult.msg}
            </div>
          )}
        </Card>

        {/* ── Google Drive API Key Card ── */}
        <Card>
          <div style={sectionTitleStyle}>Google Drive Integration</div>
          <div style={sectionSubtitleStyle}>
            Connect to Google Drive for batch receipt scanning from folders
          </div>

          {/* Status indicator */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              marginBottom: 16,
              fontSize: 13,
              color: googleKeyConfigured ? "#2E7D32" : COLORS.textSecondary,
            }}
          >
            <span style={statusDot(googleKeyConfigured)} />
            {googleKeyConfigured ? "Configured" : "Not configured"}
          </div>

          {/* Google API Key */}
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>Google Drive API Key</label>
            <div style={{ position: "relative" }}>
              <span
                style={{
                  position: "absolute",
                  left: 12,
                  top: "50%",
                  transform: "translateY(-50%)",
                  fontSize: 15,
                  color: COLORS.textSecondary,
                  pointerEvents: "none",
                }}
              >
                {"\uD83D\uDD12"}
              </span>
              <input
                type="password"
                value={googleApiKey}
                onChange={(e) => setGoogleApiKey(e.target.value)}
                placeholder="AIza..."
                style={inputStyle}
              />
            </div>
            <div style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 4 }}>
              Get your API key from{" "}
              <a
                href="https://console.cloud.google.com/apis/credentials"
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: COLORS.primary }}
              >
                Google Cloud Console
              </a>
              {" "}(enable Drive API)
            </div>
          </div>

          {/* Action buttons */}
          <div style={{ display: "flex", gap: 10, marginBottom: 8 }}>
            <button
              onClick={handleTestGoogleConnection}
              disabled={googleTesting}
              style={{
                ...btnBase,
                background: "transparent",
                color: COLORS.primary,
                border: `1.5px solid ${COLORS.primary}`,
                opacity: googleTesting ? 0.7 : 1,
              }}
              onMouseEnter={(e) => { if (!googleTesting) e.target.style.opacity = 0.85; }}
              onMouseLeave={(e) => { e.target.style.opacity = googleTesting ? 0.7 : 1; }}
            >
              {googleTesting && <Spinner />}
              Test Connection
            </button>
            <button
              onClick={handleSaveGoogleKey}
              style={{
                ...btnBase,
                background: COLORS.primary,
                color: "#fff",
                border: "none",
              }}
              onMouseEnter={(e) => (e.target.style.opacity = 0.85)}
              onMouseLeave={(e) => (e.target.style.opacity = 1)}
            >
              Save Key
            </button>
          </div>

          {/* Status messages */}
          {googleTestResult && (
            <div
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: googleTestResult.ok ? "#2E7D32" : COLORS.error,
                marginTop: 4,
              }}
            >
              {googleTestResult.msg}
            </div>
          )}
          {googleSaveResult && (
            <div
              style={{
                fontSize: 13,
                fontWeight: 500,
                color: googleSaveResult.ok ? "#2E7D32" : COLORS.error,
                marginTop: 4,
              }}
            >
              {googleSaveResult.msg}
            </div>
          )}
        </Card>

        {/* ── General Settings Card ── */}
        <Card>
          <div style={sectionTitleStyle}>Receipt Processing</div>
          <div style={sectionSubtitleStyle}>
            Control how receipts are processed and categorized
          </div>

          {/* Auto-create vendors toggle */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "14px 0",
              borderBottom: `1px solid ${COLORS.border}`,
            }}
          >
            <div>
              <div style={{ fontWeight: 600, fontSize: 14, color: COLORS.textPrimary }}>
                Auto-create new vendors from receipts
              </div>
              <div style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 2 }}>
                Automatically add unrecognized vendors when scanning receipts
              </div>
            </div>
            <Toggle
              checked={autoCreateVendors}
              onChange={(val) => handleToggle("auto_create_vendors", val, setAutoCreateVendors)}
            />
          </div>

          {/* Auto-create items toggle */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "14px 0",
            }}
          >
            <div>
              <div style={{ fontWeight: 600, fontSize: 14, color: COLORS.textPrimary }}>
                Auto-create new items from receipts
              </div>
              <div style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 2 }}>
                Automatically add unrecognized items when scanning receipts
              </div>
            </div>
            <Toggle
              checked={autoCreateItems}
              onChange={(val) => handleToggle("auto_create_items", val, setAutoCreateItems)}
            />
          </div>
        </Card>
      </div>
    </div>
  );
};

export default InventorySettingsScreen;
