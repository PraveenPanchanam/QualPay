import React, { useState } from 'react';
import { COLORS } from './shared/Colors';
import { useAuth } from '../hooks/useAuth';

/**
 * Tenant picker shown right after login when:
 *   - the user is a super admin (has `token` + `tenants` list),
 *   - or the user is multi-tenant (has `preAuthToken` + `tenants`).
 *
 * On select, calls selectTenant(tenantId) which swaps the token and stores
 * the active tenant. Parent (App.jsx) is responsible for routing after success.
 *
 * Props
 * ─────
 * tenants   — array of { id, name, ...? }
 * onPicked  — () => void  (fires after selectTenant resolves)
 * onCancel  — () => void  (optional — lets super admin skip to platform mode)
 */
const TenantPicker = ({ tenants = [], onPicked, onCancel }) => {
  const { selectTenant, isSuperAdmin, logout } = useAuth();
  const [busy, setBusy] = useState(null); // tenantId currently being selected
  const [error, setError] = useState(null);

  const handlePick = async (tenantId) => {
    setError(null);
    setBusy(tenantId);
    try {
      await selectTenant(tenantId);
      if (onPicked) onPicked();
    } catch (err) {
      setError(err?.message || 'Failed to select tenant');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: `linear-gradient(135deg, ${COLORS.primaryDark} 0%, ${COLORS.primaryLight} 100%)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        style={{
          background: COLORS.surface,
          borderRadius: 16,
          padding: 32,
          width: 480,
          maxWidth: '100%',
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        }}
      >
        <div style={{ marginBottom: 20 }}>
          <div
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: COLORS.textPrimary,
            }}
          >
            Choose a Tenant
          </div>
          <div
            style={{
              color: COLORS.textSecondary,
              fontSize: 13,
              marginTop: 4,
            }}
          >
            {isSuperAdmin
              ? 'As super admin you can work inside any tenant, or stay in platform mode.'
              : 'Select which tenant you want to work in for this session.'}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              background: `${COLORS.error}15`,
              border: `1px solid ${COLORS.error}40`,
              color: COLORS.error,
              borderRadius: 8,
              padding: '10px 12px',
              fontSize: 13,
              marginBottom: 16,
            }}
          >
            {error}
          </div>
        )}

        {tenants.length === 0 ? (
          <div
            style={{
              color: COLORS.textSecondary,
              fontSize: 14,
              padding: 24,
              textAlign: 'center',
              border: `1px dashed ${COLORS.border}`,
              borderRadius: 8,
            }}
          >
            No tenants available for your account.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {tenants.map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={busy !== null}
                onClick={() => handlePick(t.id)}
                style={{
                  textAlign: 'left',
                  padding: '12px 16px',
                  borderRadius: 8,
                  border: `1.5px solid ${COLORS.border}`,
                  background: busy === t.id ? '#F3F6FC' : '#fff',
                  cursor: busy !== null ? 'wait' : 'pointer',
                  fontSize: 14,
                  fontWeight: 600,
                  color: COLORS.textPrimary,
                }}
              >
                <div>{t.name || `Tenant #${t.id}`}</div>
                {t.schemaName && (
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 400,
                      color: COLORS.textSecondary,
                      marginTop: 2,
                    }}
                  >
                    schema: {t.schemaName}
                  </div>
                )}
              </button>
            ))}
          </div>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: 20,
            gap: 12,
          }}
        >
          {isSuperAdmin && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              style={{
                background: 'transparent',
                border: `1px solid ${COLORS.border}`,
                color: COLORS.textSecondary,
                padding: '10px 14px',
                borderRadius: 8,
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Stay in Platform Mode
            </button>
          )}
          <button
            type="button"
            onClick={logout}
            style={{
              background: 'transparent',
              border: 'none',
              color: COLORS.textSecondary,
              padding: '10px 4px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              marginLeft: 'auto',
            }}
          >
            Sign out
          </button>
        </div>
      </div>
    </div>
  );
};

export default TenantPicker;
