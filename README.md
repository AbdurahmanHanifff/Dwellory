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
- Browser-local persistence and sample-data reset
- Responsive navigation and mobile layout
- Reusable form and backup validation utilities with Node unit tests
- GitHub Actions test and build checks

## Secure backend foundation
- Initial Supabase/PostgreSQL migration for owner-scoped properties, tenants, leases, rent payments, maintenance and expenses
- Row-level security policies, owner-aware composite foreign keys, database validation constraints and indexes\n- Schema review fixes: lease table now includes its property FK column; maintenance tenant links must match the same property and owner
- Public environment-variable example and secure backend setup / production readiness checklist
- Backend schema is not connected to the current localStorage React UI; migration has not been applied to a live project or run against PostgreSQL yet

## Important current limits
This is a front-end prototype with sample records stored in browser local storage. It does not yet have a backend-connected UI, complete auth flows, roles/invitations, lease-document upload/e-signatures, real payment collection, automatic notifications, or connected AI. Do not use it to store real tenant personal, legal, or financial data. Demo metrics are not accounting reports. JSON backups are unencrypted; store them securely and only import files you trust.

## Development
Run `npm install`, `npm test`, `npm run dev`; build with `npm run build`. Work on `development`; keep `main` unchanged until owner approval. Production deployment, paid services, real payment integrations, and production data require explicit owner approval. See `docs/SECURE_BACKEND_SETUP.md` before attempting backend setup.
