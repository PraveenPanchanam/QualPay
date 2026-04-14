import React, { useState } from 'react';
import { COLORS } from './shared/Colors';

/**
 * Email/password login screen for the multi-tenant backend.
 *
 * Props
 * ─────
 * onLogin  — async (email, password) => loginResponse
 *            where loginResponse is one of:
 *              { token, user, tenant }           — single-tenant user
 *              { token, user, tenants }          — super admin
 *              { preAuthToken, user, tenants }   — multi-tenant user
 * onResolved — (loginResponse) => void
 *            Called after a successful call to onLogin so the parent App
 *            can decide whether to route to the tenant picker or the app.
 */
const LoginScreen = ({ onLogin, onResolved }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const data = await onLogin(email, password);
      if (onResolved) onResolved(data);
    } catch (err) {
      // Backend returns {error: "..."} with 400/401/403 for failures.
      setError(err?.message || 'Sign in failed');
    } finally {
      setSubmitting(false);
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
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          background: COLORS.surface,
          borderRadius: 16,
          padding: 40,
          width: 420,
          boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div
            style={{
              fontSize: 36,
              fontWeight: 800,
              color: COLORS.primary,
              letterSpacing: -1,
            }}
          >
            QualPay
          </div>
          <div style={{ color: COLORS.textSecondary, fontSize: 14, marginTop: 4 }}>
            Sign in to your tenant
          </div>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: COLORS.textSecondary,
              display: 'block',
              marginBottom: 6,
            }}
          >
            Email Address
          </label>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={{
              width: '100%',
              padding: '12px 14px',
              border: `1.5px solid ${COLORS.border}`,
              borderRadius: 8,
              fontSize: 14,
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
        </div>

        <div style={{ marginBottom: 20 }}>
          <label
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: COLORS.textSecondary,
              display: 'block',
              marginBottom: 6,
            }}
          >
            Password
          </label>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{
              width: '100%',
              padding: '12px 14px',
              border: `1.5px solid ${COLORS.border}`,
              borderRadius: 8,
              fontSize: 14,
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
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

        <button
          type="submit"
          disabled={submitting || !email || !password}
          style={{
            width: '100%',
            padding: 14,
            borderRadius: 8,
            border: 'none',
            background: submitting ? COLORS.primaryLight : COLORS.primary,
            color: '#fff',
            fontSize: 15,
            fontWeight: 600,
            cursor: submitting ? 'wait' : 'pointer',
          }}
        >
          {submitting ? 'Signing in…' : 'Sign In'}
        </button>
      </form>
    </div>
  );
};

export default LoginScreen;
