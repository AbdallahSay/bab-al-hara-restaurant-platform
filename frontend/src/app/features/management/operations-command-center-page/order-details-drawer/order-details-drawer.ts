import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import { formatMoney } from '../../../../core/i18n/formatters';
import { LanguageService } from '../../../../core/i18n/language.service';
import { formatCount } from '../../format-count';
import { ManagementIcon } from '../../management-icon/management-icon';
import { OperationsActiveOrderDto, OperationsStatusHistoryDto } from '../../management.models';
import {
  fill,
  formatElapsed,
  formatExactTime,
  REPEAT_PRESS_MS,
  STATUS_ICONS,
  TYPE_ICONS,
} from '../operations-order';

/** The server writes this note in English, with an internal id after the name. */
const DRIVER_ASSIGNED_NOTE = /^Assigned driver (.+) \([0-9a-f-]{36}\)$/i;

/** Everything known about one order. Opens itself and lives until it is closed. */
@Component({
  selector: 'app-order-details-drawer',
  imports: [ManagementIcon],
  templateUrl: './order-details-drawer.html',
  styleUrl: './order-details-drawer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderDetailsDrawer {
  readonly order = input.required<OperationsActiveOrderDto>();
  readonly now = input.required<number>();
  /** When the server last listed this order. */
  readonly seenAt = input.required<Date>();
  /** The order has left the active orders, so nothing here is current. */
  readonly gone = input(false);
  readonly refreshFailed = input(false);
  readonly live = input(true);
  readonly closed = output();

  private readonly language = inject(LanguageService);
  protected readonly copy = this.language.copy;
  protected readonly statusIcons = STATUS_ICONS;
  protected readonly typeIcons = TYPE_ICONS;

  /** Why the information may be old; the strongest reason only. */
  protected readonly warning = computed(() => {
    const operations = this.copy().management.operations;
    const time = this.exact(this.seenAt());
    if (this.gone()) {
      return fill(operations.drawer.gone, { time });
    }
    if (this.refreshFailed()) {
      return fill(operations.errors.refreshFailed, { time });
    }
    return this.live() ? null : operations.drawer.notLive;
  });

  protected readonly areaName = computed(() => {
    const { deliveryAreaNameAr: ar, deliveryAreaNameEn: en } = this.order();
    return this.language.current() === 'ar' ? ar || en : en || ar;
  });

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private ignorePressesUntil = 0;
  private reported = false;

  constructor() {
    afterNextRender(() => {
      this.ignorePressesUntil = Date.now() + REPEAT_PRESS_MS;
      const dialog = this.dialog().nativeElement;
      dialog.addEventListener('click', (event) => this.onPress(event), { capture: true });
      dialog.showModal();
    });
  }

  protected close(): void {
    this.dialog().nativeElement.close();
    this.reportClosed();
  }

  /**
   * Escape is known only from the browser's own event. That event comes a moment
   * late, too late to catch a fast second press, so close() does not wait for it.
   */
  protected reportClosed(): void {
    if (!this.reported) {
      this.reported = true;
      this.closed.emit();
    }
  }

  /**
   * The second press of a double press lands on whatever has just opened: the
   * phone link, Close, or the dark area around the details.
   */
  private onPress(event: MouseEvent): void {
    if (Date.now() < this.ignorePressesUntil) {
      event.preventDefault();
      event.stopPropagation();
    } else if (event.target === this.dialog().nativeElement) {
      this.close();
    }
  }

  protected exact(value: string | Date): string {
    return formatExactTime(value, this.now(), this.language.current());
  }

  protected elapsed(iso: string): string {
    const language = this.language.current();
    return formatElapsed(iso, this.now(), language, this.copy().management.operations.time);
  }

  protected money(value: number): string {
    return formatMoney(value, this.language.current());
  }

  protected count(value: number): string {
    return formatCount(value, this.language.current());
  }

  protected itemName(item: OperationsActiveOrderDto['items'][number]): string {
    return this.language.current() === 'ar' ? item.productNameAr : item.productNameEn;
  }

  protected assignedDriver(entry: OperationsStatusHistoryDto): string | null {
    return DRIVER_ASSIGNED_NOTE.exec(entry.notes ?? '')?.[1] ?? null;
  }

  protected roleName(role: string): string {
    const roles: Record<string, string> = this.copy().management.operations.drawer.roles;
    return roles[role] ?? role;
  }
}
