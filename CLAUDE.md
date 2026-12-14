# Hà Giang Booking: notes for coding agents

Read README.md, docs/architecture.md and docs/security.md first. Record big decisions in docs/decisions/. Owner writes in Vietnamese; UI copy is Vietnamese + English.

## Rules
- Schema changes only through migrations: edit `src/collections/*`, then `pnpm migrate:create <name>`, `pnpm migrate`, `pnpm generate:types`. Never enable DB push against a shared or production DB.
- Dates for stays and trips are `YYYY-MM-DD` strings in Vietnam time (`src/lib/days.ts`). Never use JS Date local getters for them.
- Inventory row = one sellable unit-day, keyed by `sku` + `day` (unique). The database is Cloudflare D1 (no interactive transactions): every `held`/`sold` change goes through `src/lib/holds.ts` as one atomic D1 batch with an `inventory_moves` ledger row; DB triggers enforce `held >= 0, sold >= 0, held + sold <= total` and no new holds on closed days.
- Public visitors never read `bookings`, `deposits`, `commission-statements`, provider `contact` or `commissionPercent`. Public booking creation goes through a custom route, not the REST collection endpoint.
- Deposits are paid straight to the partner (partner bank fields + VietQR). The platform does not hold money. Provider `bank` is staff-only; the booking route reveals it to the guest only after staff confirm.
- Public reads of room types / bus routes are limited to active products of active providers (`activeProductRead`).
- Inventory rows are created by RoomTypes/BusRoutes `afterChange` hooks (rolling 180 days, `src/lib/inventory.ts`). The hourly cron (Worker Cron Trigger → `custom-worker.ts` `scheduled()` → `/api/cron`, `src/lib/cron.ts`) adds missing days and releases orphan holds. A migration that rebuilds `inventory` must recreate its triggers (see `src/migrations/*_inventory_guards.ts`).
- Bus units: 1 inventory unit = 1 cabin; prices are per cabin (`personsPerCabin` says how many people fit). A round-trip line uses `fareType: round_trip`, `sku` = outbound sku, `startDay` = going date, `endDay` = return date; hold both directions.
- Booking lines snapshot `commissionPercent` at booking time; commission statements must use the snapshot.
- Hosting is Cloudflare only (decision 0006): Worker via OpenNext, D1, R2. Migrations run in the deploy workflow (`CLOUDFLARE_REMOTE=true pnpm migrate`), never at runtime. Staging has its own D1 and R2. Locally, wrangler simulates D1/R2 in `.wrangler/state`.
- D1 allows at most 100 bound variables per statement: chunk raw `IN (...)` lists, and do not bulk-delete large sets through Payload (use `deleteInventory` for inventory).
- Demo data: names start with `[Mẫu]`, `isDemo: true`.

## Workflow
- Never push to `main` (owner: enable branch protection on `main` with required check `check`). Work on a branch, open a PR using the template, wait for CI (`check`) to pass.
- Each PR gets an independent review by a separate agent that reads the diff without the author's conclusions. The owner merges.
- PRs that add a migration say so in the description and explain the rollback.
- PRs touching access control, public routes, auth, uploads or guest personal data get an extra security-focused review (see docs/security.md), and extend `tests/int/access.int.spec.ts` for any new sensitive data.

## Commands
`pnpm dev` · `pnpm build` · `pnpm test:int` · `pnpm seed` · `pnpm migrate` · `pnpm generate:types`

## MVP plan (week 1)
- [x] Day 1: Payload + Next.js + Postgres, full schema, initial migration, seed, R2 storage plugin
- [x] Day 2: homestay list + detail pages, per-day price calendar (weekday/weekend/holiday, inventory priceOverride), vi/en routes (`/` and `/en`)
- [x] Day 3: bus pages: operator comparison, pickup points, one-way/round trip, seats left per trip
- [x] Day 4: cart with multiple lines (several homestays along the loop + bus tickets), `POST /api/book` with transactional hold, booking code, lookup by code + phone, VietQR per partner
- [x] Day 5: staff workflow in admin (status changes, staff log), Telegram notification, confirmation email, cron to expire unpaid holds and release inventory and to extend the inventory window, monthly commission statements
- Booking status drives inventory through `bookings` hooks (`inventoryState`): never change `held`/`sold` elsewhere. Status changes follow `STATUS_FLOW` and are logged in `staffLog`; set `context.actor` for non-staff changes. The expiry cron only expires `requested`, `confirmed_by_staff`, `deposit_pending` (never `deposited`). Notifications never throw and Telegram carries no guest PII.
- [x] Day 6: guide/attraction pages from `posts`, SEO (metadata, sitemap, Open Graph)
- Guides `/cam-nang` (`/en/guides`), stops `/chang/<code>` (`/en/stops/<code>`). Site reads stay public-access. Set metadata with `src/site/meta.ts` helpers (Next replaces, not merges, `openGraph`); JSON-LD only through `JsonLd`. Previews are noindex.
- [ ] Day 7: mobile QA, full end-to-end combo booking (bus + 3 nights), launch on real domain
Cut order if late: commission statements, then guides, then multi-night multi-homestay carts.
