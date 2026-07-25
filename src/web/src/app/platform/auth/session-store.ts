import { Injectable, computed, signal } from '@angular/core';
import type { AuthResponse } from '../api/generated/models/auth-response';

export const SESSION_STORAGE_KEY = 'taskflow.session';

/**
 * The session envelope lives in sessionStorage (research R5): it survives a
 * reload within the tab (FR-003), dies with the tab, and is never written to
 * URLs or logs (FR-004). Expiry is handled reactively only — no timers.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly state = signal<AuthResponse | null>(readPersistedSession());

  readonly session = this.state.asReadonly();
  readonly user = computed(() => this.state()?.user ?? null);
  readonly isAuthenticated = computed(() => this.state() !== null);

  /** Plain-language notice for the sign-in screen after a reactive expiry. */
  readonly sessionEndedNotice = signal<string | null>(null);

  token(): string | null {
    return this.state()?.accessToken ?? null;
  }

  start(auth: AuthResponse): void {
    this.state.set(auth);
    this.sessionEndedNotice.set(null);
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(auth));
  }

  clear(reason: 'signed-out' | 'expired' = 'signed-out'): void {
    this.state.set(null);
    // Sign-out forgets everything session-scoped (view preference included).
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith('taskflow.')) sessionStorage.removeItem(key);
    }
    this.sessionEndedNotice.set(
      reason === 'expired'
        ? 'Your session has ended. Sign in again to pick up where you left off.'
        : null,
    );
  }

  clearNotice(): void {
    this.sessionEndedNotice.set(null);
  }
}

function readPersistedSession(): AuthResponse | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as AuthResponse;
    const valid =
      typeof parsed?.accessToken === 'string' &&
      parsed.accessToken.length > 0 &&
      typeof parsed?.user?.id === 'string';
    return valid ? parsed : null;
  } catch {
    return null;
  }
}
