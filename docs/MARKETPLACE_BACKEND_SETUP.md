# Dwellory marketplace backend setup

## Current connected services

The Dwellory Supabase project is `dwellory` in `us-east-1`. The repository migrations through `0016_enforce_media_team_roles.sql` have been applied to that project. Expired listings are excluded from direct public reads, buyer enquiries and listing reports. Listing-media storage writes also enforce agency membership roles. The `marketplace-moderate` Edge Function is deployed with JWT verification enabled.

The Vercel project `dwellory` is linked to this repository. Its production and preview environments already contain:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

These are public browser configuration values. Never add a Supabase service-role key to Vercel client variables or the browser bundle.

**Not yet applied:** `0017_marketplace_review_and_privacy.sql`. Apply it before promoting `/marketplace/` to production. Without it, signed-in users can read sellers' private address and coordinates from the listings table, and approved listings and photos can be changed without a new review.

## Marketplace routes

- `/marketplace/` is the new worldwide marketplace experience.
- `/market/` is the older Guyana-focused Lot & Key sample preview. Its sample data is not live inventory.
- The property-management workspace remains separate from public marketplace listings.

## Moderation administrator

Marketplace moderation is deliberately restricted to a confirmed Supabase user whose server-controlled `app_metadata.role` is exactly `admin`. A user-editable `user_metadata` field is not trusted.

To grant the first moderator after the owner has created and confirmed their account:
1. Open the Dwellory Supabase project in the Supabase Dashboard.
2. Go to Authentication → Users and identify the intended owner account.
3. Use a trusted server-side Supabase Admin API operation to merge `{ "role": "admin" }` into that user's `app_metadata`.
4. Sign out and sign back in so the new access token contains the updated app metadata.
5. Open `/marketplace/` and confirm the Moderation queue appears.

Do not grant this role to ordinary sellers. Do not use `user_metadata` for authorization. The Edge Function independently checks the confirmed email and `app_metadata.role` before using its service-role client.

## Edge Function

Function name: `marketplace-moderate`

The function uses Supabase's server-provided `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment variables. CORS defaults to `https://dwellory.vercel.app`; add preview origins to `APP_ALLOWED_ORIGINS` only if moderation is intentionally required from those preview domains.

Supported actions:
- `list_queue`: pending listings, pending media and open listing reports.
- `approve_listing` / `reject_listing`.
- `approve_media` / `reject_media`.
- `resolve_report` / `dismiss_report`.

## Database safety model

- Public listing and media projections omit seller UUIDs and expose only published, unexpired listings and approved media.
- Exact addresses and coordinates are returned only when the seller explicitly chooses exact location visibility. Hidden/approximate settings do not expose those fields.
- Seller uploads use listing-scoped private object paths. Storage policies check the authenticated seller against the listing row.
- Sellers cannot self-publish listings, set publication/expiry timestamps, self-verify, approve media, or alter buyer enquiry identity/message fields.
- Reports are restricted to authenticated users reporting another seller's published listing.
- Organization membership acceptance and role changes are guarded in the database.
- RLS is enabled for marketplace tables. Service-role access is limited to the moderation Edge Function.

## Launch gates still outstanding

The backend is connected, but no marketplace users or listings existed when the migration was applied. Before describing Dwellory as a live global marketplace:
- create and confirm the first real owner account and grant its server-controlled admin role;
- complete an end-to-end seller listing, photo upload, moderation, public discovery, enquiry and report test;
- verify the live Vercel preview for `/marketplace/` and the production domain only after the owner approves a production promotion;
- add country-specific legal and privacy review before enabling offers, payments, escrow, financing or conveyancing.

Do not seed fake listings into the live marketplace. Empty inventory is preferable to misleading sample data.
