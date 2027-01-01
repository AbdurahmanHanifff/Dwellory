# Dwellory

**The global marketplace for houses and land.** Dwellory's long-term goal is to become the Amazon of real estate: one place to discover, compare, buy and rent homes, apartments, land and commercial property across countries. Search, listing quality, trust, seller tools and local-market support are the product's centre of gravity.

Dwellory also includes a property-management workspace for landlords and property professionals. That workspace is a supply-side companion—not a substitute for the global marketplace. Public listings and private management records must remain separate.

## Current status
The global marketplace is being built into the Dwellory workspace. It now has a country/currency-aware listing model, seller-owned listings, media metadata, favourites, saved searches, enquiries, reports, organization membership and server-enforced moderation in migration 0013. The new Marketplace workspace page reads published inventory and lets signed-in sellers submit listings for review.

**It is not yet a live worldwide marketplace.** It requires a configured Supabase project with migrations 0001–0013 applied, the marketplace-moderate Edge Function deployed, and trusted administrator metadata configured. Until a real backend is configured, the Marketplace page explains that no live inventory is connected. The separate /market/ route remains a Guyana-focused Lot & Key preview with sample listings; do not treat its demo inventory as real listings. The property-management workspace remains a separate supporting product.

## Global marketplace experience
- Public browsing: `/marketplace/` (no account required to view published inventory).
- Buyers can filter by country code, region, sale/rent purpose, property type and seller currency; save favourites/searches and contact sellers after signing in.
- Sellers can submit country-aware listings and upload up to eight image/video files; submissions remain private until separately moderated.
- Administrators with server-controlled `app_metadata.role=admin` can review listings and media after the `marketplace-moderate` Edge Function is deployed.
- Public search uses a safe database view that omits seller IDs and all exact address/coordinate fields; public discovery currently exposes only locality and region-level location. Listing prices remain in the original currency; price sorting is only enabled after a currency filter is selected.
- The global marketplace is not production-live until the Supabase project, migration 0013, auth, storage and moderation function are configured and tested. There is no seeded live inventory.

## Product direction
The delivery strategy is documented in docs/GLOBAL_MARKETPLACE_ROADMAP.md:
1. Build a secure, country-aware listing and media foundation.
2. Deliver global search, filters, map discovery, listing details, favourites and saved searches.
3. Add seller/agent onboarding, verification, lead management and analytics.
4. Scale trust, moderation, multilingual support, SEO/AEO and performance.
5. Add transaction services only after country-specific legal and provider reviews.

Global support means country-aware addresses, currencies, locales, property types and local workflows—not simply showing one currency worldwide. Paid promotion must be clearly labelled and separate from organic ranking. Verification claims must be specific and evidence-based.

## Property management workspace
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
- Optional AI co-pilot, off until configured

## Android app
[View Android build runs](https://github.com/AbdurahmanHanifff/Dwellory/actions/workflows/android-apk.yml). Open the latest successful Build Android APK run and download the dwellory-apk artifact. GitHub artifacts are temporary (30 days); these are test builds, not Play Store releases. Pushes to development that change the app build a new artifact. Password reset is done on the website.

## Backend and security
- Supabase/PostgreSQL migrations in supabase/migrations, with row-level security
- Migration 0013 adds the global marketplace schema and moderation gates; public reads are limited to published listings and approved media
- Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then apply migrations before using live marketplace features
- tests/db/run.sh applies migrations to PostgreSQL 16 test stand-ins and checks account, staff, storage and assistant-quota isolation; CI runs it
- Hosted Supabase setup, email delivery, file uploads and the paid AI co-pilot have not been verified against a live project

Do not store real tenant data until the hosted setup checks pass. Local demo records stay in this browser and are not encrypted; JSON exports are also unencrypted. Online payments, e-signatures and automated email/SMS reminders are not wired.

## Development
Run npm install, npm test, npm run dev; build with npm run build. Work on development; keep main unchanged until owner approval. Production deployment, paid services, real payment integrations and production data require explicit owner approval. See docs/SECURE_BACKEND_SETUP.md before attempting backend setup.
