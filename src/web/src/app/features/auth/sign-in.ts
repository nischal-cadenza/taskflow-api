import { Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';

import { Api } from '../../platform/api/generated/api';
import { apiV1AuthLoginPost } from '../../platform/api/generated/fn/auth/api-v-1-auth-login-post';
import { SessionStore } from '../../platform/auth/session-store';
import { toUiProblem } from '../../platform/http/problem';
import { ButtonDirective } from '../../design-system/button';

@Component({
  selector: 'app-sign-in',
  imports: [ReactiveFormsModule, ButtonDirective],
  templateUrl: './sign-in.html',
})
export class SignIn {
  private readonly api = inject(Api);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);

  /** Populated from the ?returnUrl query parameter (FR-002). */
  readonly returnUrl = input<string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', Validators.required],
    password: ['', Validators.required],
  });

  protected readonly submitted = signal(false);
  protected readonly submitting = signal(false);
  protected readonly failure = signal<string | null>(null);
  protected readonly notice = this.session.sessionEndedNotice;

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    this.failure.set(null);
    if (this.form.invalid || this.submitting()) return;

    this.submitting.set(true);
    try {
      const auth = await this.api.invoke(apiV1AuthLoginPost, { body: this.form.getRawValue() });
      this.session.start(auth);

      const target = this.returnUrl();
      if (target && target.startsWith('/') && !target.startsWith('//')) {
        await this.router.navigateByUrl(target);
      } else {
        await this.router.navigate(['/projects']);
      }
    } catch (error) {
      const problem = toUiProblem(error);
      // Wrong credentials reveal nothing further (FR-001).
      this.failure.set(
        problem.kind === 'auth' || problem.kind === 'validation'
          ? 'Email or password is incorrect.'
          : problem.title,
      );
    } finally {
      this.submitting.set(false);
    }
  }
}
