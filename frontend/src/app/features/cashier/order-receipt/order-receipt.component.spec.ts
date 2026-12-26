import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  NEUTRAL_RESTAURANT_PROFILE,
  RestaurantProfileService,
} from '../../../core/restaurant/restaurant-profile.service';
import { CashierOrderDto } from '../cashier.models';
import { OrderReceiptComponent } from './order-receipt.component';

const ORDER: CashierOrderDto = {
  id: 'order-1',
  publicCode: 'ORD-260101-TEST1',
  createdAt: '2026-08-20T12:30:00Z',
  orderType: 'Delivery',
  status: 'Ready',
  customerName: 'اختبار',
  deliveryAreaNameAr: 'مدينة نصر',
  deliveryAreaNameEn: 'Nasr City',
  address: 'شارع ٩',
  customerNote: null,
  subtotal: 240,
  deliveryFee: 35,
  total: 275,
  paymentMethod: 'Cash',
  paymentStatus: 'Pending',
  rowVersion: 'v1',
  items: [
    {
      productNameAr: 'كباب',
      productNameEn: 'Kebab',
      quantity: 2,
      unitPrice: 120,
      lineTotal: 240,
    },
  ],
};

describe('OrderReceiptComponent', () => {
  let fixture: ComponentFixture<OrderReceiptComponent>;
  let profileService: RestaurantProfileService;

  // The assertions below are about the Arabic receipt. The language is read from
  // localStorage, which other specs in the same worker may have left on English.
  beforeEach(() => localStorage.setItem('bab-al-hara.language', 'ar'));
  afterEach(() => localStorage.removeItem('bab-al-hara.language'));

  async function setup(taxPercent: number): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [OrderReceiptComponent],
    }).compileComponents();

    profileService = TestBed.inject(RestaurantProfileService);
    profileService.applyProfile({
      ...NEUTRAL_RESTAURANT_PROFILE,
      nameAr: 'مطعم الشام',
      nameEn: 'Al Sham',
      phone: '01012345678',
      receiptFooterAr: 'شكراً لزيارتكم',
      taxPercent,
    });

    fixture = TestBed.createComponent(OrderReceiptComponent);
    fixture.componentRef.setInput('order', ORDER);
    fixture.detectChanges();
  }

  it('renders restaurant identity, priced items, and the payable total', async () => {
    await setup(0);
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.receipt__name')?.textContent).toContain('مطعم الشام');
    expect(compiled.textContent).toContain('كباب');
    expect(compiled.textContent).toContain('ORD-260101-TEST1');
    expect(compiled.textContent).toContain('شكراً لزيارتكم');
    // No tax line while the configured percent is zero.
    expect(compiled.textContent).not.toContain('ضريبة القيمة المضافة');
  });

  it('discloses the configured VAT percent as an informational line only', async () => {
    await setup(14);
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.textContent).toContain('ضريبة القيمة المضافة');
    expect(compiled.textContent).toContain('شاملة في الإجمالي');
  });
});
