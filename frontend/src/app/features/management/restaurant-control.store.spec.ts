import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ManagementApiService } from './management-api.service';
import { RestaurantControlDto } from './management.models';
import { RestaurantControlOutcome, RestaurantControlStore } from './restaurant-control.store';

const OPEN: RestaurantControlDto = {
  acceptingOrders: true,
  pauseMessageAr: 'نعود بعد ساعة',
  pauseMessageEn: 'Back in an hour',
  updatedAtUtc: '2026-08-17T12:00:00Z',
  updatedByStaffDisplayName: 'Manager 1',
  rowVersion: 'v1',
};
const PAUSED: RestaurantControlDto = { ...OPEN, acceptingOrders: false, rowVersion: 'v2' };

describe('RestaurantControlStore', () => {
  let store: RestaurantControlStore;
  let api: {
    getRestaurantControlStatus: ReturnType<typeof vi.fn>;
    updateRestaurantControlStatus: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    api = {
      getRestaurantControlStatus: vi.fn().mockReturnValue(of(OPEN)),
      updateRestaurantControlStatus: vi.fn().mockReturnValue(of(PAUSED)),
    };
    TestBed.configureTestingModule({
      providers: [{ provide: ManagementApiService, useValue: api }],
    });
    store = TestBed.inject(RestaurantControlStore);
  });

  it('keeps the status unknown until the server answers', () => {
    const response = new Subject<RestaurantControlDto>();
    api.getRestaurantControlStatus.mockReturnValue(response);

    store.load();
    expect(store.loading()).toBe(true);
    expect(store.status()).toBeNull();

    store.load();
    expect(api.getRestaurantControlStatus).toHaveBeenCalledTimes(1);

    response.next(OPEN);
    expect(store.status()).toEqual(OPEN);
    expect(store.loading()).toBe(false);
  });

  it('drops the known status when a refresh fails, and recovers on the next load', () => {
    store.load();
    api.getRestaurantControlStatus.mockReturnValue(throwError(() => ({ status: 500 })));
    store.load();
    expect(store.status()).toBeNull();
    expect(store.loadFailed()).toBe(true);

    api.getRestaurantControlStatus.mockReturnValue(of(PAUSED));
    store.load();
    expect(store.status()).toEqual(PAUSED);
    expect(store.loadFailed()).toBe(false);
  });

  it('keeps the saved messages and sends the row version when toggling', () => {
    store.load();
    store.setAcceptingOrders(false);

    expect(api.updateRestaurantControlStatus).toHaveBeenCalledWith({
      acceptingOrders: false,
      pauseMessageAr: 'نعود بعد ساعة',
      pauseMessageEn: 'Back in an hour',
      rowVersion: 'v1',
    });
    expect(store.status()).toEqual(PAUSED);
  });

  it('is never optimistic and ignores a second change while one is in flight', () => {
    const response = new Subject<RestaurantControlDto>();
    api.updateRestaurantControlStatus.mockReturnValue(response);
    store.load();

    store.setAcceptingOrders(false);
    store.setAcceptingOrders(false);
    expect(api.updateRestaurantControlStatus).toHaveBeenCalledTimes(1);
    expect(store.updating()).toBe(true);
    expect(store.status()?.acceptingOrders).toBe(true);

    response.next(PAUSED);
    expect(store.updating()).toBe(false);
    expect(store.status()?.acceptingOrders).toBe(false);
  });

  it('reloads the true state on 409 before reporting the conflict', () => {
    store.load();
    const reload = new Subject<RestaurantControlDto>();
    api.updateRestaurantControlStatus.mockReturnValue(throwError(() => ({ status: 409 })));
    api.getRestaurantControlStatus.mockReturnValue(reload);

    let outcome: RestaurantControlOutcome | undefined;
    store.setAcceptingOrders(false).subscribe((result) => (outcome = result));
    expect(store.updating()).toBe(true);
    expect(outcome).toBeUndefined();

    reload.next({ ...PAUSED, rowVersion: 'v9' });
    expect(outcome).toBe('conflict');
    expect(store.updating()).toBe(false);
    expect(store.status()?.rowVersion).toBe('v9');
  });

  it('leaves the status unchanged when the change fails', () => {
    store.load();
    api.updateRestaurantControlStatus.mockReturnValue(throwError(() => ({ status: 500 })));

    let outcome: RestaurantControlOutcome | undefined;
    store.setAcceptingOrders(false).subscribe((result) => (outcome = result));
    expect(outcome).toBe('failed');
    expect(store.status()).toEqual(OPEN);
    expect(store.updating()).toBe(false);
  });

  it('ignores a slow refresh that answers after a newer change', () => {
    store.load();
    const slowRefresh = new Subject<RestaurantControlDto>();
    api.getRestaurantControlStatus.mockReturnValue(slowRefresh);
    store.load();

    store.setAcceptingOrders(false);
    slowRefresh.next(OPEN);
    expect(store.status()).toEqual(PAUSED);
    expect(store.loading()).toBe(false);
  });

  it('forgets the status and ignores late responses after clear()', () => {
    const response = new Subject<RestaurantControlDto>();
    api.getRestaurantControlStatus.mockReturnValue(response);
    store.load();
    store.clear();
    response.next(OPEN);
    expect(store.status()).toBeNull();
    expect(store.loading()).toBe(false);
  });
});
