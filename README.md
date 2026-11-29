# Digimarket_PH

Online store for [Digimarket_PH](https://digimarketph.com) — a real Philippines-based small business reselling hand-tested vintage 2000s digicams and camcorders. It's the single place customers browse, buy, and arrange shipping, replacing a purely DM-based sales flow.

Instagram: [@digimarket_ph](https://instagram.com/digimarket_ph)

## Stack

- **Frontend** — Vite 7 + React 19 + TypeScript (strict) + Tailwind CSS 4 + Framer Motion, built as a single self-contained HTML file via `vite-plugin-singlefile`
- **Backend** — Vercel Serverless Functions (`/api`), Web-standard `Request`/`Response`
- **Database** — Supabase Postgres, service-role access only (RLS on, no policies), `pg_cron` for scheduled sweeps
- **Payments** — manual QR code + customer-uploaded proof of payment, owner verifies via a one-click email link (PayMongo code stays in the repo, dormant — moved off it to keep transaction volume from tripping a tax-reporting threshold)
- **Hosting** — Vercel, custom domain `digimarketph.com`

## Features

- Live catalog synced from Supabase — units are one-of-a-kind, kits allow quantity
- Courier-first checkout: LBC, Lalamove, DHL, GoGoXpress, Meet up, or Pick up, each with its own payment options
- Online payment is scan-a-QR-code + upload proof — no payment gateway. Every order is committed immediately (unit reserved, owner notified with a one-click "verify & mark paid" link); the owner checks the proof against their own GCash/Maya/bank app before it's really sold
- Full payment or Layaway (5% reservation fee added to the price, 30% of that new total due now, balance within 30 days, paid later via a real follow-up link — same QR + proof flow both times)
- Atomic inventory reservation so two customers can never buy the same one-of-a-kind unit
- Searchable PH address entry with province/city lookup and postal code auto-fill
- One email per order telling you exactly what still needs manual follow-up — courier booking, DHL/GoGoXpress rate quoting, layaway balance reminders
- Real collection-drop email list (subscribe/unsubscribe both self-serve) — no third-party mailing list service
- First-visit language prompt for international buyers — the answer rides along with their order so you know what language to reply in

## Project structure

```
api/                          Vercel serverless functions — at 12 of Vercel's Hobby-plan
                               12-per-deployment limit (no headroom left for new functions
                               without consolidating an existing one), so several double up
                               on responsibilities (query params / a body field pick the
                               branch) rather than each getting its own file
  checkout.ts                   Main checkout endpoint
  checkout/                     Sub-endpoints — Lalamove fee preview, upload proof of payment,
                                 submit a layaway balance payment, verify a payment/balance/
                                 cancel (?action=, ?balance=1 — see verify.ts)
  payment-qr.ts                 Lists whatever QR codes are mirrored in storage (unit-photos/payment-qr/)
  webhooks/paymongo.ts          PayMongo payment webhook — dormant, kept as a fallback
  cron/                         Scheduled jobs — layaway balance reminders
  order-status.ts               Order + layaway balance lookup (?view=balance) — unauthenticated,
                                 minimal data
  products.ts                   Catalog feed
  subscribe.ts                  Collection-drop email list — subscribe and unsubscribe
                                 (action: "unsubscribe" in the body)
  staff/chargers.ts              Private staff charger lookup tool — see "Staff charger lookup
                                 tool" below

server/                       Shared server-side logic imported by api/ functions
  db.ts, supabase.ts, paymentProofs.ts, paymongo.ts (dormant), lalamove.ts, notify.ts,
  rateLimit.ts, staffAuth.ts, chargerMatch.ts, types.ts

data/chargers.ts                Charger-compatibility data for the staff tool — not shipped to
                                the public site at all, only ever read server-side

src/                          React app
  components/, context/, hooks/, lib/

public/unit-photos/            Mirror of the Supabase Storage bucket of the same name — see
                                "Images" below. Committed to git and served directly by
                                Vercel, not fetched from Supabase at runtime

supabase/schema.sql            Full database schema — run once in the Supabase SQL Editor
scripts/                       One-off scripts (seeding, backups, image sync) — run locally with tsx
```

## Local development

```bash
npm install
cp .env.example .env.local   # fill in real values
npm run dev
```

`npm run dev` runs the Vite frontend only. To exercise `/api` routes locally, use `vercel dev` instead (needs the [Vercel CLI](https://vercel.com/docs/cli) and the project linked via `vercel link`).

### Environment variables

See `.env.example` for the full list. Everything is server-only except `VITE_FORMSPREE_ENDPOINT`, which gets baked into the client bundle at build time.

### Database

Run `supabase/schema.sql` once in the Supabase SQL Editor. It's safe to re-run — every statement is guarded with `IF NOT EXISTS`/`OR REPLACE`.

### Images

Unit photos, payment QR codes, and the testimonials/customer-tags marquee images are all served straight from this repo (`public/unit-photos/`), not fetched from Supabase at runtime — Supabase Storage hit its free-tier egress cap once already from exactly that traffic (Sep 2026), and Vercel's own 100GB/month allowance has way more headroom for it. (The testimonials/customer-tags images were a later find — `src/lib/data.ts` had them hardcoded straight to Supabase URLs, quietly bypassing this whole fix until caught.)

Supabase Storage (`unit-photos` bucket) stays the source of truth for units — the `units` table's `image_url`/`image_back_url`/`sample_photo_urls` columns still store the real Supabase Storage URL, same as before. `server/localImageUrl.ts` rewrites those to root-relative paths (`/unit-photos/...`) before they ever reach the client. The testimonials/customer-tags images have no DB row to drive them (they're plain hardcoded data in `src/lib/data.ts`), so those paths are just written as `/unit-photos/...` directly — `npm run sync-images` keeps both kinds, plus payment QR codes, in sync by listing the `customer-tags/`, `reviews/pfp/`, and `payment-qr/` folders directly. Either way, `public/unit-photos/` just needs to actually contain the file at that path.

So after uploading new/replaced photos to Supabase Storage (a new collection, a swapped photo, a new QR code, a new testimonial), run:

```bash
npm run sync-images
```

then commit whatever changed under `public/unit-photos/` and push — that commit-and-redeploy is the one extra step this costs over the old "upload to Supabase and it's instantly live" flow.

## Staff charger lookup tool

A private, staff-only tool at `/staff/chargers` — type a camera model, see which charger fits it. Never linked from the site (no nav/footer/sitemap entry), `noindex`ed, and gated server-side by a shared passcode before either the page or its data endpoint will respond — there's no client-side-only check to bypass.

**Setup (Vercel → Project → Settings → Environment Variables):**
- `STAFF_CHARGERS_PASSCODE` — the passcode staff type in to log in. Anything memorable; it's not tied to any account.
- `STAFF_SESSION_SECRET` — a long random string (e.g. `openssl rand -hex 32`) used only to sign the login session cookie. Rotating it logs everyone out instantly.

Also run the `staff_login_attempts` table migration in `supabase/schema.sql` (same file as always — safe to re-run).

**Adding a charger or camera model:** edit `data/chargers.ts` directly — no component code to touch. It's a plain array (not `.json`, specifically to sidestep any JSON-module-import ambiguity in Vercel's build — same data shape either way), one object per charger:

```ts
{
  id: "unique-slug",
  name: "Display name, e.g. Casio BC-31L",
  battery: "Battery code(s) this charger takes",
  models: ["Camera model strings it fits — brand prefix optional, see below"],
  note: "Optional — caveats, uncertainty, what it's NOT for",
  quantity_on_hand: 4,
}
```

`quantity_on_hand` is optional (only the AA charger currently has it — shows as "N on hand" on its card). Matching is case/dash/space-insensitive and ignores common brand/series words (Casio, Exilim, Sony, Alpha, Fujifilm, FinePix, Panasonic, Lumix, Sanyo, Xacti, Nikon, Coolpix — see `server/chargerMatch.ts`'s `BRAND_STOPWORDS` to extend this list), so model strings can include or omit the brand freely. Exact matches rank first, then prefix, then contains.

**Logging in as staff:** go to `digimarketph.com/staff/chargers`, enter the passcode. Session lasts 7 days; "Log out" clears it immediately. 5 wrong attempts per IP locks out further tries for 15 minutes.

**A real constraint worth knowing:** this tool took the 12th of Vercel Hobby's 12-serverless-function cap — there's no room left to add another `/api` endpoint without first consolidating two existing ones (same pattern used throughout `api/checkout/`, `api/order-status.ts`, etc.).

## Deployment

Pushing to `main` deploys automatically via Vercel. The layaway reminder cron (`api/cron/layaway-reminders.ts`) runs daily per `vercel.json` and requires `CRON_SECRET` to be set in Vercel's environment variables.