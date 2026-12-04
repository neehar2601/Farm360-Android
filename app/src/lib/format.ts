import { todayStr } from '@data';

export const inr = (n: number | null | undefined) => {
  const v = n ?? 0;
  const s = Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${v < 0 ? '-' : ''}₹${s}`;
};

export const qty = (n: number | null | undefined) =>
  (n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

/** Formats an internal ISO date (YYYY-MM-DD) for display as DD-MM-YYYY. */
export const fmtDate = (iso?: string | null) => {
  if (!iso) return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
};

/** Converts internal ISO (YYYY-MM-DD) to form input string DD-MM-YYYY. */
export const isoToDMY = (iso?: string | null) => {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
};

/** Today's date as DD-MM-YYYY for form defaults. */
export const todayDMY = () => isoToDMY(todayStr());

/** Validates DD-MM-YYYY and returns internal ISO YYYY-MM-DD. */
export function dmyToIso(input: string, label = 'Date'): string {
  const s = (input || '').trim();
  const m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
  if (!m) throw new Error(`${label} must be in DD-MM-YYYY format`);
  const day = Number(m[1]), month = Number(m[2]), year = Number(m[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    throw new Error(`${label} is not a valid calendar date`);
  }
  const p = (n: number) => String(n).padStart(2, '0');
  return `${year}-${p(month)}-${p(day)}`;
}

/** Optional DD-MM-YYYY -> YYYY-MM-DD or null when blank. */
export function optionalDmyToIso(input: string, label = 'Date'): string | null {
  const s = (input || '').trim();
  return s ? dmyToIso(s, label) : null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export type RangeKey = 'month' | '3m' | 'fy' | 'all';
export const RANGE_LABELS: Record<RangeKey, string> = { month: 'This month', '3m': '3 months', fy: 'This FY', all: 'All time' };

/** Date range presets. FY follows the Indian financial year (1 Apr – 31 Mar). */
export function rangeFor(key: RangeKey, now = new Date()): { from: string | null; to: string | null } {
  if (key === 'all') return { from: null, to: null };
  if (key === 'month') return { from: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), to: isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  if (key === '3m') return { from: isoDate(new Date(now.getFullYear(), now.getMonth() - 2, 1)), to: isoDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return { from: `${startYear}-04-01`, to: `${startYear + 1}-03-31` };
}

export const today = todayStr;

export const num = (s: string) => {
  const n = Number(String(s).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : NaN;
};
