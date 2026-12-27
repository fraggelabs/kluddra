import type {
  AuthTokensResponse,
  OutboxMutation,
  ServerInfo,
  SessionInfo,
  SyncPullResponse,
  SyncPushResponse,
  User,
} from '../types';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function detectDeviceName(): string {
  const ua = navigator.userAgent;
  const os = /Windows NT 10/i.test(ua)
    ? 'Windows 11'
    : /Mac OS X/i.test(ua)
      ? 'macOS'
      : /Linux/i.test(ua)
        ? 'Linux'
        : 'Desktop';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Firefox\//i.test(ua)
      ? 'Firefox'
      : /Chrome\//i.test(ua)
        ? 'Chrome'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Web';
  return `${os} ${browser}`;
}

/**
 * Same-origin Kluddra API client using HttpOnly SameSite=Strict refresh cookies
 * and an in-memory short-lived access token (never stored in localStorage).
 */
class KluddraApiClient {
  private accessToken: string | null = null;
  private currentUser: User | null = null;
  private refreshInFlight: Promise<AuthTokensResponse> | null = null;
  private onSessionExpired: (() => void) | null = null;

  setSessionExpiredHandler(fn: (() => void) | null) {
    this.onSessionExpired = fn;
  }

  getUser(): User | null {
    return this.currentUser;
  }

  hasAccessToken(): boolean {
    return this.accessToken !== null;
  }

  clearMemorySession() {
    this.accessToken = null;
    this.currentUser = null;
  }

  private async parseError(res: Response): Promise<ApiError> {
    try {
      const data = (await res.json()) as { code?: string; message?: string };
      return new ApiError(res.status, data.code ?? 'HTTP_ERROR', data.message ?? res.statusText);
    } catch {
      return new ApiError(res.status, 'HTTP_ERROR', res.statusText || `HTTP ${res.status}`);
    }
  }

  async getServerInfo(): Promise<ServerInfo> {
    const res = await fetch('/api/v1/server-info', { credentials: 'same-origin' });
    if (!res.ok) throw await this.parseError(res);
    return (await res.json()) as ServerInfo;
  }

  async setup(setupCode: string, username: string, password: string, deviceName: string): Promise<AuthTokensResponse> {
    const res = await fetch('/api/v1/auth/setup', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Kluddra-Auth-Mode': 'cookie',
      },
      body: JSON.stringify({
        setup_code: setupCode,
        username,
        password,
        device_name: deviceName,
      }),
    });
    if (!res.ok) throw await this.parseError(res);
    const data = (await res.json()) as AuthTokensResponse;
    this.accessToken = data.access_token;
    this.currentUser = data.user;
    return data;
  }

  async login(username: string, password: string, deviceName: string): Promise<AuthTokensResponse> {
    const res = await fetch('/api/v1/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Kluddra-Auth-Mode': 'cookie',
      },
      body: JSON.stringify({
        username,
        password,
        device_name: deviceName,
      }),
    });
    if (!res.ok) throw await this.parseError(res);
    const data = (await res.json()) as AuthTokensResponse;
    this.accessToken = data.access_token;
    this.currentUser = data.user;
    return data;
  }

  /**
   * Single-flight refresh using the HttpOnly kluddra_refresh cookie.
   * Ensures concurrent requests never race and trigger false refresh-token reuse detection.
   */
  async refreshSession(): Promise<AuthTokensResponse> {
    if (this.refreshInFlight) return this.refreshInFlight;
    this.refreshInFlight = (async () => {
      try {
        const res = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-Kluddra-Auth-Mode': 'cookie',
          },
          body: JSON.stringify({ device_name: detectDeviceName() }),
        });
        if (!res.ok) {
          this.clearMemorySession();
          throw await this.parseError(res);
        }
        const data = (await res.json()) as AuthTokensResponse;
        this.accessToken = data.access_token;
        this.currentUser = data.user;
        return data;
      } finally {
        this.refreshInFlight = null;
      }
    })();
    return this.refreshInFlight;
  }

  async logout(): Promise<void> {
    const token = this.accessToken;
    this.clearMemorySession();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      await fetch('/api/v1/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        signal: controller.signal,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      clearTimeout(timer);
    } catch {
      // Best-effort server revoke; local session & IndexedDB are already cleared immediately.
    }
  }

  private async authedFetch(url: string, init: RequestInit = {}, retry = true): Promise<Response> {
    if (!this.accessToken) {
      await this.refreshSession();
    }
    const headers = new Headers(init.headers);
    if (this.accessToken) {
      headers.set('Authorization', `Bearer ${this.accessToken}`);
    }
    const res = await fetch(url, {
      ...init,
      credentials: 'same-origin',
      headers,
    });
    if (res.status === 401 && retry) {
      try {
        await this.refreshSession();
        return this.authedFetch(url, init, false);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          this.onSessionExpired?.();
        }
        throw err;
      }
    }
    return res;
  }

  async syncPull(
    sinceSeq: number,
    limit = 200,
    ifNoneMatch?: string
  ): Promise<{ notModified: true } | { notModified: false; data: SyncPullResponse }> {
    const headers: Record<string, string> = {};
    if (ifNoneMatch) {
      headers['If-None-Match'] = ifNoneMatch;
    }
    const res = await this.authedFetch(`/api/v1/sync?since=${sinceSeq}&limit=${limit}`, { headers });
    if (res.status === 304) {
      return { notModified: true };
    }
    if (!res.ok) throw await this.parseError(res);
    return { notModified: false, data: (await res.json()) as SyncPullResponse };
  }

  async syncPush(mutations: OutboxMutation[]): Promise<SyncPushResponse> {
    const res = await this.authedFetch('/api/v1/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_device: detectDeviceName(),
        mutations: mutations.map((m) => ({
          mutation_id: m.mutation_id,
          entity: m.entity,
          op: m.op,
          entity_id: m.entity_id,
          base_version: m.base_version,
          payload: m.payload,
        })),
      }),
    });
    if (!res.ok) throw await this.parseError(res);
    return (await res.json()) as SyncPushResponse;
  }

  async listSessions(): Promise<SessionInfo[]> {
    const res = await this.authedFetch('/api/v1/auth/sessions');
    if (!res.ok) throw await this.parseError(res);
    const data = (await res.json()) as { sessions: SessionInfo[] };
    return data.sessions ?? [];
  }

  async revokeSession(sessionId: string): Promise<void> {
    const res = await this.authedFetch(`/api/v1/auth/sessions/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
    });
    if (!res.ok && res.status !== 204) throw await this.parseError(res);
  }

  async revokeOtherSessions(): Promise<number> {
    const res = await this.authedFetch('/api/v1/auth/sessions/revoke-others', {
      method: 'POST',
    });
    if (!res.ok) throw await this.parseError(res);
    const data = (await res.json()) as { revoked_count: number };
    return data.revoked_count ?? 0;
  }

  async downloadExportBundle(): Promise<Blob> {
    const res = await this.authedFetch('/api/v1/export');
    if (!res.ok) throw await this.parseError(res);
    return await res.blob();
  }
}

export const apiClient = new KluddraApiClient();
