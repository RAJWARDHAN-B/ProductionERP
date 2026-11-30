# ERP frontend

React/Vite SPA with Tailwind CSS, department layouts, and Supabase authentication.

## Development

From this directory:

```bash
npm ci
cp .env.example .env
npm run dev
```

Configure `.env` before starting. `VITE_API_URL` points to the Fastify API;
`VITE_ADMIN_EMAIL` must match backend `ADMIN_EMAIL`. Every `VITE_` variable is public
build-time configuration. Never include a service-role key or database password.

## Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | Vite development server, normally port 5173 |
| `npm test` | Node test runner for API-client and company configuration helpers |
| `npm run build` | Production bundle in `dist/` |
| `npm run preview` | Preview an existing production build |
| `npm run lint` | ESLint; existing component violations remain |

## Source map

- `src/App.jsx`: login/session handling and role-based portal selection.
- `src/apiClient.js`: authenticated production-report API requests.
- `src/supabaseClient.js`: browser Supabase client, still used by unmigrated modules.
- `src/companyBranding.js`, `src/companyAccess.js`: deployment configuration.
- `src/components/`: department layouts and module-specific components.
- `public/`: static assets; existing company logos remain bundled defaults.

Production-report CRUD uses the API; secondary operations, inventory, HR, accounts,
and other workflows still access Supabase directly. Do not remove browser database
access until each dependent workflow and its permissions have been migrated.

See [setup](../../docs/SETUP_GUIDE.md), [architecture](../../docs/ARCHITECTURE.md),
and the [implementation plan](../../docs/plans/ERP_REFACTOR_PLAN.md).
