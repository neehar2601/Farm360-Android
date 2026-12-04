# Design notes

## Data model (`db/migrations/`)

- **001 (`001_init.ts`):** `profile` (single row), `farms`, `crops`, `crop_harvests`, `crop_segregations`, `crop_sales`, `inventory_categories` (13 seeded defaults + custom per farm), `inventory_items`, `inventory_transactions`.
- **002 (`002_workers.ts`):** `workers` (per-farm ownership, matching server migration 009), `worker_wage_history`, `worker_attendance`, `worker_transactions`.

The schema version lives in `PRAGMA user_version`. To change the schema, **append** a new `migrations/00N_*.ts` file and register it in `db/index.ts`.

## Date format

All dates are entered and displayed as **`DD-MM-YYYY`** in the UI and converted to ISO-8601 (`YYYY-MM-DD`) in SQLite for reliable range filtering, sorting, and future cloud-sync compatibility.

## Business rules (in `data/`)

- **Crop stock per grade** = harvested + segregated-in − segregated-out − sold. Computed on read; sales and segregations reject insufficient stock.
- **Inventory:** `buy` adds stock and recomputes weighted-average cost; `sell` and `use` reject quantities above stock; `use` has no cash effect.
- **Workers & Payroll (exact replica of `worker-service`):**
  - Initial wage rate is seeded in `worker_wage_history` at `1970-01-01`. Rate changes insert a new effective-dated row and never re-price past settled days (`RATE_DATE_SETTLED`).
  - **Settle-and-Lock + Carry-Forward:** `processPayout` closes the cycle through `payment_date`, locks attendance `<= settled_through` (`PERIOD_SETTLED`), deducts loan up to `min(requested, loan_balance, total_owed)`, and saves unpaid remainder as `deposit_balance` (carry-in for next cycle).
  - Supports `ADVANCE`, `BONUS`, `ADJUSTMENT` (positive/negative next-cycle corrections), `LOAN_SETTLEMENT`, `SALARY_ACCRUAL`, and `PAYOUT` (with optional `extraAdvance`).

## Finance semantics (`data/finance.ts`)

| Filter | Income | Expense |
| --- | --- | --- |
| All crops | crop sales + inventory sales | inventory purchases + worker labor wages |
| Untagged | same (rows with no crop) | inventory purchases + worker labor wages (no crop) |
| One crop | crop sales + inventory sales tagged to it | inventory **used** on it (avg cost) + worker labor wages tagged to it |

Per-crop P&L (`cropSummary`) combines revenue, material usage cost, and labor wages. Service-provider payments are demo-only (future scope).
