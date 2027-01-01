# Dwellory: global property marketplace product strategy

> **Implementation snapshot (1 January 2027):** The global marketplace schema (migrations 0013–0015) is applied to the connected Dwellory Supabase project; overlapping RLS policies have been consolidated; and the JWT-protected `marketplace-moderate` Edge Function is deployed. Vercel production and preview environments have the public Supabase URL and publishable key configured. The `/marketplace/` experience supports global discovery, filters, approved private media, favourites, saved searches, seller listing/media submission, seller lead management, buyer enquiries, reports and administrator moderation. CI has passed the frontend build, tests, database isolation tests and Edge Function type checks. The live database currently has no marketplace users or listings, so end-to-end seller/buyer/moderation flows remain unverified. The latest Vercel preview could not be refreshed because the Vercel deployment API reached its free daily deployment quota; production remains unpromoted. The legacy `/market/` route remains a Guyana-specific demo.

## Product vision
Dwellory is intended to become the world's trusted marketplace for houses, apartments, land and commercial property: the Amazon of real estate. It should make discovering, evaluating, comparing, contacting, buying and renting property feel consistent across countries while respecting local laws and market practices.

The property-management workspace is a supporting product and supply-side tool. The marketplace is the primary destination; landlord, agent, developer and property-manager tools help keep inventory accurate and manage leads.

## Marketplace principles
1. **Global by design, local by configuration.** Every listing has a country and administrative location, local currency, normalized price, property type, tenure/ownership details where applicable, and country-specific fields. Never assume one country, currency, address format, unit system or legal process globally.
2. **Search is the core experience.** Search by country, city/region, map area, buy/rent, property type, price range, bedrooms, bathrooms, land area, floor area, amenities and listing freshness. Filters must be shareable in URLs and work on mobile.
3. **Trust before volume.** Distinguish verified identity, verified agent/company, verified ownership/authority, verified listing facts and paid promotion. Never imply one badge proves everything. Clearly label sponsored placements and stale/unverified listings.
4. **Rich, comparable listings.** Support photos, video, floor plans, map location with privacy controls, structured features, descriptions, fees, availability, seller identity, viewing/contact options and update timestamps.
5. **Fast buyer journey.** Saved searches, favourites, side-by-side comparisons, alerts, enquiry history, viewing requests, multilingual and accessible mobile-first pages.
6. **Seller success.** Listing quality guidance, draft/publish workflow, lead inbox, response metrics, listing analytics, team roles, bulk inventory tools and paid upgrades that do not compromise organic search integrity.
7. **Safe transactions.** Start with enquiries and verified contact workflows. Add offers, document exchange, escrow or payment rails only after country-by-country legal, compliance, fraud, custody and provider reviews. Never imply Dwellory holds client funds until properly licensed and equipped.
8. **Open ecosystem.** Design for agent/agency accounts, developer portfolios, property managers, relocation providers, inspectors, surveyors, lawyers and mortgage/finance partners, with consent and data provenance.

## Core user journeys
### Buyer or renter
Discover location → refine filters/map → compare listings → inspect facts and verification → save/share → contact seller or request viewing → track enquiry → progress to offer/lease/purchase with local process guidance.

### Seller, agent or developer
Create account → verify identity and authority → create structured listing → pass quality and moderation checks → publish → manage leads → renew/update/mark unavailable → review performance.

### Property professional
Manage portfolio and team → import/list inventory → respond to leads → maintain availability and listing accuracy → review performance and subscription.

## Platform capabilities and data foundations
Build a marketplace domain separate from the existing property-management domain. A management property is not automatically a public listing. A public listing may represent a property, unit, parcel or development and may be managed by an owner, agent or developer.

The durable marketplace model should include:
- Countries, regions/administrative areas, supported currencies and locale configuration.
- Profiles, organizations, organization members, roles and verification records.
- Properties/parcels/developments and separately versioned listings.
- Listing media with private upload, moderation, ordering, alt text and ownership metadata.
- Normalized location, geospatial coordinates and location-precision/privacy settings.
- Price amount, ISO currency, price period (sale/monthly/weekly/nightly), optional normalized comparison values.
- Structured attributes with type-specific validation and country-specific extension fields.
- Favourites, saved searches, alerts, enquiries, viewing requests and communication events.
- Moderation reports, audit events, duplicate detection, status history and fraud signals.
- Subscriptions, entitlements, invoices and sponsored-placement records, isolated from organic ranking logic.

