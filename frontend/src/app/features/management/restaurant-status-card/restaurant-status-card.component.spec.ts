import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LanguageService } from '../../../core/i18n/language.service';
import { ManagementApiService } from '../management-api.service';
import { RestaurantControlDto } from '../management.models';
import { RestaurantControlStore } from '../restaurant-control.store';
import { RestaurantStatusCardComponent } from './restaurant-status-card.component';

/** As the server answers: a message exists only while orders are paused. */
const OPEN: RestaurantControlDto = {
  acceptingOrders: true,
  pauseMessageAr: null,
  pauseMessageEn: null,
  updatedAtUtc: '2026-08-17T12:00:00Z',
  updatedByStaffDisplayName: 'Manager 1',
  rowVersion: 'v1',
};
const PAUSED: RestaurantControlDto = {
  ...OPEN,
  acceptingOrders: false,
  pauseMessageAr: 'مغلق مؤقتاً',
  pauseMessageEn: 'Temporarily closed',
  rowVersion: 'v2',
};

describe('RestaurantStatusCardComponent', () => {
  let fixture: ComponentFixture<RestaurantStatusCardComponent>;
  let apiMock: {
    getRestaurantControlStatus: ReturnType<typeof vi.fn>;
    updateRestaurantControlStatus: ReturnType<typeof vi.fn>;
  };
  const dialogPrototype = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;
  const originalDialog = { showModal: dialogPrototype.showModal, close: dialogPrototype.close };

  const el = () => fixture.nativeElement as HTMLElement;
  const find = <T extends HTMLElement>(selector: string) => el().querySelector<T>(selector);
  const state = () => find('.order-status__state');
  const problem = () => find('[role="alert"]')?.textContent ?? null;
  const dialog = () => find<HTMLDialogElement>('dialog');
  const message = (language: 'ar' | 'en') =>
    find<HTMLTextAreaElement>(`#pause-msg-${language}`)!.value;
  const update = () => apiMock.updateRestaurantControlStatus;

  function click(selector: string): void {
    find(selector)!.click();
    fixture.detectChanges();
  }

  function type(language: 'ar' | 'en', value: string): void {
    const field = find<HTMLTextAreaElement>(`#pause-msg-${language}`)!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function create(status: RestaurantControlDto): void {
    apiMock.getRestaurantControlStatus.mockReturnValue(of(status));
    fixture = TestBed.createComponent(RestaurantStatusCardComponent);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
  }

  function reload(status: RestaurantControlDto): void {
    apiMock.getRestaurantControlStatus.mockReturnValue(of(status));
    TestBed.inject(RestaurantControlStore).load();
    fixture.detectChanges();
  }

  function toggleFromShell(answer: RestaurantControlDto): void {
    update().mockReturnValue(of(answer));
    TestBed.inject(RestaurantControlStore).setAcceptingOrders(answer.acceptingOrders);
    fixture.detectChanges();
  }

  beforeEach(() => {
    // jsdom has the element but not its modal behaviour.
    dialogPrototype.showModal = function (this: HTMLDialogElement) {
      this.open = true;
    };
    dialogPrototype.close = function (this: HTMLDialogElement) {
      this.open = false;
    };
    apiMock = {
      getRestaurantControlStatus: vi.fn(),
      updateRestaurantControlStatus: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: ManagementApiService, useValue: apiMock }],
    });
    TestBed.inject(LanguageService).setLanguage('en');
  });

  afterEach(() => {
    dialogPrototype.showModal = originalDialog.showModal;
    dialogPrototype.close = originalDialog.close;
    fixture.destroy();
  });

  describe('while orders are open', () => {
    beforeEach(() => create(OPEN));

    it('says so in words', () => {
      expect(state()?.classList).toContain('is-open');
      expect(state()?.textContent).toContain('Accepting orders');
    });

    it('offers no message to save, because the server drops it', () => {
      const outsideDialog = Array.from(el().querySelectorAll('textarea')).filter(
        (field) => !field.closest('dialog'),
      );
      expect(outsideDialog.length).toBe(0);
      expect(find('button[type="submit"]')).toBeNull();
    });

    it('asks once before pausing, then sends the messages with the pause', () => {
      update().mockReturnValue(of({ ...PAUSED, pauseMessageAr: 'نعود بعد ساعة' }));
      click('.order-status__pause');
      expect(dialog()?.open).toBe(true);
      expect(update()).not.toHaveBeenCalled();

      type('ar', '  نعود بعد ساعة ');
      type('en', '   ');
      click('.pause-dialog__confirm');
      expect(update()).toHaveBeenCalledTimes(1);
      expect(update()).toHaveBeenCalledWith({
        acceptingOrders: false,
        pauseMessageAr: 'نعود بعد ساعة',
        pauseMessageEn: null,
        rowVersion: 'v1',
      });
      expect(find('dialog[open]')).toBeNull();
      expect(state()?.classList).toContain('is-paused');
      expect(message('ar')).toBe('نعود بعد ساعة');
      expect(find('.order-status__unsaved')).toBeNull();
    });

    it('does nothing when the answer is no, and keeps the typed text for next time', () => {
      click('.order-status__pause');
      type('ar', 'نعود بعد ساعة');
      click('.pause-dialog__cancel');

      expect(dialog()?.open).toBe(false);
      expect(update()).not.toHaveBeenCalled();
      expect(state()?.classList).toContain('is-open');
      click('.order-status__pause');
      expect(message('ar')).toBe('نعود بعد ساعة');
    });

    it('stays open until the server confirms, and cannot be pressed twice', () => {
      const answer = new Subject<RestaurantControlDto>();
      update().mockReturnValue(answer);
      click('.order-status__pause');
      click('.pause-dialog__confirm');

      expect(state()?.classList).toContain('is-open');
      expect(find('.order-status__pause')?.getAttribute('aria-disabled')).toBe('true');
      click('.order-status__pause');
      expect(dialog()?.open).toBe(false);

      answer.next(PAUSED);
      fixture.detectChanges();
      expect(state()?.classList).toContain('is-paused');
    });

    it('says when the pause was not confirmed, and keeps the text', () => {
      update().mockReturnValue(throwError(() => ({ status: 500 })));
      click('.order-status__pause');
      type('en', 'Back soon');
      click('.pause-dialog__confirm');

      expect(problem()).toContain('We could not confirm the change');
      expect(state()?.classList).toContain('is-open');
      expect(message('en')).toBe('Back soon');
    });

    it('shows an unsaved draft as unsaved after a pause made in the shell', () => {
      click('.order-status__pause');
      type('ar', 'مسودة');
      click('.pause-dialog__cancel');
      toggleFromShell({ ...PAUSED, pauseMessageAr: null, pauseMessageEn: null });

      expect(message('ar')).toBe('مسودة');
      expect(find('.order-status__unsaved')).not.toBeNull();
      expect(problem()).toBeNull();
    });
  });

  describe('while orders are paused', () => {
    beforeEach(() => create(PAUSED));

    it('shows the saved messages', () => {
      expect(state()?.classList).toContain('is-paused');
      expect(state()?.textContent).toContain('Orders paused');
      expect(message('ar')).toBe('مغلق مؤقتاً');
      expect(message('en')).toBe('Temporarily closed');
    });

    it('saves a changed message without asking to pause again', () => {
      type('ar', 'نعتذر');
      expect(find('.order-status__unsaved')).not.toBeNull();
      update().mockReturnValue(of({ ...PAUSED, pauseMessageAr: 'نعتذر', rowVersion: 'v3' }));
      click('button[type="submit"]');

      expect(update()).toHaveBeenCalledWith({
        acceptingOrders: false,
        pauseMessageAr: 'نعتذر',
        pauseMessageEn: 'Temporarily closed',
        rowVersion: 'v2',
      });
      expect(find('.order-status__saved')).not.toBeNull();
      expect(find('.order-status__unsaved')).toBeNull();

      type('ar', 'نعتذر جدًا');
      expect(find('.order-status__saved')).toBeNull();
    });

    it('resumes directly, and says nothing was saved for customers to read', () => {
      update().mockReturnValue(of({ ...OPEN, rowVersion: 'v3' }));
      click('.order-status__resume');

      expect(update()).toHaveBeenCalledWith(
        expect.objectContaining({ acceptingOrders: true, rowVersion: 'v2' }),
      );
      expect(state()?.classList).toContain('is-open');
      expect(find('.order-status__saved')).toBeNull();
      expect(message('ar')).toBe('');
    });

    it('moves focus to the new state when the pressed button is gone', async () => {
      update().mockReturnValue(of({ ...OPEN, rowVersion: 'v3' }));
      find('.order-status__resume')!.focus();
      click('.order-status__resume');
      await fixture.whenStable();
      expect(document.activeElement).toBe(state());
    });

    it('keeps an unsaved message when resumed, without calling it a conflict', () => {
      type('ar', 'نص غير محفوظ');
      toggleFromShell({ ...OPEN, rowVersion: 'v3' });
      expect(problem()).toBeNull();
      click('.order-status__pause');
      expect(message('ar')).toBe('نص غير محفوظ');

      update().mockReturnValue(of({ ...PAUSED, rowVersion: 'v4' }));
      click('.pause-dialog__confirm');
      expect(update()).toHaveBeenLastCalledWith(
        expect.objectContaining({ pauseMessageAr: 'نص غير محفوظ', rowVersion: 'v3' }),
      );
    });

    it('explains the default message, and the limit only near its end', () => {
      expect(find('#pause-msg-hint')?.textContent).toContain('customers see');
      expect(find('.message-fields__length')).toBeNull();
      type('en', 'x'.repeat(290));
      expect(find('.message-fields__length')?.textContent).toContain('290 / 300');
    });
  });

  describe('sharing the record with the management shell', () => {
    it('follows a pause made in the shell and saves with the new row version', () => {
      create(OPEN);
      toggleFromShell({ ...PAUSED, rowVersion: 'v5' });
      expect(state()?.classList).toContain('is-paused');

      click('button[type="submit"]');
      expect(update()).toHaveBeenLastCalledWith(
        expect.objectContaining({ acceptingOrders: false, rowVersion: 'v5' }),
      );
    });

    it('clears its own old problem when the shell changes the status', () => {
      create(OPEN);
      update().mockReturnValue(throwError(() => ({ status: 500 })));
      click('.order-status__pause');
      click('.pause-dialog__confirm');
      expect(problem()).not.toBeNull();

      toggleFromShell(PAUSED);
      expect(problem()).toBeNull();
    });

    it('does not adopt a new row version over text that someone else changed too', () => {
      create(PAUSED);
      type('ar', 'نص غير محفوظ');
      reload({ ...PAUSED, pauseMessageAr: 'نص مدير آخر', rowVersion: 'v5' });

      expect(message('ar')).toBe('نص غير محفوظ');
      expect(problem()).toContain('Someone else changed the message first');

      update().mockReturnValue(throwError(() => ({ status: 409 })));
      click('button[type="submit"]');
      expect(update()).toHaveBeenLastCalledWith(expect.objectContaining({ rowVersion: 'v2' }));
      expect(problem()).toContain('Someone else changed the message first');

      click('.order-status__use-saved');
      expect(message('ar')).toBe('نص مدير آخر');
      expect(problem()).toBeNull();
      click('button[type="submit"]');
      expect(update()).toHaveBeenLastCalledWith(expect.objectContaining({ rowVersion: 'v5' }));
    });

    it('reloads the true state after its own 409 and keeps the typed text', () => {
      create(OPEN);
      click('.order-status__pause');
      type('ar', 'نص غير محفوظ');
      update().mockReturnValue(throwError(() => ({ status: 409 })));
      apiMock.getRestaurantControlStatus.mockReturnValue(
        of({ ...PAUSED, pauseMessageAr: null, pauseMessageEn: null, rowVersion: 'v7' }),
      );
      click('.pause-dialog__confirm');

      expect(state()?.classList).toContain('is-paused');
      expect(message('ar')).toBe('نص غير محفوظ');
      expect(problem()).toContain('Someone else changed the status first');

      update().mockReturnValue(of({ ...PAUSED, rowVersion: 'v8' }));
      click('button[type="submit"]');
      expect(update()).toHaveBeenLastCalledWith(expect.objectContaining({ rowVersion: 'v7' }));
      expect(problem()).toBeNull();
    });

    it('never shows an unknown status as open, and offers a retry', () => {
      create(OPEN);
      apiMock.getRestaurantControlStatus.mockReturnValue(throwError(() => ({ status: 500 })));
      TestBed.inject(RestaurantControlStore).load();
      fixture.detectChanges();

      expect(state()).toBeNull();
      expect(find('form')).toBeNull();
      expect(find('.order-status__pause')).toBeNull();

      apiMock.getRestaurantControlStatus.mockReturnValue(of(OPEN));
      click('.order-status__retry');
      expect(state()?.classList).toContain('is-open');
    });

    it('warns that the typed text goes away, then moves focus to the message', async () => {
      create(PAUSED);
      type('ar', 'نص غير محفوظ');
      reload({ ...PAUSED, pauseMessageAr: 'نص مدير آخر', rowVersion: 'v5' });
      expect(problem()).toContain('the text you typed will be removed');

      find('.order-status__use-saved')!.focus();
      click('.order-status__use-saved');
      await fixture.whenStable();
      expect(document.activeElement).toBe(find('#pause-msg-ar'));
    });

    it('keeps focus in the card through a retry that fails and one that works', async () => {
      create(OPEN);
      const store = TestBed.inject(RestaurantControlStore);
      apiMock.getRestaurantControlStatus.mockReturnValue(throwError(() => ({ status: 500 })));
      store.load();
      fixture.detectChanges();

      const answer = new Subject<RestaurantControlDto>();
      apiMock.getRestaurantControlStatus.mockReturnValue(answer);
      find('.order-status__retry')!.focus();
      click('.order-status__retry');
      await fixture.whenStable();
      expect(document.activeElement).toBe(state());

      answer.error({ status: 500 });
      await fixture.whenStable();
      expect(document.activeElement).toBe(find('.order-status__retry'));

      apiMock.getRestaurantControlStatus.mockReturnValue(of(OPEN));
      click('.order-status__retry');
      await fixture.whenStable();
      expect(document.activeElement).toBe(state());
      expect(state()?.classList).toContain('is-open');
    });

    it('shows neither open nor paused while loading', () => {
      apiMock.getRestaurantControlStatus.mockReturnValue(NEVER);
      fixture = TestBed.createComponent(RestaurantStatusCardComponent);
      fixture.detectChanges();
      expect(state()?.classList).toContain('is-unknown');
      expect(el().querySelectorAll('button').length).toBe(0);
    });
  });

  describe('last change', () => {
    const change = () => find('.order-status__change');

    it('shows a readable date in the current language, and who made it', () => {
      create(OPEN);
      expect(change()?.textContent).toContain('August 17, 2026');
      expect(change()?.textContent).not.toContain('2026-08-17T');
      expect(change()?.textContent).toMatch(/by\s+Manager 1/);
      expect(find('time')?.getAttribute('datetime')).toBe('2026-08-17T12:00:00Z');

      TestBed.inject(LanguageService).setLanguage('ar');
      fixture.detectChanges();
      expect(change()?.textContent).toContain('أغسطس');
    });

    it('names nobody when the record was created by the system', () => {
      create({ ...OPEN, updatedByStaffDisplayName: 'System' });
      expect(change()?.textContent).not.toContain('System');
    });
  });
});
