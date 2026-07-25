import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { App } from './app';
import type { AuthResponse } from '../platform/api/generated/models/auth-response';
import { SessionStore } from '../platform/auth/session-store';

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

describe('App shell', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('renders the brand, a skip link, and the main landmark', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('header')?.textContent).toContain('TaskFlow');
    expect(element.querySelector('a[href="#main"]')?.textContent).toContain('Skip to content');
    expect(element.querySelector('main#main')).not.toBeNull();
  });

  it('shows the signed-in user with an always-reachable sign-out control', async () => {
    const store = TestBed.inject(SessionStore);
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).not.toContain('Sign out');

    store.start(auth);
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Demo Driver');

    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const signOut = Array.from(element.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Sign out'),
    );
    expect(signOut).toBeDefined();

    signOut!.click();
    await fixture.whenStable();

    expect(store.isAuthenticated()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/sign-in']);
  });
});
