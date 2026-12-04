# Design notes

## Data model (`db/migrations/001_init.ts`)

`profile` (single row) · `farms` · `crops` · `crop_harvests` · `crop_segregations` · `crop_sales` · `inventory_categories` (13 seeded defaults + custom per farm) · `inventory_items` · `inventory_transactions`.

The schema version lives in `PRAGMA user_version`. To change the schema, **append** a new `migrations/00N_*.ts` file and register it in `db/index.ts`. Never edit a released migration.

## Business rules (in `data/`)

- **Crop stock per grade** = harvested + segregated-in − segregated-out − sold. It is computed, never stored, so deleting a sale returns stock automatically. Sales and segregations are rejected if the grade lacks stock. A harvest cannot be deleted if that would leave a grade negative.
- **Inventory**: `buy` adds stock and recomputes the weighted-average cost; `sell` and `use` are rejected above the stock level; `use` has no cash effect. Items with transactions cannot be deleted.
- **Archived farms** cannot be edited and accept no new crops or items.

## Finance semantics (`data/finance.ts`)

| Filter | Income | Expense |
| --- | --- | --- |
| All crops | crop sales + inventory sales | inventory purchases |
| Untagged | same, only rows with no crop | same, only rows with no crop |
| One crop | crop sales and inventory sales tagged to it | inventory **used** on it, at average cost |

**Deliberate deviation from the server:** for a single crop, the server's `GET /farm/finance/summary` adds both tagged purchases and usage, so the same material can be counted twice. This version counts usage only. The crop profit and loss view also uses usage only, matching the server's `crop-summary`.

Not included (future scope): worker wages and service-provider payments.

## Demo modules

`app/src/lib/future.ts` holds static sample data for Workers, Service providers, Bills, Marketplace and Cloud sync. These screens never touch the database. Replace a demo by creating a real route and removing its entry from `FUTURE_MODULES`.
