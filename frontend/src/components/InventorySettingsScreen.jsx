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

  // Google Drive Auto-Sweep state
  const [gdriveFolders, setGdriveFolders] = useState([]); // [{folderId, name, addedAt}]
  const [newFolderUrl, setNewFolderUrl] = useState("");
  const [addingFolder, setAddingFolder] = useState(false);
  const [addFolderResult, setAddFolderResult] = useState(null);
  const [autoSweepEnabled, setAutoSweepEnabled] = useState(false);
  const [sweepInterval, setSweepInterval] = useState("1h");
  const [sweeping, setSweeping] = useState(false);
  const [sweepResult, setSweepResult] = useState(null);
  const [sweepStatus, setSweepStatus] = useState(null);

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

  useEffect(() => {
    if (addFolderResult) return autoClear(setAddFolderResult);
  }, [addFolderResult, autoClear]);

  useEffect(() => {
    if (sweepResult) {
      const timer = setTimeout(() => setSweepResult(null), 10000);
      return () => clearTimeout(timer);
    }
  }, [sweepResult]);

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
        if (map.gdrive_folders) {
          try {
            setGdriveFolders(JSON.parse(map.gdrive_folders));
          } catch {}
        }
        if (map.gdrive_auto_sweep !== undefined) {
          setAutoSweepEnabled(map.gdrive_auto_sweep === "true");
        }
        if (map.gdrive_sweep_interval) {
          setSweepInterval(map.gdrive_sweep_interval);
        }
      } catch (err) {
        console.error("Failed to load settings:", err);
      } finally {
        setLoading(false);
      }

      // Load sweep status
      try {
        const status = await api.get("/gdrive/sweep-status");
        setSweepStatus(status);
      } catch {}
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

  /* Extract folder ID from Google Drive URL */
  const extractFolderId = (url) => {
    if (!url) return null;
    // Match: https://drive.google.com/drive/folders/FOLDER_ID or bare folder ID
    const match = url.match(/\/folders\/([a-zA-Z0-9_-]+)/);
    if (match) return match[1];
    // Try bare ID (no URL)
    if (/^[a-zA-Z0-9_-]{10,}$/.test(url.trim())) return url.trim();
    return null;
  };

  /* Save folders to settings */
  const saveFolders = async (folders) => {
    try {
      await api.put("/settings/gdrive_folders", {
        value: JSON.stringify(folders),
        isSensitive: false,
      });
    } catch (err) {
      console.error("Failed to save folders:", err);
    }
  };

  /* Add a new folder */
  const handleAddFolder = async () => {
    const folderId = extractFolderId(newFolderUrl);
    if (!folderId) {
      setAddFolderResult({ ok: false, msg: "Invalid Google Drive folder URL or ID." });
      return;
    }
    if (gdriveFolders.some((f) => f.folderId === folderId)) {
      setAddFolderResult({ ok: false, msg: "This folder is already added." });
      return;
    }
    setAddingFolder(true);
    setAddFolderResult(null);
    try {
      // Verify the folder is accessible
      const res = await api.get(`/gdrive/folder/${folderId}`);
      const folderName = `Folder (${res.files?.length || 0} files)`;
      const updated = [...gdriveFolders, { folderId, name: folderName, addedAt: new Date().toISOString().split("T")[0] }];
      setGdriveFolders(updated);
      await saveFolders(updated);
      setNewFolderUrl("");
      setAddFolderResult({ ok: true, msg: `Folder verified and added (${res.files?.length || 0} files found).` });
    } catch (err) {
      setAddFolderResult({ ok: false, msg: err.message || "Failed to verify folder. Check the URL and sharing settings." });
    } finally {
      setAddingFolder(false);
    }
  };

  /* Remove a folder */
  const handleRemoveFolder = async (folderId) => {
    const updated = gdriveFolders.filter((f) => f.folderId !== folderId);
    setGdriveFolders(updated);
    await saveFolders(updated);
  };

  /* Toggle auto-sweep */
  const handleAutoSweepToggle = async (val) => {
    setAutoSweepEnabled(val);
    try {
      await api.put("/settings/gdrive_auto_sweep", {
        value: String(val),
        isSensitive: false,
      });
    } catch (err) {
      console.error("Failed to save auto-sweep setting:", err);
      setAutoSweepEnabled(!val);
    }
  };

  /* Change sweep interval */
  const handleIntervalChange = async (val) => {
    setSweepInterval(val);
    try {
      await api.put("/settings/gdrive_sweep_interval", {
        value: val,
        isSensitive: false,
      });
    } catch (err) {
      console.error("Failed to save interval:", err);
    }
  };

  /* Live sweep progress */
  const [sweepLive, setSweepLive] = useState(null);

  /* Run sweep now — fires the request and starts polling progress */
  const handleRunSweep = async () => {
    setSweeping(true);
    setSweepResult(null);
    setSweepLive(null);

    // Start polling progress immediately
    const pollInterval = setInterval(async () => {
      try {
        const progress = await api.get("/gdrive/sweep-progress");
        setSweepLive(progress);
        if (!progress.running && progress.completedAt) {
          clearInterval(pollInterval);
        }
      } catch {}
    }, 2000);

    try {
      const result = await api.post("/gdrive/auto-sweep", {});
      setSweepResult({ ok: true, data: result });
      try {
        const status = await api.get("/gdrive/sweep-status");
        setSweepStatus(status);
      } catch {}
    } catch (err) {
      setSweepResult({ ok: false, msg: err.message || "Sweep failed." });
    } finally {
      clearInterval(pollInterval);
      // One final progress fetch
      try {
        const progress = await api.get("/gdrive/sweep-progress");
        setSweepLive(progress);
      } catch {}
      setSweeping(false);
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

        {/* ── Google Drive Auto-Sweep Card ── */}
        <Card style={{ gridColumn: "1 / -1" }}>
          <div style={sectionTitleStyle}>Google Drive Auto-Sweep</div>
          <div style={sectionSubtitleStyle}>
            Automatically scan new receipts from linked Google Drive folders
          </div>

          {/* Linked Folders */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontWeight: 600, fontSize: 14, color: COLORS.textPrimary, marginBottom: 10 }}>
              Linked Folders
            </div>
            {gdriveFolders.length === 0 ? (
              <div style={{ fontSize: 13, color: COLORS.textSecondary, padding: "12px 0" }}>
                No folders linked yet. Add a Google Drive folder URL below to get started.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {gdriveFolders.map((folder) => (
                  <div
                    key={folder.folderId}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "10px 14px",
                      background: "#f8f9fb",
                      borderRadius: 8,
                      border: `1px solid ${COLORS.border}`,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, color: COLORS.textPrimary }}>
                        {folder.name || "Unnamed Folder"}
                      </div>
                      <div style={{ fontSize: 11, color: COLORS.textSecondary, marginTop: 2, fontFamily: "monospace" }}>
                        {folder.folderId}
                      </div>
                      <div style={{ fontSize: 11, color: COLORS.textSecondary, marginTop: 2 }}>
                        Added: {folder.addedAt || "unknown"}
                      </div>
                    </div>
                    <button
                      onClick={() => handleRemoveFolder(folder.folderId)}
                      style={{
                        background: "transparent",
                        border: `1px solid ${COLORS.error}`,
                        color: COLORS.error,
                        padding: "4px 12px",
                        borderRadius: 6,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: "pointer",
                        marginLeft: 12,
                        flexShrink: 0,
                      }}
                      onMouseEnter={(e) => (e.target.style.opacity = 0.7)}
                      onMouseLeave={(e) => (e.target.style.opacity = 1)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add Folder */}
          <div style={{ marginBottom: 20, paddingBottom: 20, borderBottom: `1px solid ${COLORS.border}` }}>
            <div style={{ fontWeight: 600, fontSize: 14, color: COLORS.textPrimary, marginBottom: 8 }}>
              Add Folder
            </div>
            <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <input
                  type="text"
                  value={newFolderUrl}
                  onChange={(e) => setNewFolderUrl(e.target.value)}
                  placeholder="Paste Google Drive folder URL or ID..."
                  style={{
                    ...inputStyle,
                    paddingLeft: 12,
                  }}
                />
                <div style={{ fontSize: 11, color: COLORS.textSecondary, marginTop: 4 }}>
                  Example: https://drive.google.com/drive/folders/1dwMJelOgcjJGzC...
                </div>
              </div>
              <button
                onClick={handleAddFolder}
                disabled={addingFolder || !newFolderUrl.trim()}
                style={{
                  ...btnBase,
                  background: COLORS.primary,
                  color: "#fff",
                  border: "none",
                  opacity: addingFolder || !newFolderUrl.trim() ? 0.6 : 1,
                  whiteSpace: "nowrap",
                  marginTop: 0,
                }}
                onMouseEnter={(e) => { if (!addingFolder && newFolderUrl.trim()) e.target.style.opacity = 0.85; }}
                onMouseLeave={(e) => { e.target.style.opacity = addingFolder || !newFolderUrl.trim() ? 0.6 : 1; }}
              >
                {addingFolder && <Spinner />}
                Verify & Add
              </button>
            </div>
            {addFolderResult && (
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 500,
                  color: addFolderResult.ok ? "#2E7D32" : COLORS.error,
                  marginTop: 8,
                }}
              >
                {addFolderResult.msg}
              </div>
            )}
          </div>

          {/* Auto-Sweep Controls */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
            {/* Auto-Sweep toggle */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "14px 16px",
                background: "#f8f9fb",
                borderRadius: 8,
                border: `1px solid ${COLORS.border}`,
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: 14, color: COLORS.textPrimary }}>
                  Auto-Sweep
                </div>
                <div style={{ fontSize: 12, color: COLORS.textSecondary, marginTop: 2 }}>
                  Periodically check for new receipts
                </div>
              </div>
              <Toggle checked={autoSweepEnabled} onChange={handleAutoSweepToggle} />
            </div>

            {/* Sweep Interval */}
            <div
              style={{
                padding: "14px 16px",
                background: "#f8f9fb",
                borderRadius: 8,
                border: `1px solid ${COLORS.border}`,
              }}
            >
              <div style={{ fontWeight: 600, fontSize: 14, color: COLORS.textPrimary, marginBottom: 8 }}>
                Sweep Interval
              </div>
              <select
                value={sweepInterval}
                onChange={(e) => handleIntervalChange(e.target.value)}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  border: `1.5px solid ${COLORS.border}`,
                  borderRadius: 8,
                  fontSize: 14,
                  fontFamily: "inherit",
                  background: "#fff",
                  cursor: "pointer",
                }}
              >
                <option value="30m">Every 30 minutes</option>
                <option value="1h">Every 1 hour</option>
                <option value="6h">Every 6 hours</option>
                <option value="12h">Every 12 hours</option>
                <option value="24h">Daily</option>
              </select>
            </div>
          </div>

          {/* Run Sweep Now */}
          <div style={{ marginBottom: 16 }}>
            <button
              onClick={handleRunSweep}
              disabled={sweeping || gdriveFolders.length === 0}
              style={{
                ...btnBase,
                background: "#2E7D32",
                color: "#fff",
                border: "none",
                opacity: sweeping || gdriveFolders.length === 0 ? 0.6 : 1,
              }}
              onMouseEnter={(e) => { if (!sweeping && gdriveFolders.length > 0) e.target.style.opacity = 0.85; }}
              onMouseLeave={(e) => { e.target.style.opacity = sweeping || gdriveFolders.length === 0 ? 0.6 : 1; }}
            >
              {sweeping && <Spinner />}
              {sweeping ? "Sweeping..." : "Run Sweep Now"}
            </button>
          </div>

          {/* Live Progress Panel — shown during sweep */}
          {sweepLive && sweepLive.running && (
            <div style={{
              padding: 16, marginBottom: 16, borderRadius: 10,
              background: COLORS.primary + '08', border: `2px solid ${COLORS.primary}30`,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.primary }}>
                  Scanning in progress...
                </div>
                <div style={{ fontSize: 13, color: COLORS.textSecondary }}>
                  File {sweepLive.currentFile} of {sweepLive.totalFiles}
                </div>
              </div>

              {/* Progress bar */}
              <div style={{ height: 8, background: '#e0e0e0', borderRadius: 4, marginBottom: 12, overflow: 'hidden' }}>
                <div style={{
                  height: '100%', borderRadius: 4,
                  background: COLORS.primary,
                  width: sweepLive.totalFiles > 0 ? `${(sweepLive.currentFile / sweepLive.totalFiles) * 100}%` : '0%',
                  transition: 'width 0.5s ease',
                }} />
              </div>

              {/* Current file */}
              <div style={{ fontSize: 13, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{
                  display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
                  background: sweepLive.currentStatus === 'scanning' ? '#FF6F00' : sweepLive.currentStatus === 'saving' ? '#2E7D32' : sweepLive.currentStatus.startsWith('retrying') ? '#E65100' : COLORS.primary,
                  animation: 'pulse 1s infinite',
                }} />
                <strong>{sweepLive.currentFileName}</strong>
                <span style={{ color: COLORS.textSecondary }}>— {sweepLive.currentStatus}</span>
              </div>

              {/* Completed files list */}
              {sweepLive.results && sweepLive.results.length > 0 && (
                <div style={{ maxHeight: 200, overflowY: 'auto', fontSize: 12 }}>
                  {sweepLive.results.map((r, i) => (
                    <div key={i} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '6px 8px', borderBottom: `1px solid ${COLORS.border}`,
                      background: r.status === 'failed' ? COLORS.error + '08' : 'transparent',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{
                          fontSize: 14,
                          color: r.status === 'failed' ? COLORS.error : r.score >= 80 ? '#2E7D32' : '#FF6F00',
                        }}>
                          {r.status === 'failed' ? '✗' : r.score >= 80 ? '✓' : '⚠'}
                        </span>
                        <span>{r.fileName}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: COLORS.textSecondary }}>
                        {r.vendor && <span>{r.vendor}</span>}
                        {r.total > 0 && <span>${Number(r.total).toFixed(2)}</span>}
                        <span style={{
                          padding: '2px 8px', borderRadius: 10, fontSize: 11, fontWeight: 600,
                          background: r.score >= 80 ? '#2E7D3220' : r.score >= 50 ? '#FF6F0020' : COLORS.error + '20',
                          color: r.score >= 80 ? '#2E7D32' : r.score >= 50 ? '#FF6F00' : COLORS.error,
                        }}>
                          {r.score ?? '—'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Sweep complete result */}
          {sweepResult && (
            <div style={{
              fontSize: 13, fontWeight: 500, marginBottom: 16, padding: '10px 16px', borderRadius: 8,
              background: sweepResult.ok ? '#2E7D3210' : COLORS.error + '10',
              border: `1px solid ${sweepResult.ok ? '#2E7D3230' : COLORS.error + '30'}`,
              color: sweepResult.ok ? '#2E7D32' : COLORS.error,
            }}>
              {sweepResult.ok
                ? `Done: ${sweepResult.data.newFilesFound} new files found, ${sweepResult.data.saved} saved, ${sweepResult.data.failed} failed${sweepResult.data.dedupMerged ? `, ${sweepResult.data.dedupMerged} dedup merged` : ""}`
                : sweepResult.msg}
            </div>
          )}

          {/* Sweep Status */}
          <div style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
            {sweepStatus && (
              <div style={{
                flex: 1, minWidth: 240, padding: "12px 16px",
                background: "#f8f9fb", borderRadius: 8, border: `1px solid ${COLORS.border}`,
              }}>
                <div style={{ fontWeight: 600, fontSize: 13, color: COLORS.textPrimary, marginBottom: 6 }}>
                  Sweep Status
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px 16px", fontSize: 12 }}>
                  <div style={{ color: COLORS.textSecondary }}>Configured folders:</div>
                  <div style={{ fontWeight: 600 }}>{sweepStatus.configuredFolders}</div>
                  <div style={{ color: COLORS.textSecondary }}>Total files scanned:</div>
                  <div style={{ fontWeight: 600 }}>{sweepStatus.totalScannedFiles}</div>
                  <div style={{ color: COLORS.textSecondary }}>Failed scans:</div>
                  <div style={{ fontWeight: 600, color: sweepStatus.totalFailedFiles > 0 ? COLORS.error : "inherit" }}>
                    {sweepStatus.totalFailedFiles}
                  </div>
                  <div style={{ color: COLORS.textSecondary }}>Pending new files:</div>
                  <div style={{ fontWeight: 600, color: sweepStatus.pendingNewFiles > 0 ? COLORS.primary : "inherit" }}>
                    {sweepStatus.pendingNewFiles}
                  </div>
                  {sweepStatus.lastSweep && (
                    <>
                      <div style={{ color: COLORS.textSecondary }}>Last sweep:</div>
                      <div style={{ fontWeight: 600 }}>
                        {new Date(sweepStatus.lastSweep.timestamp).toLocaleString()}
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};

export default InventorySettingsScreen;
