import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, Observable, of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../../app.routes';
import { LanguageService } from '../../../core/i18n/language.service';
import {
  NEUTRAL_RESTAURANT_PROFILE,
  RestaurantProfileService,
} from '../../../core/restaurant/restaurant-profile.service';
import { StaffSessionService } from '../../kitchen/staff-session.service';
import { EmployeeApiService } from '../employee-api.service';
import { ManagementApiService } from '../management-api.service';
import { RestaurantControlDto } from '../management.models';
import { OperationsRealtimeService } from '../operations-realtime.service';

const LANGUAGE_KEY = 'bab-al-hara.language';

const OPEN: RestaurantControlDto = {
  acceptingOrders: true,
  pauseMessageAr: 'نعود بعد ساعة',
  pauseMessageEn: 'Back in an hour',
  updatedAtUtc: '2026-08-17T12:00:00Z',
  updatedByStaffDisplayName: 'Manager 1',
  rowVersion: 'v1',
};
const PAUSED: RestaurantControlDto = { ...OPEN, acceptingOrders: false, rowVersion: 'v2' };

const SECTIONS = [
  ['/management', 'الرئيسية'],
  ['/management/operations', 'العمليات'],
  ['/management/menu', 'القائمة'],
  ['/management/employees', 'الموظفون'],
  ['/management/reports', 'التقارير'],
  ['/management/settings', 'الإعدادات'],
] as const;

