import { useState, type FormEvent } from 'react';
import { apiClient, ApiError, detectDeviceName } from '../lib/api';
import { formatSetupCodeInput } from '../lib/noteFormatting';
import type { Translations } from '../lib/i18n';
import type { AuthTokensResponse, ServerInfo } from '../types';

interface AuthScreenProps {
  serverInfo: ServerInfo;
  t: Translations;
  onAuthenticated: (resp: AuthTokensResponse) => void;
}

export function AuthScreen({ serverInfo, t, onAuthenticated }: AuthScreenProps) {
  const isSetup = serverInfo.setup_required;
  const [setupCode, setSetupCode] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [deviceName, setDeviceName] = useState(() => detectDeviceName());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const resp = isSetup
        ? await apiClient.setup(setupCode.trim(), username.trim(), password, deviceName.trim() || detectDeviceName())
        : await apiClient.login(username.trim(), password, deviceName.trim() || detectDeviceName());
      onAuthenticated(resp);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Connection failed');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <img className="auth-logo" src="/icons/icon-192.png" alt="Kluddra" />
          <h1 className="auth-title">{isSetup ? t.setupTitle : t.loginTitle}</h1>
          <p className="auth-subtitle">{isSetup ? t.setupSubtitle : t.loginSubtitle}</p>
        </div>

        <form className="auth-form" method="post" onSubmit={handleSubmit}>
          {isSetup && (
            <label className="field-group" htmlFor="setup-code">
              <span className="field-label">{t.setupCodeLabel}</span>
              <input
                id="setup-code"
                name="setup_code"
                className="text-input mono"
                type="text"
                placeholder="KLUD-XXXX-XXXX-XXXX"
                autoComplete="off"
                data-protonpass-ignore="true"
                data-1p-ignore="true"
                data-bwignore="true"
                data-lpignore="true"
                spellCheck={false}
                required
                value={setupCode}
                onChange={(e) => setSetupCode(formatSetupCodeInput(e.target.value))}
              />
            </label>
          )}

          <label className="field-group" htmlFor="username">
            <span className="field-label">{t.usernameLabel}</span>
            <input
              id="username"
              name="username"
              className="text-input"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>

          <label className="field-group" htmlFor="password">
            <span className="field-label">{t.passwordLabel}</span>
            <input
              id="password"
              name="password"
              className="text-input"
              type="password"
              autoComplete={isSetup ? 'new-password' : 'current-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>

          {error && <div className="auth-error" role="alert">{error}</div>}

          <button className="primary-btn" type="submit" disabled={loading}>
            {loading ? t.signingIn : isSetup ? t.createAccountButton : t.signInButton}
          </button>
        </form>

        {/* Kept outside <form> so password managers (Proton Pass, 1Password, Bitwarden)
            always classify the login form as a clean 2-field username + password form. */}
        <div className="auth-device-section">
          <label className="field-group" htmlFor="device-name">
            <span className="field-label">{t.deviceNameLabel}</span>
            <input
              id="device-name"
              className="text-input"
              type="text"
              autoComplete="off"
              data-protonpass-ignore="true"
              data-1p-ignore="true"
              data-bwignore="true"
              data-lpignore="true"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
            />
          </label>
        </div>
      </div>
    </div>
  );
}
