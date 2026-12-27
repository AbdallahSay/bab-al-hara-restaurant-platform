import { DOCUMENT } from '@angular/common';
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
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { debounceTime, merge } from 'rxjs';

import { formatMoney } from '../../../core/i18n/formatters';
import { LanguageService } from '../../../core/i18n/language.service';
import { injectFocusRecovery, injectRetryFocus } from '../focus-recovery';
import { formatCount } from '../format-count';
import { ManagementApiService } from '../management-api.service';
import { ManagementIcon, ManagementIconName } from '../management-icon/management-icon';
import { OperationsActiveOrderDto, OperationsCommandCenterResponse } from '../management.models';
import {
  OperationsRealtimeService,
  OperationsRealtimeStatus,
} from '../operations-realtime.service';
import {
  fill,
  formatElapsed,
  formatExactTime,
  OrderStatus,
  OrderType,
  REPEAT_PRESS_MS,
  STATUS_ICONS,
  TYPE_ICONS,
  waitsForDriver,
} from './operations-order';
import { OrderDetailsDrawer } from './order-details-drawer/order-details-drawer';

export type StatusFilter = 'ALL' | Exclude<OrderStatus, 'Delivered'> | 'WAITING_DRIVER';
export type FulfillmentFilter = 'ALL' | OrderType;

interface StatusChoice {
  readonly value: StatusFilter;
  readonly icon: ManagementIconName;
  readonly label: string;
  readonly count: number;
}

const LIVE_ICONS: Record<OperationsRealtimeStatus, ManagementIconName> = {
  connected: 'accepting',
  connecting: 'clock',
  reconnecting: 'warning',
  disconnected: 'warning',
};

/** With more orders than this, the rest wait behind "Show all". */
const ATTENTION_PREVIEW = 4;

/** Up to this many new codes are read out; more than that only as a number. */
const ANNOUNCED_CODES = 3;

const TICK_MS = 60_000;
const REFRESH_DEBOUNCE_MS = 300;