describe('ManagementShell', () => {
  let harness: RouterTestingHarness;
  let session: {
    getManagementSession: ReturnType<typeof vi.fn>;
    signOutManagement: ReturnType<typeof vi.fn>;
  };
  let api: Record<string, ReturnType<typeof vi.fn>>;
  const dialogPrototype = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;
  const originalDialog = { showModal: dialogPrototype.showModal, close: dialogPrototype.close };

  const root = () => harness.fixture.nativeElement as HTMLElement;
  const find = <T extends HTMLElement>(selector: string) => root().querySelector<T>(selector);
  const click = (selector: string) => {
    find(selector)!.click();
    harness.detectChanges();
  };
  const statusText = () => find('.status__info')!.textContent;
  const pauseDialog = () => find<HTMLDialogElement>('.pause-dialog')!;

  async function open(url = '/management'): Promise<void> {
    harness = await RouterTestingHarness.create(url);
    harness.detectChanges();
  }

  beforeEach(() => {
    localStorage.setItem(LANGUAGE_KEY, 'ar');

    // jsdom has the element but not its modal behaviour.
    dialogPrototype.showModal = function (this: HTMLDialogElement) {
      this.open = true;
    };
    dialogPrototype.close = function (this: HTMLDialogElement) {
      this.open = false;
    };

    session = {
      getManagementSession: vi.fn().mockReturnValue(of({ isAuthenticated: true })),
      signOutManagement: vi.fn().mockReturnValue(of(undefined)),
    };
    api = {
      getRestaurantControlStatus: vi.fn().mockReturnValue(of(OPEN)),
      updateRestaurantControlStatus: vi.fn().mockReturnValue(of(PAUSED)),
      getCategories: vi.fn().mockReturnValue(of([])),
      getMenuItems: vi.fn().mockReturnValue(of([])),
      getRestaurantProfile: vi.fn().mockReturnValue(NEVER),
      getOperationsSnapshot: vi.fn().mockReturnValue(NEVER),
      getReports: vi.fn().mockReturnValue(NEVER),
    };

    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: StaffSessionService, useValue: session },
        { provide: ManagementApiService, useValue: api },
        { provide: EmployeeApiService, useValue: { getEmployees: () => of([]) } },
        {
          provide: OperationsRealtimeService,
          useValue: {
            start: () => Promise.resolve(),
            stop: () => Promise.resolve(),
            status: () => 'connected',
            operationsUpdated$: NEVER,
            orderCreated$: NEVER,
            orderStatusChanged$: NEVER,
            driverAssigned$: NEVER,
            reconnected$: NEVER,
          },
        },
      ],
    });
    TestBed.inject(RestaurantProfileService).applyProfile({
      ...NEUTRAL_RESTAURANT_PROFILE,
      nameAr: 'مطعم الشام',
      nameEn: 'Al Sham',
    });
  });

  afterEach(() => {
    dialogPrototype.showModal = originalDialog.showModal;
    dialogPrototype.close = originalDialog.close;
    localStorage.removeItem(LANGUAGE_KEY);
    document.documentElement.removeAttribute('style');
  });

  describe('navigation', () => {
    it('shows exactly the six sections, each with an icon and a word', async () => {
      await open();
      const links = Array.from(root().querySelectorAll('nav a'));
      expect(links.map((link) => [link.getAttribute('href'), link.textContent?.trim()])).toEqual(
        SECTIONS.map((section) => [...section]),
      );
      expect(links.every((link) => link.querySelector('svg') !== null)).toBe(true);
      expect(root().textContent).not.toContain('مناطق التوصيل');
      expect(root().innerHTML).not.toMatch(/delivery-?areas/i);
    });

    it.each(SECTIONS)('marks only the current section on %s', async (path, label) => {
      await open(path);
      const current = root().querySelectorAll('nav [aria-current]');
      expect(current.length).toBe(1);
      expect(current[0]!.getAttribute('aria-current')).toBe('page');
      expect(current[0]!.textContent).toContain(label);
      expect(current[0]!.classList).toContain('is-current');
    });

    it.each(SECTIONS)('has one page heading and one main landmark on %s', async (path) => {
      await open(path);
      expect(root().querySelectorAll('h1').length).toBe(1);
      expect(root().querySelectorAll('main').length).toBe(1);
      expect(root().querySelectorAll('main h1').length).toBe(1);
      expect(root().querySelectorAll('nav').length).toBe(1);
    });

    it('checks the session again on every move between sections', async () => {
      await open();
      const shell = find('app-management-shell');
      session.getManagementSession.mockClear();

      await harness.navigateByUrl('/management/menu');
      expect(session.getManagementSession).toHaveBeenCalledTimes(1);
      await harness.navigateByUrl('/management/reports');
      expect(session.getManagementSession).toHaveBeenCalledTimes(2);
      expect(find('app-management-shell')).toBe(shell);
    });

    it('sends an expired session to sign-in with the requested section as returnUrl', async () => {
      await open();
      session.getManagementSession.mockReturnValue(of({ isAuthenticated: false }));

      await harness.navigateByUrl('/management/reports');
      expect(TestBed.inject(Router).url).toBe(
        '/management/sign-in?returnUrl=%2Fmanagement%2Freports',
      );
      expect(find('app-management-shell')).toBeNull();
    });
  });

  describe('identity and tools', () => {
    it('shows the configured name, and its initial when there is no logo', async () => {
      await open();
      expect(find('.brand__name')?.textContent).toContain('مطعم الشام');
      expect(find('.brand__mark')?.textContent?.trim()).toBe('م');
      expect(find('.brand__logo')).toBeNull();
    });

    it('shows profile changes at once, and falls back when the logo cannot load', async () => {
      await open();
      TestBed.inject(RestaurantProfileService).applyProfile({
        ...NEUTRAL_RESTAURANT_PROFILE,
        nameAr: 'بيت الكرم',
        logoUrl: '/api/menu-images/logo',
      });
      harness.detectChanges();
      expect(find('.brand__name')?.textContent).toContain('بيت الكرم');
      expect(find('.brand__logo')?.getAttribute('src')).toBe('/api/menu-images/logo');

      find('.brand__logo')!.dispatchEvent(new Event('error'));
      harness.detectChanges();
      expect(find('.brand__logo')).toBeNull();
      expect(find('.brand__mark')?.textContent?.trim()).toBe('ب');
    });

    it('opens the customer site in a new tab without giving it an opener', async () => {
      await open();
      const newTabLinks = Array.from(root().querySelectorAll('a[target="_blank"]'));
      expect(newTabLinks.length).toBe(1);
      expect(newTabLinks[0]!.getAttribute('href')).toBe('/');
      expect(newTabLinks[0]!.getAttribute('rel')).toContain('noopener');
      expect(newTabLinks[0]!.textContent).toContain('موقع العميل');
    });

    it('switches the language', async () => {
      await open();
      click('.tools__language[lang="en"]');
      expect(TestBed.inject(LanguageService).current()).toBe('en');
      expect(find('nav a')?.textContent).toContain('Home');
      expect(find('.tools__language[lang="en"]')?.getAttribute('aria-pressed')).toBe('true');
    });

    it.each([
      ['succeeds', () => of(undefined)],
      ['fails', () => throwError(() => new Error('offline'))],
    ] as [string, () => Observable<undefined>][])(
      'goes to sign-in when signing out %s',
      async (_case, response) => {
        await open();
        session.signOutManagement.mockReturnValue(response());
        click('.tools__sign-out');
        await harness.fixture.whenStable();

        expect(session.signOutManagement).toHaveBeenCalledTimes(1);
        expect(TestBed.inject(Router).url).toBe('/management/sign-in');
      },
    );
  });

  describe('restaurant status', () => {
    it('asks before pausing, and does nothing when the answer is no', async () => {
      await open('/management/menu');
      expect(statusText()).toContain('نستقبل الطلبات');

      click('.status__action');
      expect(pauseDialog().open).toBe(true);
      expect(api['updateRestaurantControlStatus']).not.toHaveBeenCalled();

      click('.pause-dialog__cancel');
      expect(pauseDialog().open).toBe(false);
      expect(api['updateRestaurantControlStatus']).not.toHaveBeenCalled();
      expect(statusText()).toContain('نستقبل الطلبات');
    });

    it('pauses after confirmation and shows it only once the server confirms', async () => {
      const response = new Subject<RestaurantControlDto>();
      api['updateRestaurantControlStatus']!.mockReturnValue(response);
      await open('/management/menu');

      click('.status__action');
      click('.pause-dialog__confirm');
      expect(pauseDialog().open).toBe(false);
      expect(api['updateRestaurantControlStatus']).toHaveBeenCalledWith({
        acceptingOrders: false,
        pauseMessageAr: 'نعود بعد ساعة',
        pauseMessageEn: 'Back in an hour',
        rowVersion: 'v1',
      });
      expect(statusText()).toContain('نستقبل الطلبات');
      expect(find('.status__action')?.getAttribute('aria-disabled')).toBe('true');

      click('.status__action');
      expect(pauseDialog().open).toBe(false);

      response.next(PAUSED);
      harness.detectChanges();
      expect(statusText()).toContain('الطلبات متوقفة');
      expect(find('.status__action')?.textContent).toContain('استئناف الطلبات');
    });

    it('resumes directly, keeping the saved messages', async () => {
      api['getRestaurantControlStatus']!.mockReturnValue(of(PAUSED));
      api['updateRestaurantControlStatus']!.mockReturnValue(of({ ...OPEN, rowVersion: 'v3' }));
      await open('/management/menu');

      click('.status__action');
      expect(pauseDialog().open).toBe(false);
      expect(api['updateRestaurantControlStatus']).toHaveBeenCalledWith({
        acceptingOrders: true,
        pauseMessageAr: 'نعود بعد ساعة',
        pauseMessageEn: 'Back in an hour',
        rowVersion: 'v2',
      });
      expect(statusText()).toContain('نستقبل الطلبات');
    });

    it('reloads and explains when someone else changed the status first', async () => {
      await open('/management/menu');
      api['updateRestaurantControlStatus']!.mockReturnValue(throwError(() => ({ status: 409 })));
      api['getRestaurantControlStatus']!.mockReturnValue(of({ ...PAUSED, rowVersion: 'v9' }));

      click('.status__action');
      click('.pause-dialog__confirm');
      expect(statusText()).toContain('الطلبات متوقفة');
      expect(find('.status__notice')?.textContent).toContain('تغيرت حالة المطعم من مكان آخر');
    });

    it('says so when the change fails, leaving the confirmed state', async () => {
      await open('/management/menu');
      api['updateRestaurantControlStatus']!.mockReturnValue(throwError(() => ({ status: 500 })));

      click('.status__action');
      click('.pause-dialog__confirm');
      expect(statusText()).toContain('نستقبل الطلبات');
      expect(find('.status__notice')?.textContent).toContain('تعذر تحديث الحالة');
    });

    it('keeps focus in the status bar through a retry that fails and one that works', async () => {
      api['getRestaurantControlStatus']!.mockReturnValue(throwError(() => ({ status: 500 })));
      await open('/management/menu');
      document.body.appendChild(root());

      const answer = new Subject<RestaurantControlDto>();
      api['getRestaurantControlStatus']!.mockReturnValue(answer);
      find('.status__retry')!.focus();
      click('.status__retry');
      await harness.fixture.whenStable();
      expect(document.activeElement).toBe(find('.status__state'));

      answer.error({ status: 500 });
      await harness.fixture.whenStable();
      expect(find('.status__retry')).not.toBeNull();
      expect(document.activeElement).toBe(find('.status__retry'));

      api['getRestaurantControlStatus']!.mockReturnValue(of(OPEN));
      click('.status__retry');
      await harness.fixture.whenStable();
      expect(document.activeElement).toBe(find('.status__state'));
    });

    it('does not resume a paused restaurant when retry is pressed twice', async () => {
      const clock = vi.spyOn(Date, 'now').mockReturnValue(10_000);
      try {
        api['getRestaurantControlStatus']!.mockReturnValue(throwError(() => ({ status: 500 })));
        await open('/management/menu');

        api['getRestaurantControlStatus']!.mockReturnValue(of(PAUSED));
        click('.status__retry');
        clock.mockReturnValue(10_200);
        click('.status__action');
        expect(api['updateRestaurantControlStatus']).not.toHaveBeenCalled();

        clock.mockReturnValue(11_000);
        click('.status__action');
        expect(api['updateRestaurantControlStatus']).toHaveBeenCalledTimes(1);
      } finally {
        clock.mockRestore();
      }
    });

    it('drops an outdated notice when the status changes from the Home card', async () => {
      await open();
      api['updateRestaurantControlStatus']!.mockReturnValue(throwError(() => ({ status: 500 })));
      click('.status__action');
      find('app-management-shell > app-pause-dialog .pause-dialog__confirm')!.click();
      harness.detectChanges();
      expect(find('.status__notice')).not.toBeNull();

      const answer = new Subject<RestaurantControlDto>();
      api['updateRestaurantControlStatus']!.mockReturnValue(answer);
      click('.order-status__pause');
      click('app-restaurant-status-card .pause-dialog__confirm');
      expect(find('.status__notice')).toBeNull();
      answer.next(PAUSED);
      harness.detectChanges();
      expect(statusText()).toContain('الطلبات متوقفة');
      expect(find('.order-status__state')?.classList).toContain('is-paused');
    });

    it('shows neither open nor paused while loading', async () => {
      api['getRestaurantControlStatus']!.mockReturnValue(NEVER);
      await open('/management/menu');
      expect(statusText()).toContain('جاري التحقق');
      expect(statusText()).not.toContain('نستقبل الطلبات');
      expect(find('.status__action')).toBeNull();
    });

    it('explains a failed load, keeps the page usable, and recovers on retry', async () => {
      api['getRestaurantControlStatus']!.mockReturnValue(throwError(() => ({ status: 500 })));
      await open('/management/menu');
      expect(statusText()).toContain('تعذر تحميل حالة المطعم');
      expect(statusText()).not.toContain('نستقبل الطلبات');
      expect(find('main h1')).not.toBeNull();

      api['getRestaurantControlStatus']!.mockReturnValue(of(OPEN));
      click('.status__retry');
      expect(statusText()).toContain('نستقبل الطلبات');
      expect(find('.status__retry')).toBeNull();
    });

    it('shares one record with the status card on the home page', async () => {
      await open('/management');
      expect(find('.order-status__state')?.classList).toContain('is-open');

      click('.status__action');
      click('app-management-shell > app-pause-dialog .pause-dialog__confirm');
      expect(find('.order-status__state')?.classList).toContain('is-paused');

      api['updateRestaurantControlStatus']!.mockReturnValue(of({ ...OPEN, rowVersion: 'v3' }));
      click('.order-status__resume');
      expect(api['updateRestaurantControlStatus']).toHaveBeenLastCalledWith(
        expect.objectContaining({ acceptingOrders: true, rowVersion: 'v2' }),
      );
      expect(statusText()).toContain('نستقبل الطلبات');
    });
  });
});
