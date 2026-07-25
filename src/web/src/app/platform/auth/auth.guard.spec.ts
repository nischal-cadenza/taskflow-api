import { TestBed } from '@angular/core/testing';
import type { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { UrlTree, provideRouter } from '@angular/router';
import type { AuthResponse } from '../api/generated/models/auth-response';
import { authGuard, redirectIfAuthenticated } from './auth.guard';
import { SessionStore } from './session-store';

const auth: AuthResponse = {
  accessToken: 'jwt',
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

const snapshot = {} as ActivatedRouteSnapshot;
const stateFor = (url: string) => ({ url }) as RouterStateSnapshot;

describe('auth guards', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  it('authGuard lets a signed-in user through', () => {
    TestBed.inject(SessionStore).start(auth);
    const result = TestBed.runInInjectionContext(() =>
      authGuard(snapshot, stateFor('/projects/p1')),
    );
    expect(result).toBe(true);
  });

  it('authGuard sends a signed-out visitor to sign-in, remembering the destination', () => {
    const result = TestBed.runInInjectionContext(() =>
      authGuard(snapshot, stateFor('/projects/p1')),
    );
    expect(result).toBeInstanceOf(UrlTree);
    const tree = result as UrlTree;
    expect(tree.toString()).toContain('/sign-in');
    expect(tree.queryParams['returnUrl']).toBe('/projects/p1');
  });

  it('redirectIfAuthenticated bounces a signed-in user from sign-in to projects', () => {
    TestBed.inject(SessionStore).start(auth);
    const result = TestBed.runInInjectionContext(() =>
      redirectIfAuthenticated(snapshot, stateFor('/sign-in')),
    );
    expect(result).toBeInstanceOf(UrlTree);
    expect((result as UrlTree).toString()).toContain('/projects');
  });

  it('redirectIfAuthenticated lets a signed-out visitor reach sign-in', () => {
    const result = TestBed.runInInjectionContext(() =>
      redirectIfAuthenticated(snapshot, stateFor('/sign-in')),
    );
    expect(result).toBe(true);
  });
});
