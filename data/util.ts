export class AppError extends Error {
  constructor(message: string, public code = 'BAD_REQUEST') {
    super(message);
    this.name = 'AppError';
  }
}

let idGen: () => string = () => {
  const c = (globalThis as any).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
};
/** Lets the app inject a stronger generator (e.g. expo-crypto randomUUID). */
export const setIdGenerator = (fn: () => string) => { idGen = fn; };
export const newId = () => idGen();

export const nowIso = () => new Date().toISOString();
export const todayStr = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** Rupees (number) -> integer paise. */
export const toPaise = (rupees: number) => Math.round(rupees * 100);
/** Integer paise -> rupees (number, 2dp). */
export const toRupees = (paise: number | null | undefined) => Math.round(paise ?? 0) / 100;

export const round4 = (n: number) => Math.round(n * 10000) / 10000;

export function requireText(v: unknown, label: string): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s) throw new AppError(`${label} is required`);
  return s;
}
export function requirePositive(v: unknown, label: string): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new AppError(`${label} must be greater than 0`);
  return n;
}
export function requireDate(v: unknown, label: string): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) {
    throw new AppError(`${label} must be a valid date (YYYY-MM-DD)`);
  }
  return s;
}
