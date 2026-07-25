import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';

import { SessionStore } from '../platform/auth/session-store';
import { AvatarComponent } from '../design-system/avatar';
import { ButtonDirective } from '../design-system/button';
import { ToastOutletComponent } from '../design-system/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, AvatarComponent, ButtonDirective, ToastOutletComponent],
  templateUrl: './app.html',
})
export class App {
  protected readonly session = inject(SessionStore);
  private readonly router = inject(Router);

  protected signOut(): void {
    this.session.clear();
    void this.router.navigate(['/sign-in']);
  }
}
