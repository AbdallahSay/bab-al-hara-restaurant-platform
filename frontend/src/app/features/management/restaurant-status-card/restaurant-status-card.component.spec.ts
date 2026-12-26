import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ManagementApiService } from '../management-api.service';
import { RestaurantControlDto } from '../management.models';
import { RestaurantControlStore } from '../restaurant-control.store';
import { RestaurantStatusCardComponent } from './restaurant-status-card.component';

const MOCK_STATUS: RestaurantControlDto = {
  acceptingOrders: true,
  pauseMessageAr: 'مغلق مؤقتاً',
  pauseMessageEn: 'Temporarily closed',
  updatedAtUtc: '2026-08-17T12:00:00Z',
  updatedByStaffDisplayName: 'Manager 1',
  rowVersion: 'AAAAAAAAB98=',
};

describe('RestaurantStatusCardComponent', () => {
  let component: RestaurantStatusCardComponent;
  let fixture: ComponentFixture<RestaurantStatusCardComponent>;
  let apiMock: {
    getRestaurantControlStatus: ReturnType<typeof vi.fn>;
    updateRestaurantControlStatus: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    apiMock = {
      getRestaurantControlStatus: vi.fn().mockReturnValue(of(MOCK_STATUS)),
      updateRestaurantControlStatus: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [RestaurantStatusCardComponent],
      providers: [{ provide: ManagementApiService, useValue: apiMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(RestaurantStatusCardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load and render current operational status', () => {
    expect(apiMock.getRestaurantControlStatus).toHaveBeenCalled();
    expect(component['currentStatus']()).toEqual(MOCK_STATUS);
    expect(component['form'].controls.acceptingOrders.value).toBe(true);
    expect(component['form'].controls.pauseMessageAr.value).toBe('مغلق مؤقتاً');
  });

  it('should update operational status successfully', () => {
    const updatedStatus: RestaurantControlDto = {
      ...MOCK_STATUS,
      acceptingOrders: false,
      rowVersion: 'AAAAAAAAB99=',
    };
    apiMock.updateRestaurantControlStatus.mockReturnValue(of(updatedStatus));

    component['form'].patchValue({
      acceptingOrders: false,
      pauseMessageAr: 'نعتذر عن عدم استقبال طلبات',
    });

    component.save();

    expect(apiMock.updateRestaurantControlStatus).toHaveBeenCalledWith({
      acceptingOrders: false,
      pauseMessageAr: 'نعتذر عن عدم استقبال طلبات',
      pauseMessageEn: 'Temporarily closed',
      rowVersion: 'AAAAAAAAB98=',
    });
    expect(component['currentStatus']()?.rowVersion).toBe('AAAAAAAAB99=');
    expect(component['successMessage']()).toBeTruthy();
  });

  it('should handle concurrency conflict error (409)', () => {
    apiMock.updateRestaurantControlStatus.mockReturnValue(throwError(() => ({ status: 409 })));

    component.save();

    expect(component['error']()).toBeTruthy();
    expect(component['saving']()).toBe(false);
  });

  describe('sharing the record with the management shell', () => {
    const el = () => fixture.nativeElement as HTMLElement;
    const badge = () => el().querySelector('.live-badge');

    function type(selector: string, value: string): void {
      const field = el().querySelector<HTMLTextAreaElement>(selector)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
    }

    function pauseFromShell(rowVersion: string): void {
      apiMock.updateRestaurantControlStatus.mockReturnValue(
        of({ ...MOCK_STATUS, acceptingOrders: false, rowVersion }),
      );
      TestBed.inject(RestaurantControlStore).setAcceptingOrders(false);
      fixture.detectChanges();
    }

    it('follows a pause made in the shell and saves with the new row version', () => {
      pauseFromShell('v2');
      expect(badge()?.classList).toContain('is-paused');
      expect(component['form'].controls.acceptingOrders.value).toBe(false);

      component.save();
      expect(apiMock.updateRestaurantControlStatus).toHaveBeenLastCalledWith(
        expect.objectContaining({ acceptingOrders: false, rowVersion: 'v2' }),
      );
    });

    it('keeps unsaved message text when the shell toggles, and can still save it', () => {
      type('#pause-msg-ar', 'نص غير محفوظ');
      pauseFromShell('v2');

      expect(component['form'].controls.pauseMessageAr.value).toBe('نص غير محفوظ');
      expect(component['error']()).toBeNull();

      component.save();
      expect(apiMock.updateRestaurantControlStatus).toHaveBeenLastCalledWith({
        acceptingOrders: false,
        pauseMessageAr: 'نص غير محفوظ',
        pauseMessageEn: 'Temporarily closed',
        rowVersion: 'v2',
      });
    });

    it('does not adopt a new row version over text that someone else changed too', () => {
      type('#pause-msg-ar', 'نص غير محفوظ');
      apiMock.getRestaurantControlStatus.mockReturnValue(
        of({ ...MOCK_STATUS, pauseMessageAr: 'نص مدير آخر', rowVersion: 'v5' }),
      );
      TestBed.inject(RestaurantControlStore).load();
      fixture.detectChanges();

      expect(component['form'].controls.pauseMessageAr.value).toBe('نص غير محفوظ');
      expect(component['error']()).toBe(
        component['copy']().management.restaurantControl.staleError,
      );
      expect(component['currentStatus']()?.rowVersion).toBe('AAAAAAAAB98=');

      el().querySelector<HTMLButtonElement>('.btn-link')!.click();
      fixture.detectChanges();
      expect(component['form'].controls.pauseMessageAr.value).toBe('نص مدير آخر');
      expect(component['currentStatus']()?.rowVersion).toBe('v5');
      expect(component['error']()).toBeNull();
    });

    it('reloads the true state after its own 409 and keeps the typed text', () => {
      type('#pause-msg-ar', 'نص غير محفوظ');
      apiMock.updateRestaurantControlStatus.mockReturnValue(throwError(() => ({ status: 409 })));
      apiMock.getRestaurantControlStatus.mockReturnValue(
        of({ ...MOCK_STATUS, acceptingOrders: false, rowVersion: 'v7' }),
      );

      component.save();
      fixture.detectChanges();

      expect(badge()?.classList).toContain('is-paused');
      expect(component['form'].controls.pauseMessageAr.value).toBe('نص غير محفوظ');
      expect(component['error']()).toBe(
        component['copy']().management.restaurantControl.staleError,
      );
      expect(component['currentStatus']()?.rowVersion).toBe('v7');
    });

    it('never shows an unknown status as open, and offers a retry', () => {
      apiMock.getRestaurantControlStatus.mockReturnValue(throwError(() => ({ status: 500 })));
      TestBed.inject(RestaurantControlStore).load();
      fixture.detectChanges();

      expect(badge()).toBeNull();
      expect(el().querySelector('form')).toBeNull();

      apiMock.getRestaurantControlStatus.mockReturnValue(of(MOCK_STATUS));
      el().querySelector<HTMLButtonElement>('.alert .btn-link')!.click();
      fixture.detectChanges();
      expect(badge()?.classList).toContain('is-open');
      expect(el().querySelector('form')).not.toBeNull();
    });
  });
});
