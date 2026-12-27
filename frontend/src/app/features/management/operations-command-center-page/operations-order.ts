import { Language } from '../../../core/i18n/translations';
import { ManagementIconName } from '../management-icon/management-icon';
import { OperationsActiveOrderDto } from '../management.models';

export type OrderStatus = OperationsActiveOrderDto['status'];
export type OrderType = OperationsActiveOrderDto['orderType'];

export const STATUS_ICONS: Record<OrderStatus, ManagementIconName> = {
  Pending: 'clock',
  Confirmed: 'check',
  Preparing: 'cooking',
  Ready: 'bell',
  OnTheWay: 'delivery',
  Delivered: 'accepting',
};

export const TYPE_ICONS: Record<OrderType, ManagementIconName> = {
  Takeaway: 'takeaway',
  Delivery: 'delivery',
};

/** A second press this soon after the first is a repeat, not a new choice. */
export const REPEAT_PRESS_MS = 400;

export function waitsForDriver(order: OperationsActiveOrderDto): boolean {
  return order.status === 'Ready' && order.orderType === 'Delivery' && !order.driverId;
}

/** Puts values in place of the {names} in a translated sentence. */
export function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (match, name: string) => values[name] ?? match);
}

interface ElapsedCopy {
  readonly now: string;
  readonly ago: string;
  readonly two: string;
}

/** "39 min ago" or "2 hr 5 min ago": the two largest units at most. */
export function formatElapsed(
  iso: string,
  now: number,
  language: Language,
  copy: ElapsedCopy,
): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (Number.isNaN(minutes)) {
    return '';
  }
  if (minutes < 1) {
    return copy.now;
  }

  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const [first, second] =
    days > 0
      ? [unit(days, 'day', language), unit(hours % 24, 'hour', language)]
      : [unit(hours, 'hour', language), unit(minutes % 60, 'minute', language)];
  const time = first && second ? fill(copy.two, { first, second }) : first || second;
  return fill(copy.ago, { time });
}

function unit(value: number, name: 'day' | 'hour' | 'minute', language: Language): string {
  if (value === 0) {
    return '';
  }
  const text = new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-EG', {
    style: 'unit',
    unit: name,
    unitDisplay: language === 'ar' ? 'long' : 'short',
  }).format(value);
  // After "منذ" the Arabic dual ends in ين: دقيقتين, not دقيقتان.
  return language === 'ar' && value === 2 ? text.replace(/ان$/, 'ين') : text;
}

/** The clock time, with the day in front when it is not today. */
export function formatExactTime(value: string | Date, now: number, language: Language): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const isToday = date.toDateString() === new Date(now).toDateString();
  return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-EG', {
    ...(isToday ? {} : { day: 'numeric', month: 'long' }),
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
