import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LanguageService } from '../../../../core/i18n/language.service';
import { OperationsActiveOrderDto } from '../../management.models';
import { OrderDetailsDrawer } from './order-details-drawer';

const NOW = new Date(2026, 11, 27, 15, 0).getTime();
const at = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();

const ORDER: OperationsActiveOrderDto = {
  orderId: 'order-1',
  publicCode: 'BH-RDY-003',
  createdAtUtc: at(65),
  currentStatusSinceUtc: at(8),
  orderType: 'Delivery',
  status: 'Ready',
  customerName: 'Mona Hassan',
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
  driverId: 'driver-1',
  driverName: 'Karim',
  driverAssignedAtUtc: at(4),
  items: [{ productNameAr: 'فتة شاورما', productNameEn: 'Shawarma Fatta', quantity: 2 }],
  statusHistory: [
    {
      previousStatus: 'Preparing',
      newStatus: 'Ready',
      actorRole: 'Kitchen',
      changedAtUtc: at(8),
      notes: 'Packed twice',
    },
    {
      previousStatus: 'Ready',
      newStatus: 'Ready',
      actorRole: 'Cashier',
      changedAtUtc: at(4),
      notes: 'Assigned driver Karim (3fa85f64-5717-4562-b3fc-2c963f66afa6)',
    },
  ],
};

describe('OrderDetailsDrawer', () => {
  const dialogPrototype = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;
  const originalDialog = { showModal: dialogPrototype.showModal, close: dialogPrototype.close };
  const closed = vi.fn();
  let fixture: ComponentFixture<OrderDetailsDrawer>;

  const dialog = () => (fixture.nativeElement as HTMLElement).querySelector('dialog')!;
  const text = () => (dialog().textContent ?? '').replace(/\s+/g, ' ');

  function show(order: Partial<OperationsActiveOrderDto> = {}, language: 'ar' | 'en' = 'en'): void {
    TestBed.inject(LanguageService).setLanguage(language);
    fixture = TestBed.createComponent(OrderDetailsDrawer);
    fixture.componentRef.setInput('order', { ...ORDER, ...order });
    fixture.componentRef.setInput('now', NOW);
    fixture.componentRef.setInput('seenAt', new Date(NOW));
    fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    closed.mockClear();
    dialogPrototype.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    dialogPrototype.close = function (this: HTMLDialogElement) {
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  });

  afterEach(() => {
    vi.useRealTimers();
    dialogPrototype.showModal = originalDialog.showModal;
    dialogPrototype.close = originalDialog.close;
  });

  it('opens as a dialog named after the order', () => {
    show();
    expect(dialog().hasAttribute('open')).toBe(true);
    const title = dialog().querySelector(`#${dialog().getAttribute('aria-labelledby')}`);
    expect(title!.textContent).toContain('BH-RDY-003');
  });

  it('shows everything known about a delivery order', () => {
    show();
    for (const part of [
      'Ready',
      '8 min ago',
      '1 hr 5 min ago',
      'Delivery',
      'Mona Hassan',
      'Nasr City',
      '15 Street 9',
      'Ring the bell twice',
      '2 ×',
      'Shawarma Fatta',
      '275.00',
      '25.00',
      '300.00',
      'Cash',
      'Not paid yet',
      'Karim',
    ]) {
      expect(text()).toContain(part);
    }
    expect(text()).toMatch(/2:52\sPM/);
    expect(text()).toMatch(/1:55\sPM/);
    expect(dialog().querySelector('a')!.getAttribute('href')).toBe('tel:01033333333');
  });

  it('reads out a new status without breaking the list of facts', () => {
    show();
    expect(dialog().querySelector('dd[role], dt[role]')).toBeNull();
    const status = dialog().querySelector('dd [role="status"]')!;
    expect(status.textContent).toContain('Ready');
    fixture.componentRef.setInput('order', { ...ORDER, status: 'OnTheWay' });
    fixture.detectChanges();
    expect(dialog().querySelector('dd [role="status"]')).toBe(status);
    expect(status.textContent).toContain('On the way');
  });

  it('shows Arabic names, area, and digits in Arabic', () => {
    show({}, 'ar');
    expect(text()).toContain('فتة شاورما');
    expect(text()).toContain('مدينة نصر');
    expect(text()).toContain('منذ ٨ دقائق');
    expect(text()).toContain('01033333333');
  });

  it('leaves delivery details out of a pickup order', () => {
    show({ orderType: 'Takeaway', driverId: null, driverName: null, customerNote: null });
    expect(text()).toContain('Pickup');
    for (const part of ['Address', 'Area', 'Delivery fee', 'Driver', 'Customer note']) {
      const labels = [...dialog().querySelectorAll('dt, h3')].map((e) => e.textContent!.trim());
      expect(labels).not.toContain(part);
    }
  });

  it('marks a missing driver as a problem only once the order is ready', () => {
    const none = { driverId: null, driverName: null, driverAssignedAtUtc: null };
    show(none);
    expect(dialog().querySelector('.drawer__no-driver.is-problem')).not.toBeNull();
    show({ ...none, status: 'Preparing' });
    expect(dialog().querySelector('.drawer__no-driver')).not.toBeNull();
    expect(dialog().querySelector('.is-problem')).toBeNull();
  });

  it('shows a paid order as paid', () => {
    show({ paymentStatus: 'Paid' });
    expect(text()).toContain('Paid');
    expect(text()).not.toContain('Not paid yet');
  });

  it('lists the steps with who and when, and the driver without the internal id', () => {
    show();
    const steps = [...dialog().querySelectorAll('.history__step')].map((step) => step.textContent);
    expect(steps).toHaveLength(2);
    expect(steps[0]).toContain('Ready');
    expect(steps[0]).toContain('Kitchen');
    expect(steps[0]).toContain('Packed twice');
    expect(steps[1]).toContain('Driver assigned: Karim');
    expect(steps[1]).toContain('Cashier');
    expect(text()).not.toContain('3fa85f64');
    show({ statusHistory: [] });
    expect(text()).toContain('No steps yet.');
  });

  it('closes from the button, from outside, and with Escape, but not on a double press', () => {
    show();
    dialog().click();
    dialog().querySelector<HTMLButtonElement>('.drawer__close')!.click();
    expect(closed).not.toHaveBeenCalled();

    vi.setSystemTime(Date.now() + 1_000);
    dialog().querySelector<HTMLElement>('.drawer__title')!.click();
    expect(closed).not.toHaveBeenCalled();
    dialog().click();
    expect(closed).toHaveBeenCalledTimes(1);

    show();
    vi.setSystemTime(Date.now() + 1_000);
    dialog().querySelector<HTMLButtonElement>('.drawer__close')!.click();
    expect(closed).toHaveBeenCalledTimes(2);

    // The browser closes a modal dialog on Escape and reports it like this.
    show();
    dialog().dispatchEvent(new Event('close'));
    expect(closed).toHaveBeenCalledTimes(3);
  });
});
