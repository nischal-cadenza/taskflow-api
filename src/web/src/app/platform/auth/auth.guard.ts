import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { SessionStore } from './session-store';

/** Protected screens require a session; visitors continue after sign-in (FR-002). */
export const authGuard: CanActivateFn = (_route, state) => {
  const store = inject(SessionStore);
  const router = inject(Router);

  return store.isAuthenticated()
    ? true
    : router.createUrlTree(['/sign-in'], { queryParams: { returnUrl: state.url } });
};

/** An already-signed-in user opening sign-in lands on their projects instead. */
export const redirectIfAuthenticated: CanActivateFn = () => {
  const store = inject(SessionStore);
  const router = inject(Router);

  return store.isAuthenticated() ? router.createUrlTree(['/projects']) : true;
};
