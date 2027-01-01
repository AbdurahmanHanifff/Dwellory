# Dwellory

Responsive property-management web app for independent landlords and property managers.

## Features
- Properties, tenants, leases, maintenance and expenses: add, edit, delete
- Move-out that keeps the former tenant's history and unpaid rent; installable on a phone
- Rent by due day with arrears, part payments, printable receipts and reversals
- In-app reminders for overdue rent, ending leases and due maintenance; calendar (.ics) download
- Per-property rent, cost and net summary; JSON backup/export and CSV downloads
- Local demo mode (default), or accounts with Supabase configured

With accounts only:
- Sign-up, sign-in and password reset
- Lease and receipt files (PDF, JPEG, PNG up to 10 MB)
- Staff access as viewer or manager
- Optional AI co-pilot, off until you set it up (see `docs/SECURE_BACKEND_SETUP.md`)

## Property marketplace
Lot & Key, for buying and renting houses and land in Guyana, is served at `/market/`. It is a preview: listings are samples and anything posted stays in the visitor's browser.

## Backend
- Supabase/PostgreSQL migrations in `supabase/migrations`, with row-level security
- `tests/db/run.sh` applies them to an empty PostgreSQL database and checks account and staff isolation; CI runs it
- Migrations are applied to a hosted Supabase project; file upload and the co-pilot function are untested against the real services

## Not included
Online rent collection, automatic email/SMS reminders, e-signatures and lease drafting need providers you choose and pay for. Do not store real tenant data until the setup checks pass. JSON exports are unencrypted.

## Development
Run `npm install`, `npm test`, `npm run dev`; build with `npm run build`. Work on `development`; keep `main` unchanged until owner approval. Production deployment, paid services, real payment integrations, and production data require explicit owner approval. See `docs/SECURE_BACKEND_SETUP.md` before attempting backend setup.
