import { Language } from '../../core/i18n/translations';

/** Writes a whole number with the digits that prices and dates use. */
export function formatCount(value: number, language: Language): string {
  return new Intl.NumberFormat(language === 'ar' ? 'ar-EG' : 'en-EG').format(value);
}
