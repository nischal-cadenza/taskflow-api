import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { SessionStore } from './session-store';

/**
 * The single seam between the session and the platform (Constitution X):
 * attaches the bearer token to API calls and implements the reactive expiry
 * flow (FR-004) — a 401 on an authenticated request clears the session and
 * routes to sign-in with a return address. A 401 from the sign-in call itself
 * (no token attached) stays with the form.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const store = inject(SessionStore);
  const router = inject(Router);

  const token = store.token();
  const authenticated = token !== null && request.url.startsWith('/api/');
  const outgoing = authenticated
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
    : request;

  return next(outgoing).pipe(
    catchError((error: unknown) => {
      if (error instanceof HttpErrorResponse && error.status === 401 && authenticated) {
        store.clear('expired');
        void router.navigate(['/sign-in'], { queryParams: { returnUrl: router.url } });
      }
      return throwError(() => error);
    }),
  );
};
