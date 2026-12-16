import type { Language } from '../types/shop';

const AMHARIC_WEEKDAYS = ['እሁድ', 'ሰኞ', 'ማክሰ', 'ረቡዕ', 'ሐሙስ', 'ዓርብ', 'ቅዳሜ'];

const AMHARIC_MONTHS = [
  'ጃን',
  'ፌብ',
  'ማር',
  'ኤፕ',
  'ሜይ',
  'ጁን',
  'ጁላይ',
  'ኦገ',
  'ሴፕ',
  'ኦክ',
  'ኖቬ',
  'ዲሴ',
];

export function formatETB(amount: number, lang: Language = 'en'): string {
  const safeValue = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safeValue);
  return lang === 'am' ? `${formatted} ብር` : `ETB ${formatted}`;
}

export function formatCompactETB(amount: number, lang: Language = 'en'): string {
  const safeValue = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(safeValue);
  return lang === 'am' ? `${formatted} ብር` : `ETB ${formatted}`;
}

export function formatWeekdayShort(date: Date, lang: Language = 'en'): string {
  if (lang === 'am') {
    return AMHARIC_WEEKDAYS[date.getDay()] ?? '';
  }
  return new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(date);
}

export function formatDateShort(isoDate: string, lang: Language = 'en'): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  if (lang === 'am') {
    return `${AMHARIC_MONTHS[d.getMonth()] ?? ''} ${d.getDate()}, ${d.getFullYear()}`;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(d);
}

export function formatTimeShort(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function isSameDay(isoDate: string, referenceDate: Date = new Date()): boolean {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === referenceDate.getFullYear() &&
    d.getMonth() === referenceDate.getMonth() &&
    d.getDate() === referenceDate.getDate()
  );
}

export function isValidImei(value: string): boolean {
  return /^\d{15}$/.test(value.trim());
}

const WALK_IN_ALIASES = new Set([
  'walk-in customer',
  'walk in customer',
  'walk-in',
  'walk in',
  'customer walk-in',
  'customer walk in',
  'customer walk',
  'ቀጥታ ገዢ ደንበኛ',
  'ቀጥታ ገዢ',
]);

export function formatCustomerName(name: string, lang: Language = 'en'): string {
  const trimmed = (name ?? '').trim();
  if (!trimmed || WALK_IN_ALIASES.has(trimmed.toLowerCase())) {
    return lang === 'am' ? 'ቀጥታ ገዢ ደንበኛ' : 'Walk-in Customer';
  }
  return trimmed;
}
