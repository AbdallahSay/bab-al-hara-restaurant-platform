import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LanguageService } from '../../../core/i18n/language.service';
import {
  NEUTRAL_RESTAURANT_PROFILE,
  RestaurantProfileService,
} from '../../../core/restaurant/restaurant-profile.service';
import { StaffSession, StaffSessionService } from '../../kitchen/staff-session.service';
import { ManagementSignInPage } from './management-sign-in-page';

const SIGNED_OUT: StaffSession = { isAuthenticated: false, displayName: null };
const SIGNED_IN: StaffSession = { isAuthenticated: true, displayName: 'Manager' };

describe('ManagementSignInPage', () => {
  let fixture: ComponentFixture<ManagementSignInPage>;
  let session: {
    getManagementSession: ReturnType<typeof vi.fn>;
    signInManagement: ReturnType<typeof vi.fn>;
  };
  let query: Record<string, string>;
  let navigate: ReturnType<typeof vi.spyOn>;

  const el = () => fixture.nativeElement as HTMLElement;
  const find = <T extends HTMLElement>(selector: string) => el().querySelector<T>(selector);
  const email = () => find<HTMLInputElement>('#management-signin-email')!;
  const password = () => find<HTMLInputElement>('#management-signin-password')!;
  const alert = () => find('[role="alert"]')?.textContent ?? null;

  function click(selector: string): void {
    find(selector)!.click();
    fixture.detectChanges();
  }

  function fill(emailValue: string, passwordValue: string): void {
    for (const [field, value] of [
      [email(), emailValue],
      [password(), passwordValue],
    ] as const) {
      field.value = value;
      field.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();
  }

  function submit(): void {
    fill('manager@example.com', 'Password123!');
    click('button[type="submit"]');
  }

  function create(): void {
    fixture = TestBed.createComponent(ManagementSignInPage);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  }

  beforeEach(() => {
    query = {};
    session = {
      getManagementSession: vi.fn().mockReturnValue(of(SIGNED_OUT)),
      signInManagement: vi.fn().mockReturnValue(of(SIGNED_IN)),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: StaffSessionService, useValue: session },
        {
          provide: ActivatedRoute,
          useFactory: () => ({ snapshot: { queryParamMap: convertToParamMap(query) } }),
        },
      ],
    });
    TestBed.inject(LanguageService).setLanguage('en');
    TestBed.inject(RestaurantProfileService).applyProfile({
      ...NEUTRAL_RESTAURANT_PROFILE,
      nameAr: 'مطعم الشام',
      nameEn: 'Al Sham',
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  it('signs in with valid credentials and opens management', () => {
    create();
    submit();
    expect(session.signInManagement).toHaveBeenCalledWith('manager@example.com', 'Password123!');
    expect(navigate).toHaveBeenCalledWith('/management');
  });

  it('opens the page that asked for the sign-in', () => {
    query = { returnUrl: '/management/reports' };
    create();
    submit();
    expect(navigate).toHaveBeenCalledWith('/management/reports');
  });

  it('shows progress and ignores a second press while signing in', () => {
    const answer = new Subject<StaffSession>();
    session.signInManagement.mockReturnValue(answer);
    create();
    submit();

    expect(find('.panel__submit')?.textContent).toContain('Signing in');
    expect(find('.panel__submit')?.getAttribute('aria-disabled')).toBe('true');
    click('.panel__submit');
    expect(session.signInManagement).toHaveBeenCalledTimes(1);
  });

  it.each([
    [401, 'You are not signed in', false],
    [403, 'Access is not allowed', false],
    [429, 'Too many tries', false],
    [0, 'No connection', true],
    [500, 'Something went wrong', true],
  ])('explains a %i answer', (status, title, retry) => {
    session.signInManagement.mockReturnValue(throwError(() => ({ status })));
    create();
    submit();

    expect(alert()).toContain(title);
    expect(find('.panel__retry') !== null).toBe(retry);
    expect(find('.panel__submit')?.getAttribute('aria-disabled')).toBe('false');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not reveal whether the account exists', () => {
    session.signInManagement.mockReturnValue(
      throwError(() => ({ status: 401, error: { detail: 'No such user' } })),
    );
    create();
    submit();
    expect(alert()).toContain('Check the email and password');
    expect(alert()).not.toMatch(/no such user|not found|does not exist/i);
  });

  it('retries with the same details, and follows a language change', () => {
    session.signInManagement.mockReturnValueOnce(throwError(() => ({ status: 0 })));
    create();
    submit();
    TestBed.inject(LanguageService).setLanguage('ar');
    fixture.detectChanges();
    expect(alert()).toContain('لا يوجد اتصال');

    click('.panel__retry');
    expect(session.signInManagement).toHaveBeenCalledTimes(2);
    expect(navigate).toHaveBeenCalledWith('/management');
  });

  it('keeps focus on the form through a retry', async () => {
    session.signInManagement.mockReturnValue(throwError(() => ({ status: 0 })));
    create();
    submit();

    const answer = new Subject<StaffSession>();
    session.signInManagement.mockReturnValue(answer);
    find('.panel__retry')!.focus();
    click('.panel__retry');
    await fixture.whenStable();
    expect(document.activeElement).toBe(find('.panel__submit'));

    answer.error({ status: 0 });
    await fixture.whenStable();
    expect(find('.panel__retry')).not.toBeNull();
    expect(document.activeElement).toBe(find('.panel__retry'));

    session.signInManagement.mockReturnValue(throwError(() => ({ status: 401 })));
    click('.panel__retry');
    await fixture.whenStable();
    expect(document.activeElement).toBe(find('.panel__submit'));
  });

  it('shows associated field errors, focuses the first, and does not submit', () => {
    create();
    click('button[type="submit"]');

    expect(session.signInManagement).not.toHaveBeenCalled();
    expect(email().getAttribute('aria-invalid')).toBe('true');
    expect(email().getAttribute('aria-describedby')).toBe('management-signin-email-error');
    expect(password().getAttribute('aria-invalid')).toBe('true');
    expect(password().getAttribute('aria-describedby')).toBe('management-signin-password-error');
    expect(el().querySelectorAll('.field__error')).toHaveLength(2);
    expect(document.activeElement).toBe(email());

    fill('manager@example.com', '');
    click('button[type="submit"]');
    expect(document.activeElement).toBe(password());
  });

  it('keeps credentials readable in both directions and known to password managers', () => {
    create();
    expect(email().dir).toBe('ltr');
    expect(email().autocomplete).toBe('username');
    expect(password().dir).toBe('ltr');
    expect(password().autocomplete).toBe('current-password');
    expect(find('label[for="management-signin-email"]')?.textContent).toContain('Email');
    expect(find('label[for="management-signin-password"]')?.textContent).toContain('Password');
  });

  it('shows and hides the password with a worded button, and hides it on submit', () => {
    create();
    expect(password().type).toBe('password');
    expect(find('.field__toggle')?.textContent).toContain('Show');
    click('.field__toggle');
    expect(password().type).toBe('text');
    expect(find('.field__toggle')?.getAttribute('aria-label')).toBe('Hide password');

    submit();
    expect(password().type).toBe('password');
  });

  it('shows only the configured identity', () => {
    create();
    expect(find('.brand__name')?.textContent).toContain('Al Sham');
    expect(el().querySelector('img')).toBeNull();

    TestBed.inject(RestaurantProfileService).applyProfile({
      ...NEUTRAL_RESTAURANT_PROFILE,
      nameEn: 'Karam House',
      logoUrl: '/api/menu-images/logo',
    });
    fixture.detectChanges();
    expect(find('.brand__name')?.textContent).toContain('Karam House');
    expect(find('.brand__logo')?.getAttribute('src')).toBe('/api/menu-images/logo');
    find('.brand__logo')!.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(find('.brand__logo')).toBeNull();
  });

  describe('when this browser is already signed in', () => {
    it('says so and continues to the requested page', () => {
      session.getManagementSession.mockReturnValue(of(SIGNED_IN));
      query = { returnUrl: '/management/menu' };
      create();
      expect(el().querySelector('form')).toBeNull();
      expect(find('h1')?.textContent).toContain('already signed in');
      expect(find('.panel__account')?.textContent).toContain('Manager');

      click('.panel__continue');
      expect(navigate).toHaveBeenCalledWith('/management/menu');
    });

    it('still allows another account', () => {
      session.getManagementSession.mockReturnValue(of(SIGNED_IN));
      create();
      click('.panel__use-another');
      submit();
      expect(session.signInManagement).toHaveBeenCalledTimes(1);
    });

    it('moves focus to the email when another account is chosen', async () => {
      session.getManagementSession.mockReturnValue(of(SIGNED_IN));
      create();
      find('.panel__use-another')!.focus();
      click('.panel__use-another');
      await fixture.whenStable();
      expect(document.activeElement).toBe(email());
    });

    it('never replaces a form whose field has been focused, even when empty', () => {
      const answer = new Subject<StaffSession>();
      session.getManagementSession.mockReturnValue(answer);
      create();
      email().focus();
      answer.next(SIGNED_IN);
      fixture.detectChanges();
      expect(el().querySelector('form')).not.toBeNull();
      expect(document.activeElement).toBe(email());
    });

    it('returns to the form when the session is refused meanwhile', async () => {
      session.getManagementSession.mockReturnValue(of(SIGNED_IN));
      create();
      click('.panel__continue');
      await fixture.whenStable();
      fixture.detectChanges();
      expect(el().querySelector('form')).not.toBeNull();
    });

    it('never replaces a form that is already being filled in', () => {
      const answer = new Subject<StaffSession>();
      session.getManagementSession.mockReturnValue(answer);
      create();
      fill('manager@example.com', '');
      answer.next(SIGNED_IN);
      fixture.detectChanges();
      expect(email().value).toBe('manager@example.com');
    });

    it('keeps the form usable when the check fails', () => {
      session.getManagementSession.mockReturnValue(throwError(() => ({ status: 0 })));
      create();
      expect(alert()).toBeNull();
      submit();
      expect(navigate).toHaveBeenCalledWith('/management');
    });
  });
});