Use UUID identifiers, UTC timestamps, explicit currency codes, decimal monetary values, validated country codes and database constraints. Store original user-entered values alongside normalized values where conversion or localization is involved. Record exchange-rate source and timestamp; never silently rewrite a seller's asking price.

## Search and discovery architecture
Start with PostgreSQL as the source of truth and PostGIS for radius/bounding-box queries. Add a dedicated search index only when inventory and query volume justify it. Index structured filters, text, geospatial data and ranking features. Use deterministic pagination and stable sort options (relevance, newest, price ascending/descending).

Ranking should prioritize relevance, listing quality, freshness, completeness and trustworthy signals. Sponsored listings must be separately labelled and must not masquerade as organic results. Prevent duplicate spam and stale inventory from dominating results.

## Trust, safety and privacy
- Require server-side authorization; enforce row-level security for every tenant-scoped table.
- Keep identity documents and sensitive seller evidence in private storage with short-lived signed access.
- Never publish exact residential coordinates by default where this creates safety risk; allow approximate map pins.
- Moderate listing content and media, detect scams/duplicates, provide reporting and takedown processes, and preserve audit trails.
- Never expose tenant or property-management records in public search.
- Define retention, consent, deletion, export and cross-border data-transfer policies before launch.
- Complete country-specific legal reviews before enabling regulated transaction, mortgage, escrow or conveyancing services.

## Delivery sequence
### Stage 1 — Marketplace foundation
Replace the browser-only /market/ sample experience with a real, account-backed listing marketplace. **Foundation started:** migrations 0013–0015 adds country/currency-aware listings, organizations and membership, media metadata, favourites, saved searches, enquiries and reports; RLS separates public published inventory from seller drafts and private records. Server-side triggers prevent sellers self-publishing or self-verifying listings/media. The initial React Marketplace page supports discovery, seller submission for review, favourites and enquiries. Remaining Stage 1 work: create the first confirmed owner/admin account, complete end-to-end listing/media upload, moderation, public discovery, enquiry and report tests, and verify the Vercel preview. Keep the management workspace operational and separate.

### Stage 2 — Buyer discovery
Deliver responsive search, filters, map browsing, listing detail pages, favourites, saved searches and shareable URLs. Add country/currency formatting and accessible empty/loading/error states. Measure search-to-detail and detail-to-enquiry conversion.

### Stage 3 — Seller and agency operations
Add seller onboarding, organization/team roles, verification workflow, lead inbox, viewing requests, listing analytics, bulk import and listing-quality tooling.

### Stage 4 — Trust and scale
Add duplicate/fraud detection, moderation operations, multilingual content, SEO/AEO programmatic landing pages with canonical URLs, structured data, image optimization, caching, observability and performance budgets.

### Stage 5 — Transaction ecosystem
Only after country-specific reviews: offers, secure document workflows, qualified partner referrals, financing discovery, e-signature, escrow/payment integrations and transaction status tracking.

## Quality gates
Do not call the marketplace production-ready until:
- Real users can publish and discover listings backed by a hosted database.
- RLS tests prove anonymous users cannot write and one seller cannot edit another seller's inventory.
- Listing media permissions and upload limits are tested.
- Search filters, currency display, pagination and map privacy pass automated tests.
- Moderation/report/takedown flows are operational.
- Mobile accessibility, Core Web Vitals, SEO metadata, sitemap, canonical URLs and structured data are validated.
- Country-specific terms, privacy notices and seller verification requirements are reviewed.
- No demo/sample listing can be mistaken for a real listing.

## Non-goals for early releases
Do not fake live inventory, ownership verification, escrow, financing approval, legal advice, exchange-rate certainty or payment completion. Do not launch all countries with one generic legal workflow. Do not merge private property-management records into public marketplace data. Prioritize a reliable marketplace foundation over superficial feature count.
