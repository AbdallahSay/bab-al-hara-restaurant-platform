import { describe, expect, it } from 'vitest';

import { UI_COPY } from '../../../core/i18n/translations';
import { formatElapsed, formatExactTime } from './operations-order';

const NOW = new Date(2026, 11, 27, 15, 0).getTime();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const elapsed = (minutes: number, language: 'ar' | 'en') =>
  formatElapsed(ago(minutes), NOW, language, UI_COPY[language].management.operations.time);

describe('order times', () => {
  it.each([
    [0, 'الآن', 'Just now'],
    [1, 'منذ دقيقة', '1 min ago'],
    [2, 'منذ دقيقتين', '2 min ago'],
    [3, 'منذ ٣ دقائق', '3 min ago'],
    [39, 'منذ ٣٩ دقيقة', '39 min ago'],
    [60, 'منذ ساعة', '1 hr ago'],
    [119, 'منذ ساعة و٥٩ دقيقة', '1 hr 59 min ago'],
    [122, 'منذ ساعتين ودقيقتين', '2 hr 2 min ago'],
    [2 * 1440 + 185, 'منذ يومين و٣ ساعات', '2 days 3 hr ago'],
  ])('writes %i minutes as everyday language', (minutes, arabic, english) => {
    expect(elapsed(minutes, 'ar')).toBe(arabic);
    expect(elapsed(minutes, 'en')).toBe(english);
  });

  it('treats a time slightly in the future as now and an unreadable one as nothing', () => {
    expect(elapsed(-3, 'en')).toBe('Just now');
    const { time } = UI_COPY.en.management.operations;
    expect(formatElapsed('', NOW, 'en', time)).toBe('');
    expect(formatExactTime('', NOW, 'en')).toBe('');
  });

  it('adds the day to an exact time only when it is not today', () => {
    expect(formatExactTime(ago(60), NOW, 'en')).toMatch(/^2:00\sPM$/);
    expect(formatExactTime(ago(60), NOW, 'ar')).toMatch(/^٢:٠٠\sم$/);
    expect(formatExactTime(ago(1440), NOW, 'en')).toContain('December 26');
    expect(formatExactTime(ago(1440), NOW, 'ar')).toContain('٢٦ ديسمبر');
  });
});
