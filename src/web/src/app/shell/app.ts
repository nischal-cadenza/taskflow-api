import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';

import { SessionStore } from '../platform/auth/session-store';
import { ButtonDirective } from '../design-system/button';
import { ToastOutletComponent } from '../design-system/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, ButtonDirective, ToastOutletComponent],
  templateUrl: './app.html',
})
export class App {
  protected readonly session = inject(SessionStore);
  private readonly router = inject(Router);

  protected readonly initials = computed(() => {
    const name = this.session.user()?.displayName ?? '';
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  });

  protected signOut(): void {
    this.session.clear();
    void this.router.navigate(['/sign-in']);
  }
}
