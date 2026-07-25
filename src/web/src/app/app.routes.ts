import { Routes } from '@angular/router';

/**
 * Route map per contracts/api-consumption.md. Feature routes are added by
 * their user stories (US1: sign-in, projects, workspace; US3: task detail);
 * the wildcard is the single concealment-preserving "not available" screen.
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'projects' },
  {
    path: '**',
    loadComponent: () =>
      import('./features/not-available/not-available').then((m) => m.NotAvailableComponent),
  },
];
