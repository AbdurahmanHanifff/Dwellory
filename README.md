# Dwellory

Responsive property-management web app for independent landlords and property managers.

## Features
- Properties, tenants, leases, maintenance and expenses: add, edit, delete
- Move-out and tenant archival preserve lease/payment history and unpaid rent in both local and account modes; installable on a phone
- Rent by due day with arrears, part payments, printable receipts and payment-record corrections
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

## Android app
**[View Android build runs](https://github.com/AbdurahmanHanifff/Dwellory/actions/workflows/android-apk.yml)**. Open the latest successful `Build Android APK` run and download the `dwellory-apk` artifact. GitHub artifacts are temporary (30 days); these are test builds, not Play Store releases. Pushes to `development` that change the app build a new artifact. Password reset is done on the website.

## Backend
- Supabase/PostgreSQL migrations in `supabase/migrations`, with row-level security
- `tests/db/run.sh` applies migrations to PostgreSQL 16 test stand-ins and checks account, staff, storage and assistant-quota isolation; CI runs it
- Hosted Supabase setup, email delivery, file uploads and the paid AI co-pilot have not been verified against a live project

## Not included
Online rent collection, automatic email/SMS reminders, e-signatures and lease drafting need providers you choose and pay for. Do not store real tenant data until the hosted setup checks pass. Local demo records stay in this browser and are not encrypted; JSON exports are also unencrypted. Avoid shared devices for any real account.

## Development
Run `npm install`, `npm test`, `npm run dev`; build with `npm run build`. Work on `development`; keep `main` unchanged until owner approval. Production deployment, paid services, real payment integrations, and production data require explicit owner approval. See `docs/SECURE_BACKEND_SETUP.md` before attempting backend setup.
