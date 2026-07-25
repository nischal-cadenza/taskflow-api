import type { AuthResponse } from '../api/generated/models/auth-response';
import { SESSION_STORAGE_KEY, SessionStore } from './session-store';

const auth: AuthResponse = {
  accessToken: 'token-123',
  expiresAtUtc: '2026-07-24T12:00:00Z',
  user: {
    id: 'u1',
    email: 'demo@taskflow.local',
    displayName: 'Demo Driver',
    role: 'Member',
    createdAtUtc: '2026-01-01T00:00:00Z',
    updatedAtUtc: '2026-01-01T00:00:00Z',
  },
};

describe('SessionStore', () => {
  beforeEach(() => sessionStorage.clear());

  it('is signed out with no stored session', () => {
    const store = new SessionStore();
    expect(store.isAuthenticated()).toBe(false);
    expect(store.user()).toBeNull();
    expect(store.token()).toBeNull();
  });

  it('starts a session, exposes it via signals, and persists it to sessionStorage', () => {
    const store = new SessionStore();
    store.start(auth);

    expect(store.isAuthenticated()).toBe(true);
    expect(store.user()?.displayName).toBe('Demo Driver');
    expect(store.token()).toBe('token-123');
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toContain('token-123');
  });

  it('restores a persisted session on construction (reload survival, FR-003)', () => {
    new SessionStore().start(auth);

    const rebooted = new SessionStore();
    expect(rebooted.isAuthenticated()).toBe(true);
    expect(rebooted.user()?.email).toBe('demo@taskflow.local');
  });

  it('clears the session and storage on sign-out', () => {
    const store = new SessionStore();
    store.start(auth);
    store.clear();

    expect(store.isAuthenticated()).toBe(false);
    expect(sessionStorage.getItem(SESSION_STORAGE_KEY)).toBeNull();
    expect(store.sessionEndedNotice()).toBeNull();
  });

  it('records a plain-language notice when the session ends because it expired', () => {
    const store = new SessionStore();
    store.start(auth);
    store.clear('expired');

    expect(store.isAuthenticated()).toBe(false);
    expect(store.sessionEndedNotice()).toMatch(/session/i);

    // Signing back in is what clears the notice.
    store.start(auth);
    expect(store.sessionEndedNotice()).toBeNull();
  });

  it('treats corrupt stored data as signed out instead of breaking', () => {
    sessionStorage.setItem(SESSION_STORAGE_KEY, '{not json');
    const store = new SessionStore();
    expect(store.isAuthenticated()).toBe(false);
  });
});
