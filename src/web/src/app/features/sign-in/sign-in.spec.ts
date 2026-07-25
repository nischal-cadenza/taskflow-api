import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideApiConfiguration } from '../../platform/api/generated/api-configuration';
import { Router, provideRouter } from '@angular/router';
import { SessionStore } from '../../platform/auth/session-store';
import { demoAuth, settle } from '../../testing/fixtures';
import { SignIn } from './sign-in';

describe('SignIn', () => {
  let controller: HttpTestingController;
  let router: Router;

  const create = async () => {
    const fixture = TestBed.createComponent(SignIn);
    await fixture.whenStable();
    return fixture;
  };

  const fill = (fixture: { nativeElement: HTMLElement }, email: string, password: string) => {
    const emailInput = fixture.nativeElement.querySelector(
      'input[type="email"]',
    ) as HTMLInputElement;
    const passwordInput = fixture.nativeElement.querySelector(
      'input[type="password"]',
    ) as HTMLInputElement;
    emailInput.value = email;
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = password;
    passwordInput.dispatchEvent(new Event('input'));
  };

  const submit = (fixture: { nativeElement: HTMLElement }) => {
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
  };

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [SignIn],
      providers: [
        provideApiConfiguration(''),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    }).compileComponents();
    controller = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => controller.verify());

  it('renders labelled email and password fields', async () => {
    const fixture = await create();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('label[for="email"]')?.textContent).toMatch(/email/i);
    expect(element.querySelector('label[for="password"]')?.textContent).toMatch(/password/i);
    expect(element.querySelector('input#email[type="email"]')).not.toBeNull();
    expect(element.querySelector('input#password[type="password"]')).not.toBeNull();
  });

  it('blocks an empty submission with field messages and no request', async () => {
    const fixture = await create();

    submit(fixture);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toMatch(/email is required/i);
    expect(fixture.nativeElement.textContent).toMatch(/password is required/i);
    controller.expectNone(() => true);
  });

  it('shows one plain failure message for wrong credentials, revealing nothing further', async () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = await create();

    fill(fixture, 'demo@taskflow.local', 'wrong-password');
    submit(fixture);
    await settle();

    controller
      .expectOne((request) => request.url === '/api/v1/auth/login')
      .flush(
        { title: 'Invalid credentials', status: 401 },
        { status: 401, statusText: 'Unauthorized' },
      );
    await settle();
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Email or password is incorrect.');
    expect(text).not.toContain('Invalid credentials');
    expect(navigate).not.toHaveBeenCalled();

    // The email survives for an immediate retry.
    const emailInput = fixture.nativeElement.querySelector(
      'input[type="email"]',
    ) as HTMLInputElement;
    expect(emailInput.value).toBe('demo@taskflow.local');
  });

  it('starts the session and lands on projects after a successful sign-in', async () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = await create();

    fill(fixture, 'demo@taskflow.local', 'TaskFlow!Demo2026');
    submit(fixture);
    await settle();

    const request = controller.expectOne((r) => r.url === '/api/v1/auth/login');
    expect(request.request.body).toEqual({
      email: 'demo@taskflow.local',
      password: 'TaskFlow!Demo2026',
    });
    request.flush(demoAuth);
    await settle();

    expect(TestBed.inject(SessionStore).isAuthenticated()).toBe(true);
    expect(navigate).toHaveBeenCalledWith(['/projects']);
  });

  it('continues to the originally requested address after sign-in', async () => {
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fixture = await create();
    fixture.componentRef.setInput('returnUrl', '/projects/p9');

    fill(fixture, 'demo@taskflow.local', 'TaskFlow!Demo2026');
    submit(fixture);
    await settle();

    controller.expectOne((r) => r.url === '/api/v1/auth/login').flush(demoAuth);
    await settle();

    expect(navigate).toHaveBeenCalledWith('/projects/p9');
  });

  it('surfaces the session-ended notice left by a reactive expiry', async () => {
    TestBed.inject(SessionStore).clear('expired');
    const fixture = await create();

    expect(fixture.nativeElement.textContent).toMatch(/session has ended/i);
  });
});
