# Cloud sync roadmap (future scope)

The standalone schema is intentionally sync-friendly:

- IDs are client-generated UUIDs, so rows created offline never collide.
- Core tables carry `created_at` / `updated_at`; farms already use soft-archive.

## Planned steps

1. **Add change tracking.** A migration adds `updated_at` to the remaining tables, a `deleted_at` tombstone column for deletes, and a `sync_outbox(id, table, row_id, op, payload, created_at)` table written by the repositories.
2. **Add accounts.** Reuse the server `auth-service` (JWT). The local profile links to a remote user on first sign-in.
3. **Push/pull.** Flush the outbox to the existing REST API when `expo-network` reports connectivity, and pull rows changed since the last cursor. Conflict rule: last-writer-wins per row by `updated_at`; stock and balances are recomputed locally from transactions.
4. **Money and quantity mapping.** Convert paise ↔ rupees at the API boundary.
5. **Alternative:** adopt a sync engine (e.g. PowerSync) against the server's PostgreSQL schema instead of a custom outbox.

Everything in `data/` is behind the `Db` interface, so sync can be added as a layer inside the repositories without changing the screens.
