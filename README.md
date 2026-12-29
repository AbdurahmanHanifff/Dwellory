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
- GitHub Actions build check

## Important current limits
This is a front-end prototype with sample records stored in browser local storage. It does not yet have a server API, user authentication, secure multi-user database, roles, lease-document management/e-signatures, real payment collection, automatic notifications, or connected AI. Do not use it to store real tenant personal, legal, or financial data. Demo metrics are not accounting reports. JSON backups are unencrypted; store them securely and only import files you trust.

## Development
Run `npm install`, `npm run dev`; build with `npm run build`. Work on `development`; keep `main` unchanged until owner approval. Production deployment, paid services, real payment integrations, and production data require explicit owner approval.
