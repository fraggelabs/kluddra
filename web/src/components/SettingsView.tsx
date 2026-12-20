import { useEffect, useState } from 'react';
import {
  Download,
  Laptop,
  LogOut,
  MonitorDown,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { apiClient } from '../lib/api';
import type { Translations } from '../lib/i18n';
import type { LocaleCode, SessionInfo, SyncMeta, ThemePreference } from '../types';

interface SettingsViewProps {
  username: string;
  syncMeta: SyncMeta;
  themePref: ThemePreference;
  locale: LocaleCode;
  canInstallPwa: boolean;
  t: Translations;
  onThemeChange: (pref: ThemePreference) => void;
  onLocaleChange: (loc: LocaleCode) => void;
  onSyncNow: () => void;
  onInstallPwa: () => void;
  onSignOut: () => void;
  onToast: (msg: string) => void;
}

export function SettingsView({
  username,
  syncMeta,
  themePref,
  locale,
  canInstallPwa,
  t,
  onThemeChange,
  onLocaleChange,
  onSyncNow,
  onInstallPwa,
  onSignOut,
  onToast,
}: SettingsViewProps) {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);

  const loadSessions = async () => {
    setLoadingSessions(true);
    try {
      const list = await apiClient.listSessions();
      setSessions(list);
    } catch {
      // Offline or unreachable — leave empty gracefully
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    void loadSessions();
  }, []);

  const handleExport = async () => {
    try {
      const blob = await apiClient.downloadExportBundle();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kluddra-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast(t.exportSuccess);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await apiClient.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    } catch {
      // ignore
    }
  };

  const handleRevokeOthers = async () => {
    try {
      await apiClient.revokeOtherSessions();
      setSessions((prev) => prev.filter((s) => s.current));
    } catch {
      // ignore
    }
  };

  const formattedLastSync = syncMeta.last_synced_at
    ? new Date(syncMeta.last_synced_at).toLocaleString(locale === 'sv' ? 'sv-SE' : 'en-US')
    : t.never;

  return (
    <div className="single-pane-view">
      <div className="single-pane-inner">
        <div className="view-header-row">
          <h1 className="pane-heading">{t.settingsTitle}</h1>
          {canInstallPwa && (
            <button type="button" className="primary-btn" onClick={onInstallPwa}>
              <MonitorDown size={17} />
              <span>{t.installPwa}</span>
            </button>
          )}
        </div>

        <section className="settings-section">
          <h2 className="settings-section-title">{t.settingsAccount}</h2>
          <div className="settings-row">
            <div>
              <div className="settings-row-label">{t.signedInAs}</div>
              <div className="settings-row-sub">@{username} · {window.location.host}</div>
            </div>
            <button type="button" className="secondary-btn" onClick={onSyncNow}>
              <RefreshCw size={15} />
              <span>{t.syncNow}</span>
            </button>
          </div>
          <div className="settings-row">
            <div>
              <div className="settings-row-label">{t.serverVersion}</div>
              <div className="settings-row-sub">{syncMeta.server_version ?? '—'}</div>
            </div>
            <div>
              <div className="settings-row-label">{t.lastSynced}</div>
              <div className="settings-row-sub">{formattedLastSync}</div>
            </div>
          </div>
        </section>

        <section className="settings-section">
          <h2 className="settings-section-title">{t.settingsAppearance}</h2>
          <div className="settings-row">
            <div className="settings-row-label">{t.settingsAppearance}</div>
            <div className="segmented-control" role="group">
              {(['system', 'light', 'dark'] as ThemePreference[]).map((pref) => (
                <button
                  key={pref}
                  type="button"
                  className={`segmented-btn${themePref === pref ? ' active' : ''}`}
                  onClick={() => onThemeChange(pref)}
                >
                  {pref === 'system' ? t.themeSystem : pref === 'light' ? t.themeLight : t.themeDark}
                </button>
              ))}
            </div>
          </div>

          <div className="settings-row">
            <div className="settings-row-label">{t.settingsLanguage}</div>
            <div className="segmented-control" role="group">
              <button
                type="button"
                className={`segmented-btn${locale === 'sv' ? ' active' : ''}`}
                onClick={() => onLocaleChange('sv')}
              >
                Svenska
              </button>
              <button
                type="button"
                className={`segmented-btn${locale === 'en' ? ' active' : ''}`}
                onClick={() => onLocaleChange('en')}
              >
                English
              </button>
            </div>
          </div>
        </section>

        <section className="settings-section">
          <div className="settings-row">
            <h2 className="settings-section-title">{t.settingsSessions}</h2>
            {sessions.filter((s) => !s.current).length > 0 && (
              <button type="button" className="secondary-btn" onClick={handleRevokeOthers}>
                <ShieldAlert size={15} />
                <span>{t.revokeOthers}</span>
              </button>
            )}
          </div>
          {loadingSessions ? (
            <div className="settings-row-sub">…</div>
          ) : sessions.length === 0 ? (
            <div className="settings-row-sub">{t.activeSessionsEmpty}</div>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className="session-item">
                <div>
                  <div className="settings-row-label">
                    <Laptop size={14} /> {s.device_name || 'Device'}
                    {s.current ? ` (${t.currentDevice})` : ''}
                  </div>
                  <div className="settings-row-sub">
                    {new Date(s.last_used_at).toLocaleString(locale === 'sv' ? 'sv-SE' : 'en-US')}
                  </div>
                </div>
                {!s.current && (
                  <button
                    type="button"
                    className="secondary-btn"
                    onClick={() => handleRevokeSession(s.id)}
                  >
                    {t.revokeSession}
                  </button>
                )}
              </div>
            ))
          )}
        </section>

        <section className="settings-section">
          <h2 className="settings-section-title">{t.settingsData}</h2>
          <div className="settings-row">
            <button type="button" className="secondary-btn" onClick={handleExport}>
              <Download size={15} />
              <span>{t.exportJson}</span>
            </button>
            <button type="button" className="danger-btn" onClick={onSignOut}>
              <LogOut size={15} />
              <span>{t.signOut}</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