/** Live, read-only view of the active orders for a Manager or Admin. */
@Component({
  selector: 'app-operations-command-center-page',
  imports: [ManagementIcon, OrderDetailsDrawer],
  templateUrl: './operations-command-center-page.html',
  styleUrl: './operations-command-center-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OperationsCommandCenterPage implements OnInit {
  private readonly api = inject(ManagementApiService);
  private readonly realtime = inject(OperationsRealtimeService);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly copy = this.language.copy;
  protected readonly realtimeStatus = this.realtime.status;
  protected readonly liveIcons = LIVE_ICONS;
  protected readonly statusIcons = STATUS_ICONS;
  protected readonly typeIcons = TYPE_ICONS;
  protected readonly waitsForDriver = waitsForDriver;
  protected readonly attentionPreview = ATTENTION_PREVIEW;

  private readonly snapshot = signal<OperationsCommandCenterResponse | null>(null);
  protected readonly lastUpdated = signal<Date | null>(null);
  protected readonly loadFailed = signal(false);
  /** A refresh that the person asked for; automatic ones stay silent. */
  protected readonly refreshing = signal(false);
  protected readonly now = signal(Date.now());

  protected readonly loading = computed(() => !this.snapshot() && !this.loadFailed());
  protected readonly activeOrders = computed(() => this.snapshot()?.activeOrders ?? []);
  protected readonly attentionItems = computed(() => this.snapshot()?.attentionItems ?? []);

  protected readonly showAllAttention = signal(false);
  protected readonly shownAttention = computed(() =>
    this.showAllAttention()
      ? this.attentionItems()
      : this.attentionItems().slice(0, ATTENTION_PREVIEW),
  );

  protected readonly statusFilter = signal<StatusFilter>('ALL');
  protected readonly fulfillmentFilter = signal<FulfillmentFilter>('ALL');
  protected readonly searchQuery = signal('');
  protected readonly filtered = computed(
    () =>
      this.statusFilter() !== 'ALL' ||
      this.fulfillmentFilter() !== 'ALL' ||
      this.searchQuery().trim() !== '',
  );

  protected readonly statusChoices = computed<readonly StatusChoice[]>(() => {
    const { statuses, orders } = this.copy().management.operations;
    const summary = this.snapshot()?.summary;
    const status = (value: Exclude<OrderStatus, 'Delivered'>, count = 0): StatusChoice => ({
      value,
      icon: STATUS_ICONS[value],
      label: statuses[value],
      count,
    });
    return [
      { value: 'ALL', icon: 'orders', label: orders.all, count: summary?.activeOrders ?? 0 },
      status('Pending', summary?.pending),
      status('Confirmed', summary?.confirmed),
      status('Preparing', summary?.preparing),
      status('Ready', summary?.ready),
      status('OnTheWay', summary?.onTheWay),
      {
        value: 'WAITING_DRIVER',
        icon: 'warning',
        label: orders.waitingDriver,
        count: summary?.deliveryWaitingForDriver ?? 0,
      },
    ];
  });

  protected readonly typeChoices = computed(() => {
    const { types, orders } = this.copy().management.operations;
    return [
      { value: 'ALL', icon: null, label: orders.allTypes },
      { value: 'Takeaway', icon: TYPE_ICONS.Takeaway, label: types.Takeaway },
      { value: 'Delivery', icon: TYPE_ICONS.Delivery, label: types.Delivery },
    ] as const;
  });

  protected readonly filteredOrders = computed(() => {
    const status = this.statusFilter();
    const type = this.fulfillmentFilter();
    const query = this.searchQuery().trim().toLowerCase();

    return this.activeOrders().filter(
      (order) =>
        (status === 'ALL' ||
          (status === 'WAITING_DRIVER' ? waitsForDriver(order) : order.status === status)) &&
        (type === 'ALL' || order.orderType === type) &&
        [order.publicCode, order.customerName, order.customerPhone].some((value) =>
          value.toLowerCase().includes(query),
        ),
    );
  });

  /** Read out when it changes: how many orders match, or that there are none. */
  protected readonly listState = computed(() => {
    const { orders } = this.copy().management.operations;
    const total = this.activeOrders().length;
    const shown = this.filteredOrders().length;
    if (!this.snapshot()) {
      return '';
    }
    if (total === 0) {
      return orders.empty;
    }
    if (shown === 0) {
      return orders.noResults;
    }
    return this.filtered()
      ? fill(orders.shown, { shown: this.count(shown), total: this.count(total) })
      : '';
  });

  /** The order in the details, with the time the server last listed it. */
  protected readonly selected = signal<{ order: OperationsActiveOrderDto; seenAt: Date } | null>(
    null,
  );
  protected readonly selectedGone = computed(() => {
    const id = this.selected()?.order.orderId;
    return !this.activeOrders().some((order) => order.orderId === id);
  });

  /** Read out politely; stays the same, and so silent, when nothing new came. */
  protected readonly announcement = signal('');

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');
  private readonly ordersTitle = viewChild<ElementRef<HTMLElement>>('ordersTitle');
  private readonly searchField = viewChild<ElementRef<HTMLElement>>('searchField');
  private readonly retryButton = viewChild<ElementRef<HTMLElement>>('retryButton');
  private readonly recoverFocus = injectFocusRecovery();
  private readonly followRetry = injectRetryFocus(
    this.refreshing,
    () => (this.retryButton() ?? this.title()).nativeElement,
  );

  private lastRequest = 0;
  private lastAnswered = 0;
  private lastFailed = 0;
  private refreshRequest = 0;
  private ignoreOpenUntil = 0;
  private ignoreClicksUntil = 0;

  /**
   * The second press of a double press on Close lands on what was behind it:
   * another order, or Pause orders in the frame.
   */
  private readonly ignoreRepeatedClick = (event: Event): void => {
    if (Date.now() < this.ignoreClicksUntil) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  ngOnInit(): void {
    this.loadOperations();

    void this.realtime.start();

    merge(
      this.realtime.operationsUpdated$,
      this.realtime.orderCreated$,
      this.realtime.orderStatusChanged$,
      this.realtime.driverAssigned$,
      this.realtime.reconnected$,
    )
      .pipe(debounceTime(REFRESH_DEBOUNCE_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.loadOperations());

    const ticker = setInterval(() => this.now.set(Date.now()), TICK_MS);

    this.document.addEventListener('click', this.ignoreRepeatedClick, { capture: true });

    this.destroyRef.onDestroy(() => {
      this.document.removeEventListener('click', this.ignoreRepeatedClick, { capture: true });
      clearInterval(ticker);
      void this.realtime.stop();
    });
  }

  protected refresh(): void {
    if (this.refreshing()) {
      return;
    }
    this.refreshing.set(true);
    this.announcement.set('');
    if (!this.snapshot()) {
      this.loadFailed.set(false);
    }
    this.loadOperations();
    this.refreshRequest = this.lastRequest;
  }

  protected retry(): void {
    this.followRetry();
    this.refresh();
  }

  loadOperations(): void {
    const request = ++this.lastRequest;
    const askedAt = new Date();

    this.api
      .getOperationsSnapshot()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          // Answers can arrive out of order; an older one must not win.
          if (request > this.lastAnswered) {
            this.lastAnswered = request;
            // After a newer refresh failed, this answer may already miss something.
            const outdated = request < this.lastFailed;
            this.show(response, outdated ? askedAt : new Date());
            this.loadFailed.set(outdated);
          }
          this.finishRefresh(request);
        },
        error: (error: HttpErrorResponse) => {
          if (error.status === 401 || error.status === 403) {
            void this.router.navigate(['/management/sign-in'], {
              queryParams: { returnUrl: this.router.url },
            });
            return;
          }
          if (request > this.lastAnswered) {
            this.lastFailed = Math.max(this.lastFailed, request);
            this.showFailure();
          }
          this.finishRefresh(request);
        },
      });
  }

  protected openOrder(orderId: string): void {
    const order = this.activeOrders().find((candidate) => candidate.orderId === orderId);
    const seenAt = this.lastUpdated();
    if (order && seenAt && Date.now() >= this.ignoreOpenUntil) {
      this.selected.set({ order, seenAt });
    }
  }

  protected closeOrder(): void {
    this.ignoreClicksUntil = Date.now() + REPEAT_PRESS_MS;
    const orderId = this.selected()?.order.orderId;
    this.selected.set(null);
    this.recoverFocus(
      () =>
        this.openButtons().find((button) => button.dataset['order'] === orderId) ??
        this.ordersTitle()?.nativeElement,
    );
  }

  protected clearSearch(): void {
    this.searchQuery.set('');
    this.searchField()?.nativeElement.focus();
  }

  protected clearFilters(): void {
    this.statusFilter.set('ALL');
    this.fulfillmentFilter.set('ALL');
    this.searchQuery.set('');
    this.recoverFocus(() => this.ordersTitle()?.nativeElement);
  }

  protected attentionReason(reasonCode: string): string {
    const { attention } = this.copy().management.operations;
    switch (reasonCode) {
      case 'unassigned_ready_delivery':
        return attention.unassignedDelivery;
      case 'unacknowledged_pending':
        return attention.unacknowledgedPending;
      default:
        return reasonCode;
    }
  }

  protected elapsed(iso: string): string {
    const time = this.copy().management.operations.time;
    return formatElapsed(iso, this.now(), this.language.current(), time);
  }

  protected exact(value: Date): string {
    return formatExactTime(value, this.now(), this.language.current());
  }

  protected money(value: number): string {
    return formatMoney(value, this.language.current());
  }

  protected count(value: number): string {
    return formatCount(value, this.language.current());
  }

  protected fill(text: string, values: Record<string, string>): string {
    return fill(text, values);
  }

  private show(response: OperationsCommandCenterResponse, asOf: Date): void {
    const previous = this.snapshot();
    this.keepFocusInList();

    this.snapshot.set(response);
    this.lastUpdated.set(asOf);
    this.now.set(Date.now());

    // Orders that just moved could put a different one under the finger.
    const shown = previous ? listedIds(previous) : [];
    const next = listedIds(response);
    if (shown.some((id, index) => id !== next[index])) {
      this.ignoreOpenUntil = Date.now() + REPEAT_PRESS_MS;
    }

    const openId = this.selected()?.order.orderId;
    const open = response.activeOrders.find((order) => order.orderId === openId);
    if (open) {
      this.selected.set({ order: open, seenAt: asOf });
    }

    this.announceNewAttention(previous, response);
  }

  private showFailure(): void {
    // A new error message is read out by itself; one already there is not.
    const lastUpdated = this.lastUpdated();
    if (this.loadFailed() && lastUpdated && this.refreshing()) {
      const { refreshFailed } = this.copy().management.operations.errors;
      this.announcement.set(fill(refreshFailed, { time: this.exact(lastUpdated) }));
    }
    this.loadFailed.set(true);
  }

  private finishRefresh(request: number): void {
    if (!this.refreshing() || request < this.refreshRequest) {
      return;
    }
    this.refreshing.set(false);
    if (!this.loadFailed()) {
      const { refreshed } = this.copy().management.operations;
      this.announcement.update((text) => `${refreshed} ${text}`.trim());
    }
  }

  private announceNewAttention(
    previous: OperationsCommandCenterResponse | null,
    { attentionItems }: OperationsCommandCenterResponse,
  ): void {
    const known = new Set(previous?.attentionItems.map((item) => item.orderId));
    const added = attentionItems.filter((item) => !known.has(item.orderId));
    if (added.length === 0) {
      return;
    }
    const names =
      previous && added.length <= ANNOUNCED_CODES
        ? added.map((item) => item.publicCode).join(', ')
        : this.count(attentionItems.length);
    this.announcement.set(`${this.copy().management.operations.attention.title}: ${names}`);
  }

  /** When the focused order leaves the list, focus moves to the one in its place. */
  private keepFocusInList(): void {
    const index = this.openButtons().findIndex((button) => button.matches(':focus'));
    if (index === -1) {
      return;
    }
    this.recoverFocus(() => {
      const buttons = this.openButtons();
      return buttons[Math.min(index, buttons.length - 1)] ?? this.ordersTitle()?.nativeElement;
    });
  }

  private openButtons(): HTMLElement[] {
    return Array.from(this.host.nativeElement.querySelectorAll<HTMLElement>('button[data-order]'));
  }
}

function listedIds(response: OperationsCommandCenterResponse): readonly string[] {
  return [...response.attentionItems, ...response.activeOrders].map((order) => order.orderId);
}
