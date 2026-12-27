import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { LanguageService } from '../../../core/i18n/language.service';
import { Language } from '../../../core/i18n/translations';
import { RestaurantProfileService } from '../../../core/restaurant/restaurant-profile.service';
import { StaffSession, StaffSessionService } from '../../kitchen/staff-session.service';
import { injectFocusRecovery, injectRetryFocus } from '../focus-recovery';
import { ManagementIcon } from '../management-icon/management-icon';

/** `wrong` never says which part was wrong, or whether the account exists. */
type Problem = 'wrong' | 'forbidden' | 'tooMany' | 'offline' | 'server';

function problemFor(status: number | undefined): Problem {
  switch (status) {
    case 401:
      return 'wrong';
    case 403:
      return 'forbidden';
    case 429:
      return 'tooMany';
    case 0:
      return 'offline';
    default:
      return 'server';
  }
}

@Component({
  selector: 'app-management-sign-in-page',
  imports: [ReactiveFormsModule, RouterLink, ManagementIcon],
  templateUrl: './management-sign-in-page.html',
  styleUrl: './management-sign-in-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ManagementSignInPage implements OnInit {
  private readonly session = inject(StaffSessionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly language = inject(LanguageService);
  protected readonly copy = this.language.copy;
  protected readonly profile = inject(RestaurantProfileService);

  protected readonly loading = signal(false);
  protected readonly submitted = signal(false);
  protected readonly passwordVisible = signal(false);
  protected readonly problem = signal<Problem | null>(null);

  /** The session this browser already has, until the person asks for the form. */
  protected readonly signedIn = signal<StaffSession | null>(null);

  protected readonly problemText = computed(() => {
    const copy = this.copy().management.signIn;
    switch (this.problem()) {
      case 'wrong':
        return { title: copy.wrongTitle, body: copy.wrongBody };
      case 'forbidden':
        return { title: copy.forbiddenTitle, body: copy.forbiddenBody };
      case 'tooMany':
        return { title: copy.tooManyTitle, body: copy.tooManyBody };
      case 'offline':
        return { title: copy.offlineTitle, body: copy.offlineBody };
      case 'server':
        return { title: copy.serverTitle, body: copy.serverBody };
      default:
        return null;
    }
  });
  protected readonly canRetry = computed(
    () => this.problem() === 'offline' || this.problem() === 'server',
  );

  private readonly brokenLogoUrl = signal<string | null>(null);
  protected readonly logoUrl = computed(() => {
    const url = this.profile.logoUrl();
    return url === this.brokenLogoUrl() ? null : url;
  });

  protected readonly form = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
  });

  private readonly emailField = viewChild<ElementRef<HTMLInputElement>>('emailField');
  private readonly passwordField = viewChild<ElementRef<HTMLInputElement>>('passwordField');

  private readonly retryButton = viewChild<ElementRef<HTMLElement>>('retryButton');
  private readonly submitButton = viewChild<ElementRef<HTMLElement>>('submitButton');

  private readonly recoverFocus = injectFocusRecovery();
  private readonly followRetry = injectRetryFocus(
    this.loading,
    () => (this.retryButton() ?? this.submitButton())?.nativeElement,
  );

  /** Set once the person enters the form; from then on it is not replaced. */
  private formUsed = false;

  ngOnInit(): void {
    this.profile.ensureLoaded();

    // Best effort: if this fails, the form still works and reports problems.
    this.session
      .getManagementSession()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (session) => {
          if (
            session.isAuthenticated &&
            !this.submitted() &&
            !this.formUsed &&
            this.form.pristine
          ) {
            this.signedIn.set(session);
          }
        },
        error: () => undefined,
      });
  }

  signIn(): void {
    if (this.loading()) return;

    this.submitted.set(true);
    this.passwordVisible.set(false);
    this.problem.set(null);

    if (this.form.invalid) {
      const field = this.form.controls.email.invalid ? this.emailField() : this.passwordField();
      field?.nativeElement.focus();
      return;
    }

    this.loading.set(true);

    const { email, password } = this.form.getRawValue();
    this.session
      .signInManagement(email, password)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.enter(),
        error: (error: { status?: number }) => {
          this.loading.set(false);
          this.problem.set(problemFor(error.status));
        },
      });
  }

  /** Opens the page that asked for a sign-in, or the management home. */
  protected enter(): void {
    this.loading.set(true);
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl') || '/management';
    void this.router.navigateByUrl(returnUrl).finally(() => {
      // Still here means the session was refused meanwhile: offer the form.
      this.loading.set(false);
      if (this.signedIn() && !this.destroyRef.destroyed) {
        this.useAnotherAccount();
      }
    });
  }

  protected useAnotherAccount(): void {
    this.signedIn.set(null);
    this.recoverFocus(() => this.emailField()?.nativeElement);
  }

  protected markFormUsed(): void {
    this.formUsed = true;
  }

  protected retry(): void {
    this.followRetry();
    this.signIn();
  }

  protected togglePassword(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected markLogoBroken(): void {
    this.brokenLogoUrl.set(this.profile.logoUrl());
  }

  protected setLanguage(language: Language): void {
    this.language.setLanguage(language);
  }
}
