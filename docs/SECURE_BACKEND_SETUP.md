# Dwellory secure backend setup (Supabase)

This is the database/auth foundation; the current React UI still runs in local-demo mode. **Do not enter real tenant data until the UI is connected to this backend and the checks below pass.**

## Included
- Supabase Auth user identities; all data tables require an authenticated owner.
- PostgreSQL tables for properties, tenants, leases, rent payments, maintenance requests and expenses.
- RLS policies on every table, with owner-only CRUD.
- Composite foreign keys tie related records to the same owner, preventing cross-account references.
- Database checks for valid amounts, statuses, dates and lengths; indexes for common owner/date/status queries.
- Automatic updated_at timestamps.
- No anonymous table grants or service-role secret in client config
- Private Supabase Storage bucket with owner-folder RLS, PDF/JPEG/PNG allowlist and 10 MiB upload cap for lease/receipt documents

## Setup
1. Create a Supabase project in your own account. Choose region based on users, privacy requirements and latency; review current Supabase pricing and data-processing terms before choosing a paid tier.
2. In SQL Editor, review and run `supabase/migrations/0001_initial_schema.sql` on a new database.
3. Configure Auth email confirmation, password reset, rate limits, and allowed redirect URLs in Supabase Auth. Keep signup enabled only if desired for your product; never rely on hidden UI controls as authorization.
4. In frontend environment variables, use only the project URL and **publishable/anon client key**. Never expose service-role keys, database passwords, SMTP credentials, or payment secrets in Vite variables.
5. Connect a Supabase client and implement session-aware CRUD. Every request must use the user's auth session; never query with service role from the browser.
6. Add automated RLS integration tests with at least two users: user A cannot select/insert/update/delete user B's records; cannot attach B's tenant to A's property; cannot access another user's lease/payment/maintenance/expense. Confirm anonymous access is denied.
7. Use private Storage buckets for lease/receipt files with separate owner-scoped storage policies. Store only object paths in rows; issue short-lived signed URLs when authorized. Do not create public buckets for legal/financial documents.
8. Test account deletion, export, backup/restore, password recovery, and session expiration. Establish retention, privacy notice, data deletion, support and incident-response procedures before onboarding real users.

## Before production
- Build and test the backend-connected UI; remove sample tenant names and demo metrics from production seed.
- Verify RLS and cross-tenant isolation with integration tests, not just frontend checks.
- Add migrations rollback/recovery strategy, encrypted backups, monitoring and alerting.
- Choose a deployment target and configure HTTPS, CSP, security headers, secrets, rate limits and a supported Node/browser matrix.
- Lease e-signature, reminders, payment processing and AI are intentionally not wired: each requires provider selection, legal/privacy review, secure credentials, and explicit configuration.
- This SQL has not been applied to a live Supabase project or independently executed against PostgreSQL in this repo session. Treat it as a reviewed starting migration, not proof of production security.
