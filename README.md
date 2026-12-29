# Dwellory

Responsive property-management web app for independent landlords and property managers.

## Working prototype features
- Dashboard with portfolio occupancy and rental totals calculated from records
- Property creation and deletion
- Tenant directory, search, rent status toggling, and deletion
- Rent ledger view and expense entry/listing
- Maintenance request creation, status updates, and deletion
- Portfolio summary, JSON backup export, and validated backup restore
- Basic data-shape checks and guardrails against deleting properties with linked tenant or maintenance records
- Two modes: a browser-local demo (default) and, with Supabase configured, email/password accounts with records stored per owner
- Sign-up, sign-in, sign-out and password reset in account mode
- Monthly paid/unpaid rent tracking in account mode
- Responsive navigation and mobile layout
- Reusable form and backup validation utilities with Node unit tests
- GitHub Actions test and build checks

## Backend
- Supabase/PostgreSQL migrations in `supabase/migrations`, with row-level security and owner-scoped storage policies
- `tests/db/run.sh` applies them to an empty PostgreSQL database and checks two-account isolation; CI runs it
- The app uses Supabase when `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are set
- Not yet run against a hosted Supabase project

## Important current limits
There is no roles/invitations, record editing, lease management, document upload screen, overdue tracking in account mode, payment collection, notifications or AI. Do not store real tenant data until the checks in `docs/SECURE_BACKEND_SETUP.md` pass on your own project. JSON exports are unencrypted; store them securely.

## Development
Run `npm install`, `npm test`, `npm run dev`; build with `npm run build`. Work on `development`; keep `main` unchanged until owner approval. Production deployment, paid services, real payment integrations, and production data require explicit owner approval. See `docs/SECURE_BACKEND_SETUP.md` before attempting backend setup.
