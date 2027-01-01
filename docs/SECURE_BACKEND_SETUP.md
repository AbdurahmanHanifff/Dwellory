# Dwellory secure backend setup (Supabase)

The app connects to Supabase when the two `VITE_` variables are set, and otherwise runs as a local demo. **Do not enter real tenant data until the checks below pass on your own project.**

## Included
- Supabase Auth user identities; all data tables require an authenticated owner.
- PostgreSQL tables for properties, tenants, leases, rent payments, maintenance requests and expenses.
- Row-level security on every tenant-scoped table; owners manage their portfolios, invited confirmed viewers are read-only, and managers can write within the invited portfolio.
- Tenant move-out updates and active lease termination run in one database transaction; the database rejects future and pre-tenancy move-out dates.
- Former tenants cannot be assigned active leases or leases that start after their move-out date, including through direct API writes.
- Rent or tenancy-start changes snapshot missing historical months at the prior rent inside the same transaction; a database trigger also protects direct table updates.
- Composite foreign keys tie related records to the same owner, preventing cross-account references.
- Database checks for valid amounts, statuses, dates and lengths; indexes for common owner/date/status queries.
- Automatic updated_at timestamps.
- No anonymous table grants or service-role secret in client config
- Private Supabase Storage buckets with owner-folder RLS for private lease/receipt files and seller/listing-scoped listing media (JPG/PNG/WebP/MP4, up to 20 MiB each)
- Global marketplace tables for country-aware listings, organizations, memberships, media, favourites, saved searches, enquiries and reports; public discovery uses a safe view that omits seller IDs and all precise address/coordinate fields; the public views use security-invoker RLS and column-level grants
- Marketplace sellers can submit listings and media for review but cannot self-publish or self-verify; an administrator-only Edge Function controls publishing and media approval

## Setup
1. Create a Supabase project in your own account. Choose region based on users, privacy requirements and latency; review current Supabase pricing and data-processing terms before choosing a paid tier.
2. In SQL Editor, review and run `supabase/migrations/0001_initial_schema.sql`, then `0002_app_fields.sql`, `0003_rent_dates_and_team.sql`, `0004_restrict_functions.sql`, `0005_tenant_moves_and_indexes.sql`, `0006_move_out.sql`, `0007_assistant_usage_limits.sql`, `0008_atomic_tenant_move_out.sql`, `0009_atomic_tenant_rent_update.sql`, `0010_validate_move_out_dates.sql` and `0011_snapshot_rent_start_edits.sql` and `0012_validate_lease_tenancy_dates.sql`, in filename order, on a new database. Apply `0013_global_marketplace.sql` in the separate Global marketplace setup section below.
3. Keep **Confirm email** switched on: staff access is granted by email address, so without it anyone could sign up as an invited person. Also configure password reset, rate limits, and allowed redirect URLs in Supabase Auth. Keep signup enabled only if desired for your product; never rely on hidden UI controls as authorization.
4. In frontend environment variables, use only the project URL and **publishable/anon client key**. Never expose service-role keys, database passwords, SMTP credentials, or payment secrets in Vite variables.
5. Copy `.env.example` to `.env.local`, fill in both values and restart the app. Set the Auth site URL to where the app is served so email links return to it.
6. `tests/db/run.sh` covers two-account isolation on plain PostgreSQL. Repeat it through your hosted project: user A cannot select/insert/update/delete user B's records; cannot attach B's tenant to A's property; cannot access another user's lease/payment/maintenance/expense. Confirm anonymous access is denied.
7. Use private Storage buckets for lease/receipt files with separate owner-scoped storage policies. Store only object paths in rows; issue short-lived signed URLs when authorized. Do not create public buckets for legal/financial documents.
8. Test account deletion, export, backup/restore, password recovery, and session expiration. Establish retention, privacy notice, data deletion, support and incident-response procedures before onboarding real users.

## Global marketplace setup
1. Apply `0013_global_marketplace.sql` after migrations `0001`–`0012`. The public marketplace is available at `/marketplace/`; it reads only published listings from `marketplace_public_listings`.
2. Deploy the moderation function: `supabase functions deploy marketplace-moderate`. It requires the Supabase project URL, anon key and service-role key in the Edge Function environment; never put the service-role key in frontend variables.
3. Assign administrator access only to trusted staff by setting `raw_app_meta_data` (not user-editable `raw_user_meta_data`) for the intended Auth user in the Supabase SQL Editor:
   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
   where id = '<trusted-admin-user-uuid>';
   ```
   The moderation function checks the signed-in user's server-controlled `app_metadata.role` and confirmed email before using its server-side key. Do not expose or share the service-role key.
4. For a strict browser-origin allowlist, set `APP_ORIGIN` to the exact deployed app origin and add any additional exact origins to `APP_ALLOWED_ORIGINS`. If no origins are configured, the function uses wildcard CORS but still requires a confirmed administrator JWT and checks the server-controlled `app_metadata.role`. The moderation queue is available only to those administrator accounts.
5. Review every listing and every media item separately. Publishing a listing does not verify ownership, title, zoning, boundaries, or legal status. Media remains private until approved; approved public media is delivered with short-lived signed URLs. No automatic ownership verification or transaction service is implied.

## Before production
- Test the account mode against your hosted project, including confirmation and password-reset email.
- Run marketplace RLS checks on the hosted project with anonymous, seller, buyer and admin accounts; confirm the public view cannot expose seller IDs or exact coordinates unless explicitly permitted.
- Test moderation queue authorization, publishing, rejection, media approvals, signed URL expiry and expired listing exclusion.
- Verify RLS and cross-tenant isolation with integration tests, not just frontend checks.
- Add migrations rollback/recovery strategy, encrypted backups, monitoring and alerting.
- Choose a deployment target and configure HTTPS, CSP, security headers, secrets, rate limits and a supported Node/browser matrix.
- Lease e-signature, reminders, payment processing and AI are intentionally not wired: each requires provider selection, legal/privacy review, secure credentials, and explicit configuration.
- The SQL has been run on PostgreSQL 16 with stand-ins for Supabase's auth and storage schemas, not on a live Supabase project. Migrations `0009` through `0012` must also be applied to an existing project before using the corresponding rent-history, move-out and lease-validation rules.
- The optional AI assistant is restricted to allowlisted confirmed accounts, exact `APP_ORIGIN`, workspaces the caller can access, and 20 paid requests per user per UTC day. The daily quota is enforced atomically in Postgres; keep the API key spending cap enabled as a second guard.

## Optional AI co-pilot
This calls a paid API, billed to the key owner, and sends aggregate portfolio totals plus the user's question exactly as typed to Anthropic. Record-level tenant names, contacts, addresses and notes are not included from the database, but the question itself could contain personal data. Tell users not to enter identifying or sensitive details.
1. `supabase functions deploy assistant`
2. `supabase secrets set ANTHROPIC_API_KEY=... ASSISTANT_MODEL=<supported-Anthropic-model-id> ASSISTANT_EMAILS=you@example.com APP_ORIGIN=https://your-app` (set `APP_ORIGIN` to the exact origin, without a trailing slash).

The assistant CORS allowlist requires the exact hosted web origin in `APP_ORIGIN`. The default Android Capacitor origin `https://localhost` is allowed automatically. For any other additional app origin, set `APP_ALLOWED_ORIGINS` to a comma-separated list of exact origins; do not use wildcards.
3. The database migration `0007_assistant_usage_limits.sql` must be applied before deploying this version of the function. It enforces 20 calls per signed-in user per UTC day; the limit is shared across workspaces.
4. Set a spending limit on the API key.
