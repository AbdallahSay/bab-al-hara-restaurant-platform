import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';

import { formatMoney, localizedText } from '../../../core/i18n/formatters';
import { LanguageService } from '../../../core/i18n/language.service';
import { RestaurantProfileService } from '../../../core/restaurant/restaurant-profile.service';
import { CashierOrderDto, CashierOrderItemDto } from '../cashier.models';

/**
 * Print-friendly order receipt. Rendered on screen as an overlay preview;
 * the browser print pipeline prints only this receipt (see the print rules
 * in the component stylesheet). Amounts are the order's own server-side
 * amounts; the profile's tax/service percents are disclosed as informational
 * lines only and never change the payable total.
 */
@Component({
  selector: 'app-order-receipt',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './order-receipt.component.html',
  styleUrl: './order-receipt.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderReceiptComponent {
  protected readonly language = inject(LanguageService);
  protected readonly copy = this.language.copy;
  protected readonly profile = inject(RestaurantProfileService);

  readonly order = input.required<CashierOrderDto>();
  readonly closed = output<void>();

  protected itemName(item: CashierOrderItemDto): string {
    return localizedText(this.language.current(), item.productNameAr, item.productNameEn);
  }

  protected money(value: number): string {
    return formatMoney(value, this.language.current());
  }

  protected print(): void {
    globalThis.print();
  }

  protected close(): void {
    this.closed.emit();
  }
}
