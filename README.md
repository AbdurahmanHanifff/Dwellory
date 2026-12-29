# Dwellory

Property management dashboard for independent landlords and property managers.

## Current prototype
- Responsive dashboard and navigation
- Property, tenant, maintenance and expense record creation/deletion
- Tenant rent status toggling and searchable directory
- Rent summary, occupancy and expense totals
- JSON backup export and demo data reset
- Browser-local persistence
- GitHub Actions build check

## Important limitations
This is an interactive front-end prototype using sample data and browser local storage. It has no server, authentication, roles, secure database, real payment processing, legal lease storage/signatures, automated notifications, or connected AI. Do not store real tenant personal or financial information in it. Financial totals reflect demo records and are not accounting statements.

## Development
`npm install` then `npm run dev`. `npm run build` produces the static app in `dist/`. Continue work on the `development` branch; `main` remains untouched. Production services and deployment require owner approval.
