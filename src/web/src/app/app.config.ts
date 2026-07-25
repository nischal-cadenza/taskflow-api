import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding, withRouterConfig } from '@angular/router';

import { provideApiConfiguration } from './platform/api/generated/api-configuration';
import { routes } from './app.routes';
import { authInterceptor } from './platform/auth/auth.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withComponentInputBinding(),
      // The task-detail child route reads :projectId from its parent (FR-007).
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
    ),
    provideHttpClient(withInterceptors([authInterceptor])),
    // Same-origin API calls: the dev proxy (or a reverse proxy in any other
    // deployment) owns the backend origin — tokens never cross origins.
    provideApiConfiguration(''),
  ],
};
