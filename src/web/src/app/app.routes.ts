import { Routes } from '@angular/router';

import { authGuard, redirectIfAuthenticated } from './platform/auth/auth.guard';

/**
 * Route map per contracts/api-consumption.md. The task-detail child route
 * lands with US3; the wildcard is the single concealment-preserving
 * "not available" screen (FR-028).
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'projects' },
  {
    path: 'sign-in',
    canActivate: [redirectIfAuthenticated],
    loadComponent: () => import('./features/sign-in/sign-in').then((m) => m.SignIn),
  },
  {
    path: 'projects',
    canActivate: [authGuard],
    loadComponent: () => import('./features/projects/projects').then((m) => m.Projects),
  },
  {
    path: 'projects/:projectId',
    canActivate: [authGuard],
    loadComponent: () => import('./features/workspace/workspace').then((m) => m.Workspace),
    children: [
      {
        path: 'new-task',
        loadComponent: () => import('./features/task/task-form').then((m) => m.TaskForm),
        canDeactivate: [
          (component: import('./features/task/form-guard').ConfirmsDiscard) =>
            component.confirmDiscard(),
        ],
      },
      {
        path: 'tasks/:taskId',
        loadComponent: () => import('./features/task/task-detail').then((m) => m.TaskDetail),
      },
      {
        path: 'tasks/:taskId/edit',
        loadComponent: () => import('./features/task/task-form').then((m) => m.TaskForm),
        canDeactivate: [
          (component: import('./features/task/form-guard').ConfirmsDiscard) =>
            component.confirmDiscard(),
        ],
      },
    ],
  },
  {
    path: '**',
    loadComponent: () =>
      import('./features/not-available/not-available').then((m) => m.NotAvailableComponent),
  },
];
