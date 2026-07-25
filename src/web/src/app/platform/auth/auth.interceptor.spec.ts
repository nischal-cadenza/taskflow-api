import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { AuthResponse } from '../api/generated/models/auth-response';
import { authInterceptor } from './auth.interceptor';
import { SessionStore } from './session-store';

const auth: AuthResponse = {
  accessToken: 'jwt-abc',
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

describe('authInterceptor', () => {
  let http: HttpClient;
  let controller: HttpTestingController;
  let store: SessionStore;
  let router: Router;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    controller = TestBed.inject(HttpTestingController);
    store = TestBed.inject(SessionStore);
    router = TestBed.inject(Router);
  });

  afterEach(() => controller.verify());

  it('attaches the bearer token to API requests while signed in', () => {
    store.start(auth);
    http.get('/api/v1/projects').subscribe();

    const request = controller.expectOne('/api/v1/projects');
    expect(request.request.headers.get('Authorization')).toBe('Bearer jwt-abc');
    request.flush({ items: [] });
  });

  it('sends no Authorization header when signed out', () => {
    http.post('/api/v1/auth/login', {}).subscribe({ error: () => undefined });

    const request = controller.expectOne('/api/v1/auth/login');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush(null, { status: 401, statusText: 'Unauthorized' });
  });

  it('on 401 of an authenticated request: clears the session and routes to sign-in with a return address', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    store.start(auth);

    http.get('/api/v1/projects').subscribe({ error: () => undefined });
    controller
      .expectOne('/api/v1/projects')
      .flush({ title: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });

    expect(store.isAuthenticated()).toBe(false);
    expect(store.sessionEndedNotice()).toMatch(/session/i);
    expect(navigate).toHaveBeenCalledWith(
      ['/sign-in'],
      expect.objectContaining({
        queryParams: expect.objectContaining({ returnUrl: expect.any(String) }),
      }),
    );
  });

  it('does not redirect when a sign-in attempt itself is rejected (wrong credentials)', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    http.post('/api/v1/auth/login', {}).subscribe({ error: () => undefined });
    controller
      .expectOne('/api/v1/auth/login')
      .flush({ title: 'Invalid credentials' }, { status: 401, statusText: 'Unauthorized' });

    expect(navigate).not.toHaveBeenCalled();
  });
});
