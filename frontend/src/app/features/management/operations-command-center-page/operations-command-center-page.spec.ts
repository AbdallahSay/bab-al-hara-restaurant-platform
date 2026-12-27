import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LanguageService } from '../../../core/i18n/language.service';
import { ManagementApiService } from '../management-api.service';
import {
  OperationsActiveOrderDto,
  OperationsAttentionItemDto,
  OperationsCommandCenterResponse,
  OperationsSummaryDto,
} from '../management.models';
import {
  OperationsDriverAssignedEvent,
  OperationsOrderStatusChangedEvent,
  OperationsRealtimeService,
  OperationsRealtimeStatus,
} from '../operations-realtime.service';
import { OperationsCommandCenterPage } from './operations-command-center-page';

describe('OperationsCommandCenterPage', () => {
  let fixture: ComponentFixture<OperationsCommandCenterPage>;

  let apiMock: {
    getOperationsSnapshot: ReturnType<typeof vi.fn>;
  };
  let realtimeMock: {
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
    operationsUpdated$: Subject<void>;
    orderCreated$: Subject<string>;
    orderStatusChanged$: Subject<OperationsOrderStatusChangedEvent>;
    driverAssigned$: Subject<OperationsDriverAssignedEvent>;
    reconnected$: Subject<void>;
  };

  const MOCK_SUMMARY: OperationsSummaryDto = {
    activeOrders: 3,
    pending: 1,
    confirmed: 0,
    preparing: 1,
    ready: 1,
    onTheWay: 0,
    deliveryWaitingForDriver: 1,
  };

  const MOCK_ATTENTION: OperationsAttentionItemDto[] = [
    {
      orderId: 'order-1',
      publicCode: 'BH-PND-001',
      createdAtUtc: new Date(Date.now() - 10 * 60_000).toISOString(),
      currentStatusSinceUtc: new Date(Date.now() - 10 * 60_000).toISOString(),
      orderType: 'Takeaway',
      status: 'Pending',
      reasonCode: 'unacknowledged_pending',
      customerName: 'Customer Pending',
      total: 150,
    },
    {
      orderId: 'order-3',
      publicCode: 'BH-RDY-003',
      createdAtUtc: new Date(Date.now() - 25 * 60_000).toISOString(),
      currentStatusSinceUtc: new Date(Date.now() - 5 * 60_000).toISOString(),
      orderType: 'Delivery',
      status: 'Ready',
      reasonCode: 'unassigned_ready_delivery',
      customerName: 'Customer Ready Delivery',
      total: 300,
    },
  ];

  const MOCK_ACTIVE_ORDERS: OperationsActiveOrderDto[] = [
    {
      orderId: 'order-1',
      publicCode: 'BH-PND-001',
      createdAtUtc: new Date(Date.now() - 10 * 60_000).toISOString(),
      currentStatusSinceUtc: new Date(Date.now() - 10 * 60_000).toISOString(),
      orderType: 'Takeaway',
      status: 'Pending',
      customerName: 'Customer Pending',
      customerPhone: '01011111111',
      deliveryAreaNameAr: null,
      deliveryAreaNameEn: null,
      address: null,
      customerNote: 'Extra spicy',
      subtotal: 150,
      deliveryFee: 0,
      total: 150,
      paymentMethod: 'Cash',
      paymentStatus: 'Pending',
      driverId: null,
      driverName: null,
      driverAssignedAtUtc: null,
      items: [{ productNameAr: 'شاورما دجاج', productNameEn: 'Chicken Shawarma', quantity: 2 }],
      statusHistory: [
        {
          previousStatus: 'Pending',
          newStatus: 'Pending',
          actorRole: 'Customer',
          changedAtUtc: new Date(Date.now() - 10 * 60_000).toISOString(),
          notes: 'Order placed',
        },
      ],
    },
    {
      orderId: 'order-2',
      publicCode: 'BH-PRP-002',
      createdAtUtc: new Date(Date.now() - 18 * 60_000).toISOString(),
      currentStatusSinceUtc: new Date(Date.now() - 8 * 60_000).toISOString(),
      orderType: 'Takeaway',
      status: 'Preparing',
      customerName: 'Customer Preparing',
      customerPhone: '01022222222',
      deliveryAreaNameAr: null,
      deliveryAreaNameEn: null,
      address: null,
      customerNote: null,
      subtotal: 200,
      deliveryFee: 0,
      total: 200,
      paymentMethod: 'Cash',
      paymentStatus: 'Pending',
      driverId: null,
      driverName: null,
      driverAssignedAtUtc: null,
      items: [{ productNameAr: 'مشاوي مشكل', productNameEn: 'Mixed Grill', quantity: 1 }],
      statusHistory: [
        {
          previousStatus: 'Pending',
          newStatus: 'Confirmed',
          actorRole: 'Kitchen',
          changedAtUtc: new Date(Date.now() - 15 * 60_000).toISOString(),
          notes: null,
        },
        {
          previousStatus: 'Confirmed',
          newStatus: 'Preparing',
          actorRole: 'Kitchen',
          changedAtUtc: new Date(Date.now() - 8 * 60_000).toISOString(),
          notes: null,
        },
      ],
    },
    {
      orderId: 'order-3',
      publicCode: 'BH-RDY-003',
      createdAtUtc: new Date(Date.now() - 25 * 60_000).toISOString(),
      currentStatusSinceUtc: new Date(Date.now() - 5 * 60_000).toISOString(),
      orderType: 'Delivery',
      status: 'Ready',
      customerName: 'Customer Ready Delivery',
      customerPhone: '01033333333',
      deliveryAreaNameAr: 'مدينة نصر',
      deliveryAreaNameEn: 'Nasr City',
      address: '15 Street 9',
      customerNote: 'Ring the bell twice',
      subtotal: 275,
      deliveryFee: 25,
      total: 300,
      paymentMethod: 'Cash',
      paymentStatus: 'Pending',
      driverId: null,
      driverName: null,
      driverAssignedAtUtc: null,
      items: [{ productNameAr: 'فتة شاورما', productNameEn: 'Shawarma Fatta', quantity: 2 }],
      statusHistory: [
        {
          previousStatus: 'Pending',
          newStatus: 'Confirmed',
          actorRole: 'Kitchen',
          changedAtUtc: new Date(Date.now() - 20 * 60_000).toISOString(),
          notes: null,
        },
        {
          previousStatus: 'Confirmed',
          newStatus: 'Preparing',
          actorRole: 'Kitchen',
          changedAtUtc: new Date(Date.now() - 12 * 60_000).toISOString(),
          notes: null,
        },
        {
          previousStatus: 'Preparing',
          newStatus: 'Ready',
          actorRole: 'Kitchen',
          changedAtUtc: new Date(Date.now() - 5 * 60_000).toISOString(),
          notes: null,
        },
      ],
    },
  ];

  const MOCK_RESPONSE: OperationsCommandCenterResponse = {
    summary: MOCK_SUMMARY,
    attentionItems: MOCK_ATTENTION,
    activeOrders: MOCK_ACTIVE_ORDERS,
  };

  const dialogPrototype = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;
  const originalDialog = { showModal: dialogPrototype.showModal, close: dialogPrototype.close };
  const status = signal<OperationsRealtimeStatus>('connected');

  const root = () => fixture.nativeElement as HTMLElement;
  const find = <T extends HTMLElement>(selector: string) => root().querySelector<T>(selector);
  const texts = (selector: string) =>
    [...root().querySelectorAll(selector)].map((element) =>
      (element.textContent ?? '').replace(/\s+/g, ' ').trim(),
    );
  const press = (selector: string) => {
    find<HTMLButtonElement>(selector)!.click();
    fixture.detectChanges();
  };
  const copy = () => TestBed.inject(LanguageService).copy().management.operations;
  const drawer = () => find<HTMLDialogElement>('dialog[open]');
  const openButton = (id: string) => `.order button[data-order="${id}"]`;
  const statusButton = (label: string) =>
    [...root().querySelectorAll<HTMLButtonElement>('.statuses__choice')].find(
      (button) => button.querySelector('.statuses__label')!.textContent!.trim() === label,
    )!;
  const typeButton = (label: string) =>
    [...root().querySelectorAll<HTMLButtonElement>('.types__choice')].find((button) =>
      button.textContent!.includes(label),
    )!;
  const codes = () => texts('.order .code');
  const search = (value: string) => {
    const field = find<HTMLInputElement>('#operations-search')!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  const answer = (...orders: OperationsActiveOrderDto[]): OperationsCommandCenterResponse => ({
    summary: { ...MOCK_SUMMARY, activeOrders: orders.length },
    attentionItems: MOCK_ATTENTION.filter((item) =>
      orders.some((order) => order.orderId === item.orderId),
    ),
    activeOrders: orders,
  });
  const failure = (httpStatus: number) =>
    throwError(() => new HttpErrorResponse({ status: httpStatus }));
  /** What a realtime event leads to, without waiting for the debounce. */
  const refreshSilently = () => {
    fixture.componentInstance.loadOperations();
    fixture.detectChanges();
  };
  const create = () => {
    fixture = TestBed.createComponent(OperationsCommandCenterPage);
    document.body.append(root());
    fixture.detectChanges();
  };
  /** Moves past the time in which a second press counts as a repeat. */
  const waitForPresses = () => vi.setSystemTime(Date.now() + 1_000);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    dialogPrototype.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
      this.querySelector<HTMLElement>('[autofocus]')?.focus();
    };
    dialogPrototype.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };

    status.set('connected');
    apiMock = { getOperationsSnapshot: vi.fn().mockReturnValue(of(MOCK_RESPONSE)) };
    realtimeMock = {
      start: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn().mockResolvedValue(undefined),
      operationsUpdated$: new Subject<void>(),
      orderCreated$: new Subject<string>(),
      orderStatusChanged$: new Subject<OperationsOrderStatusChangedEvent>(),
      driverAssigned$: new Subject<OperationsDriverAssignedEvent>(),
      reconnected$: new Subject<void>(),
    };

    TestBed.configureTestingModule({
      imports: [OperationsCommandCenterPage],
      providers: [
        provideRouter([]),
        { provide: ManagementApiService, useValue: apiMock },
        { provide: OperationsRealtimeService, useValue: { ...realtimeMock, status } },
      ],
    });
    create();
  });

  afterEach(() => {
    vi.useRealTimers();
    dialogPrototype.showModal = originalDialog.showModal;
    dialogPrototype.close = originalDialog.close;
  });

  describe('overview', () => {
    it('loads the snapshot and shows the counts, the attention list, and the orders', () => {
      expect(apiMock.getOperationsSnapshot).toHaveBeenCalledTimes(1);
      expect(texts('.statuses__count')).toEqual(['٣', '١', '٠', '١', '١', '٠', '١']);
      expect(texts('.top__count')).toEqual([`${copy().orders.title}: ٣`]);
      expect(texts('.alert-card')).toHaveLength(2);
      expect(codes()).toEqual(['BH-PND-001', 'BH-PRP-002', 'BH-RDY-003']);
    });

    it('puts the attention list before the active orders and says why each order is there', () => {
      const sections = [...root().querySelectorAll('section')].map((section) => section.className);
      expect(sections).toEqual(['attention', 'orders']);
      expect(texts('.attention__title')).toEqual([`${copy().attention.title}: ٢`]);
      const [pending, ready] = texts('.alert-card');
      expect(pending).toContain(copy().attention.unacknowledgedPending);
      expect(pending).toContain('BH-PND-001');
      expect(pending).toContain('Customer Pending');
      expect(pending).toContain('منذ ١٠ دقائق');
      expect(pending).toContain('١٥٠');
      expect(ready).toContain(copy().attention.unassignedDelivery);
    });

    it('shows each order with status word, type, driver, note, one elapsed time, and total', () => {
      const [pending, , ready] = texts('.order');
      expect(pending).toContain(copy().statuses.Pending);
      expect(pending).toContain(copy().types.Takeaway);
      expect(pending).toContain(copy().orders.hasNote);
      expect(pending).not.toContain(copy().orders.noDriver);
      expect(ready).toContain(copy().types.Delivery);
      expect(ready).toContain(copy().orders.noDriver);
      expect(ready!.match(/منذ/g)).toHaveLength(1);
      expect(ready).toContain('٣٠٠');
      expect(root().querySelectorAll('.order__status app-management-icon')).toHaveLength(3);
    });

    it('shows a few attention orders first and the rest on request', () => {
      const many = Array.from({ length: 6 }, (_, index) => ({
        ...MOCK_ATTENTION[0]!,
        orderId: `many-${index}`,
      }));
      apiMock.getOperationsSnapshot.mockReturnValue(of({ ...MOCK_RESPONSE, attentionItems: many }));
      refreshSilently();
      expect(texts('.alert-card')).toHaveLength(4);
      expect(texts('.attention__more')).toEqual([`${copy().attention.showAll} (٦)`]);

      press('.attention__more');
      expect(texts('.alert-card')).toHaveLength(6);
      expect(find('.attention__more')!.getAttribute('aria-expanded')).toBe('true');
    });

    it('says when nothing needs attention and when there are no active orders', () => {
      apiMock.getOperationsSnapshot.mockReturnValue(of(answer()));
      refreshSilently();
      expect(root().textContent).toContain(copy().attention.noAttention);
      expect(texts('.orders__empty')[0]).toContain(copy().orders.empty);
      expect(find('.clear-filters')).toBeNull();
    });

    it('has no control inside another control', () => {
      expect(find('[role="button"], button button, [tabindex="0"] button')).toBeNull();
    });
  });

  describe('live connection and refresh', () => {
    it('keeps the live-connection indicator and the refresh button at the top', () => {
      const top = find('.top')!;
      expect(top.querySelector('.live')?.textContent).toContain(copy().live.connected);

      apiMock.getOperationsSnapshot.mockClear();
      top.querySelector<HTMLButtonElement>('.top__refresh')!.click();
      expect(apiMock.getOperationsSnapshot).toHaveBeenCalledTimes(1);
    });

    it.each(['connecting', 'reconnecting', 'disconnected'] as const)(
      'explains the %s state in words',
      (state) => {
        status.set(state);
        fixture.detectChanges();
        expect(texts('.live')).toEqual([copy().live[state]]);
        expect(find('.live--problem')).not.toBeNull();
      },
    );

    it('starts one request for a double press on Refresh', () => {
      apiMock.getOperationsSnapshot.mockClear().mockReturnValue(new Subject());
      press('.top__refresh');
      press('.top__refresh');
      expect(apiMock.getOperationsSnapshot).toHaveBeenCalledTimes(1);
      expect(find('.top__refresh')!.getAttribute('aria-disabled')).toBe('true');
    });

    it('triggers one debounced refresh for several realtime events', () => {
      vi.useRealTimers();
      vi.useFakeTimers();
      apiMock.getOperationsSnapshot.mockClear();
      realtimeMock.orderCreated$.next('BH-NEW-999');
      realtimeMock.orderStatusChanged$.next({
        publicCode: 'BH-PND-001',
        previousStatus: 'Pending',
        newStatus: 'Confirmed',
        changedAtUtc: new Date().toISOString(),
      });
      vi.advanceTimersByTime(350);
      expect(apiMock.getOperationsSnapshot).toHaveBeenCalledTimes(1);
    });

    it.each(['operationsUpdated$', 'driverAssigned$', 'reconnected$'] as const)(
      'refreshes after %s',
      (event) => {
        vi.useRealTimers();
        vi.useFakeTimers();
        apiMock.getOperationsSnapshot.mockClear();
        (realtimeMock[event] as Subject<unknown>).next(undefined);
        vi.advanceTimersByTime(350);
        expect(apiMock.getOperationsSnapshot).toHaveBeenCalledTimes(1);
      },
    );

    it('stops the live connection when the page is left', () => {
      fixture.destroy();
      expect(realtimeMock.stop).toHaveBeenCalledTimes(1);
    });

    it('ignores an older answer that arrives after a newer one', () => {
      const older = new Subject<OperationsCommandCenterResponse>();
      const newer = new Subject<OperationsCommandCenterResponse>();
      apiMock.getOperationsSnapshot.mockReturnValueOnce(older).mockReturnValueOnce(newer);
      refreshSilently();
      refreshSilently();
      newer.next(answer(MOCK_ACTIVE_ORDERS[1]!));
      older.next(MOCK_RESPONSE);
      fixture.detectChanges();
      expect(codes()).toEqual(['BH-PRP-002']);
    });

    it('keeps the newer answer when an older request fails late', () => {
      const older = new Subject<OperationsCommandCenterResponse>();
      apiMock.getOperationsSnapshot.mockReturnValueOnce(older);
      refreshSilently();
      refreshSilently();
      older.error(new HttpErrorResponse({ status: 500 }));
      fixture.detectChanges();
      expect(find('[role="alert"]')).toBeNull();
      expect(codes()).toHaveLength(3);
    });

    it('stops the minute clock when the page is left', () => {
      vi.useRealTimers();
      vi.useFakeTimers();
      const before = vi.getTimerCount();
      create();
      expect(vi.getTimerCount()).toBeGreaterThan(before);
      fixture.destroy();
      expect(vi.getTimerCount()).toBe(before);
    });

    it('reads out only orders that newly need attention', () => {
      const announced = () => texts('.announcement')[0];
      expect(announced()).toBe(`${copy().attention.title}: ٢`);

      apiMock.getOperationsSnapshot.mockReturnValue(of(answer(MOCK_ACTIVE_ORDERS[1]!)));
      refreshSilently();
      expect(announced()).toBe(`${copy().attention.title}: ٢`);

      apiMock.getOperationsSnapshot.mockReturnValue(of(MOCK_RESPONSE));
      refreshSilently();
      expect(announced()).toBe(`${copy().attention.title}: BH-PND-001, BH-RDY-003`);

      press('.top__refresh');
      expect(announced()).toBe(copy().refreshed);
    });
  });

  describe('errors', () => {
    it('does not claim that nothing needs attention when the first load fails', () => {
      apiMock.getOperationsSnapshot.mockReturnValue(failure(500));
      create();
      expect(find('[role="alert"]')!.textContent).toContain(copy().errors.loadFailed);
      expect(root().textContent).not.toContain(copy().attention.noAttention);
      expect(find('.orders')).toBeNull();

      apiMock.getOperationsSnapshot.mockReturnValue(of(MOCK_RESPONSE));
      press('.problem button');
      expect(find('[role="alert"]')).toBeNull();
      expect(codes()).toHaveLength(3);
    });

    it('says that the orders are old when a refresh fails', () => {
      apiMock.getOperationsSnapshot.mockReturnValue(failure(500));
      refreshSilently();
      expect(find('[role="alert"]')!.textContent).toContain('قديمة');
      expect(codes()).toHaveLength(3);
    });

    it('keeps the error when an older answer arrives after a newer refresh failed', () => {
      const older = new Subject<OperationsCommandCenterResponse>();
      const askedAt = Date.now() + 60 * 60_000;
      vi.setSystemTime(askedAt);
      apiMock.getOperationsSnapshot.mockReturnValueOnce(older).mockReturnValueOnce(failure(500));
      refreshSilently();
      vi.setSystemTime(askedAt + 5 * 60_000);
      refreshSilently();
      expect(find('[role="alert"]')).not.toBeNull();

      older.next(answer(MOCK_ACTIVE_ORDERS[1]!));
      fixture.detectChanges();
      expect(codes()).toEqual(['BH-PRP-002']);
      expect(find('[role="alert"]')!.textContent).toContain('قديمة');
      // The orders are as old as the request that brought them.
      expect(find('.top__updated time')!.getAttribute('datetime')).toBe(
        new Date(askedAt).toISOString(),
      );

      refreshSilently();
      expect(find('[role="alert"]')).toBeNull();
    });

    it('keeps the orders on screen while Retry is running', () => {
      apiMock.getOperationsSnapshot.mockReturnValue(failure(0));
      refreshSilently();
      apiMock.getOperationsSnapshot.mockReturnValue(new Subject());
      press('.problem button');
      expect(codes()).toHaveLength(3);
      expect(find('.problem button')!.getAttribute('aria-disabled')).toBe('true');
    });

    it('moves focus from Retry to the page title when the message disappears', async () => {
      apiMock.getOperationsSnapshot.mockReturnValue(failure(500));
      refreshSilently();
      const running = new Subject<OperationsCommandCenterResponse>();
      apiMock.getOperationsSnapshot.mockReturnValue(running);
      find('.problem button')!.focus();
      press('.problem button');
      running.next(MOCK_RESPONSE);
      await fixture.whenStable();
      expect(document.activeElement).toBe(find('h1'));
    });

    it.each([401, 403])('returns to sign-in when the server answers %i', (httpStatus) => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      apiMock.getOperationsSnapshot.mockReturnValue(failure(httpStatus));
      refreshSilently();
      expect(String(navigate.mock.calls[0]?.[0])).toContain('/management/sign-in?returnUrl=');
      expect(find('[role="alert"]')).toBeNull();
    });
  });

  describe('search and filters', () => {
    it('filters by status with the same buttons that show the counts', () => {
      const choose = (label: string) => {
        statusButton(label).click();
        fixture.detectChanges();
        return codes();
      };
      expect(choose(copy().statuses.Pending)).toEqual(['BH-PND-001']);
      expect(statusButton(copy().statuses.Pending).getAttribute('aria-pressed')).toBe('true');
      expect(choose(copy().statuses.Preparing)).toEqual(['BH-PRP-002']);
      expect(choose(copy().statuses.Ready)).toEqual(['BH-RDY-003']);
      expect(choose(copy().orders.waitingDriver)).toEqual(['BH-RDY-003']);
      expect(choose(copy().statuses.Confirmed)).toEqual([]);
      expect(choose(copy().statuses.OnTheWay)).toEqual([]);
      expect(choose(copy().orders.all)).toHaveLength(3);
      expect(root().querySelectorAll('.statuses [aria-pressed="true"]')).toHaveLength(1);
    });

    it('leaves a ready pickup order out of Ready, no driver', () => {
      const pickup = { ...MOCK_ACTIVE_ORDERS[1]!, status: 'Ready' as const };
      apiMock.getOperationsSnapshot.mockReturnValue(of(answer(pickup, MOCK_ACTIVE_ORDERS[2]!)));
      refreshSilently();
      statusButton(copy().statuses.Ready).click();
      fixture.detectChanges();
      expect(codes()).toEqual(['BH-PRP-002', 'BH-RDY-003']);
      statusButton(copy().orders.waitingDriver).click();
      fixture.detectChanges();
      expect(codes()).toEqual(['BH-RDY-003']);
    });

    it('reads out an empty list once, and not again on every refresh', async () => {
      const region = find('.list-state')!;
      expect(region.getAttribute('role')).toBe('status');
      expect(region.textContent).toBe('');
      const changes: string[] = [];
      const observer = new MutationObserver(() => changes.push(region.textContent ?? ''));
      observer.observe(region, { childList: true, characterData: true, subtree: true });

      search('nonexistent');
      await Promise.resolve();
      expect(changes).toEqual([copy().orders.noResults]);
      refreshSilently();
      refreshSilently();
      await Promise.resolve();
      expect(changes).toHaveLength(1);

      apiMock.getOperationsSnapshot.mockReturnValue(of(answer()));
      refreshSilently();
      refreshSilently();
      await Promise.resolve();
      expect(changes).toEqual([copy().orders.noResults, copy().orders.empty]);
      observer.disconnect();
    });

    it('filters by pickup or delivery and says how many orders are shown', () => {
      typeButton(copy().types.Delivery).click();
      fixture.detectChanges();
      expect(codes()).toEqual(['BH-RDY-003']);
      expect(texts('.orders__shown p')).toEqual(['المعروض ١ من ٣']);

      typeButton(copy().types.Takeaway).click();
      fixture.detectChanges();
      expect(codes()).toHaveLength(2);

      typeButton(copy().orders.allTypes).click();
      fixture.detectChanges();
      expect(codes()).toHaveLength(3);
      expect(find('.orders__shown')).toBeNull();
    });

    it('searches by order code, customer name, or phone', () => {
      search(' pnd ');
      expect(codes()).toEqual(['BH-PND-001']);
      search('Customer Ready');
      expect(codes()).toEqual(['BH-RDY-003']);
      search('0102222');
      expect(codes()).toEqual(['BH-PRP-002']);

      press('.search__clear');
      expect(codes()).toHaveLength(3);
      expect(document.activeElement).toBe(find('#operations-search'));
    });

    it('offers one way back to all orders when nothing matches', async () => {
      statusButton(copy().statuses.Pending).click();
      search('nonexistent');
      expect(texts('.orders__empty')[0]).toContain(copy().orders.noResults);

      find('.clear-filters')!.focus();
      press('.clear-filters');
      await fixture.whenStable();
      expect(codes()).toHaveLength(3);
      expect(find<HTMLInputElement>('#operations-search')!.value).toBe('');
      expect(document.activeElement).toBe(find('#orders-title'));
    });

    it('labels its groups in the current language', () => {
      TestBed.inject(LanguageService).setLanguage('en');
      fixture.detectChanges();
      expect(find('.statuses')!.getAttribute('aria-label')).toBe('Order status');
      expect(find('.types')!.getAttribute('aria-label')).toBe('Order type');
      expect(find('h1')!.textContent).toBe('Operations');
    });
  });

  describe('order details', () => {
    it('opens from the attention list and from the active orders, and closes', () => {
      press(openButton('order-1'));
      expect(drawer()!.textContent).toContain('BH-PND-001');
      waitForPresses();
      press('.drawer__close');
      expect(drawer()).toBeNull();

      waitForPresses();
      press('.alert-card button[data-order="order-3"]');
      expect(drawer()!.textContent).toContain('BH-RDY-003');
    });

    it('returns focus to the order that was opened', async () => {
      find(openButton('order-1'))!.focus();
      press(openButton('order-1'));
      expect(drawer()!.contains(document.activeElement)).toBe(true);
      waitForPresses();
      press('.drawer__close');
      await fixture.whenStable();
      expect((document.activeElement as HTMLElement).dataset['order']).toBe('order-1');
    });

    it('shows the new state when the open order changes', () => {
      press(openButton('order-1'));
      const confirmed = { ...MOCK_ACTIVE_ORDERS[0]!, status: 'Confirmed' as const };
      apiMock.getOperationsSnapshot.mockReturnValue(of(answer(confirmed)));
      refreshSilently();
      expect(drawer()!.querySelector('.facts__status')!.textContent).toContain(
        copy().statuses.Confirmed,
      );
      expect(find('.drawer__warning')).toBeNull();
    });

    it('says so when the open order is no longer among the active orders', async () => {
      press(openButton('order-1'));
      apiMock.getOperationsSnapshot.mockReturnValue(of(answer(MOCK_ACTIVE_ORDERS[1]!)));
      refreshSilently();
      expect(find('.drawer__warning')!.textContent).toContain('لم يعد');
      expect(drawer()!.textContent).toContain(copy().drawer.lastStatus);
      expect(drawer()!.textContent).not.toContain('منذ');

      waitForPresses();
      press('.drawer__close');
      await fixture.whenStable();
      expect(document.activeElement).toBe(find('#orders-title'));
    });

    it('warns in the details when they may be old', () => {
      press(openButton('order-1'));
      expect(find('.drawer__warning')).toBeNull();
      status.set('reconnecting');
      fixture.detectChanges();
      expect(find('.drawer__warning')!.textContent).toContain(copy().drawer.notLive);

      apiMock.getOperationsSnapshot.mockReturnValue(failure(500));
      refreshSilently();
      expect(find('.drawer__warning')!.textContent).toContain('تعذر التحديث');
    });

    it('ignores the second press of a double press on Close, wherever it lands', () => {
      vi.useRealTimers();
      vi.useFakeTimers();
      // In the real page, Pause orders in the frame lies right under Close.
      const pauseOrders = document.createElement('button');
      const paused = vi.fn();
      pauseOrders.addEventListener('click', paused);
      document.body.append(pauseOrders);

      press(openButton('order-1'));
      vi.advanceTimersByTime(1_000);
      press('.drawer__close');
      pauseOrders.click();
      press(openButton('order-2'));
      expect(paused).not.toHaveBeenCalled();
      expect(drawer()).toBeNull();

      vi.advanceTimersByTime(1_000);
      pauseOrders.click();
      press(openButton('order-2'));
      expect(paused).toHaveBeenCalledTimes(1);
      expect(drawer()).not.toBeNull();
      pauseOrders.remove();
    });

    it('ignores a press at the moment the orders move', () => {
      apiMock.getOperationsSnapshot.mockReturnValue(of(answer(...MOCK_ACTIVE_ORDERS.slice(1))));
      refreshSilently();
      press(openButton('order-2'));
      expect(drawer()).toBeNull();
      waitForPresses();
      press(openButton('order-2'));
      expect(drawer()).not.toBeNull();
    });

    it('keeps focus in the list when the focused order leaves it', async () => {
      find(openButton('order-2'))!.focus();
      apiMock.getOperationsSnapshot.mockReturnValue(
        of(answer(MOCK_ACTIVE_ORDERS[0]!, MOCK_ACTIVE_ORDERS[2]!)),
      );
      refreshSilently();
      await fixture.whenStable();
      expect((document.activeElement as HTMLElement).dataset['order']).toBe('order-3');
    });

    it('never takes focus on a refresh when no order was focused', async () => {
      (document.activeElement as HTMLElement | null)?.blur();
      apiMock.getOperationsSnapshot.mockReturnValue(of(answer(MOCK_ACTIVE_ORDERS[1]!)));
      refreshSilently();
      await fixture.whenStable();
      expect(document.activeElement).toBe(document.body);
    });
  });
});
