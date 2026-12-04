import { todayStr } from '@data';

export const inr = (n: number | null | undefined) => {
  const v = n ?? 0;
  const s = Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${v < 0 ? '-' : ''}₹${s}`;
};

export const qty = (n: number | null | undefined) =>
  (n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 3 });

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const fmtDate = (iso?: string | null) => {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export type RangeKey = 'month' | '3m' | 'fy' | 'all';
export const RANGE_LABELS: Record<RangeKey, string> = { month: 'This month', '3m': '3 months', fy: 'This FY', all: 'All time' };

/** Date range presets. FY follows the Indian financial year (1 Apr – 31 Mar). */
export function rangeFor(key: RangeKey, now = new Date()): { from: string | null; to: string | null } {
  if (key === 'all') return { from: null, to: null };
  if (key === 'month') return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  if (key === '3m') return { from: iso(new Date(now.getFullYear(), now.getMonth() - 2, 1)), to: iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return { from: `${startYear}-04-01`, to: `${startYear + 1}-03-31` };
}

export const today = todayStr;

export const num = (s: string) => {
  const n = Number(String(s).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : NaN;
};
