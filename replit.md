# Wedpho

Wedpho is a bilingual wedding photographer marketplace for couples and photographers in Amman.

## Run & Operate

- `pnpm install --frozen-lockfile` - install workspace dependencies
- `pnpm run dev` - run the Vite frontend and ASP.NET Core API together
- `PORT=5000 BASE_PATH=/ pnpm run build` - typecheck and build workspace packages (the included mockup sandbox requires these variables)
- The API uses Replit-managed PostgreSQL through `DATABASE_URL` when available. SQLite is a local-development fallback only; production refuses to start without a persistent database connection. `MYSQL_CONNECTION_STRING` remains available for an externally managed MySQL database.
- Replit's `PORT` is used by the frontend; the API listens on `API_INTERNAL_PORT`.

## Stack

- pnpm workspaces, Node.js 20.19+ (installed: Node.js 20), TypeScript, React, and Vite
- API: ASP.NET Core on .NET 10 (or .NET 9)
- Database: Replit-managed PostgreSQL, with local SQLite fallback and optional external MySQL

## Where things live

- `artifacts/wedpho` - React frontend
- `services/wedpho-api` - ASP.NET Core API
- `lib` - shared TypeScript workspace packages

## Replit

Use the root `pnpm run dev` command to start both services. Do not start the frontend or API separately unless debugging that service.

- The **Start application** workflow runs `PORT=5000 pnpm run dev`.
- The frontend binds to `0.0.0.0:5000` and proxies `/api` to the internal API on port 5081.
- The .NET 9 module is installed in `.replit`; keep it enabled alongside Node.js. Use .NET 9 with the current EF Core 9 dependencies: .NET 10 causes collection-query failures in photographer discovery.
- The Replit workspace uses its managed development database through `DATABASE_URL`; a standalone local run falls back to SQLite. Publish maps the app to the managed production database. Do not create or alter the production schema at app startup; Replit applies schema changes during Publish.
- Real email delivery requires SMTP configuration (`SMTP_HOST`, `SMTP_FROM`, and any provider-required credentials). Without it, email is queued rather than delivered.

## Publishing

- Build command: `pnpm install --frozen-lockfile && pnpm run build:publish`.
- Run command: `pnpm run start:publish`.
- Publishing builds only the Wedpho frontend and publishes the API in Release mode, copying frontend assets into its `wwwroot`. The compiled ASP.NET server serves both the website and API; Vite is not run in production.
- The default production port is 5000, overridable with `PORT`.
- The current Autoscale target does not provide durable local files. PostgreSQL persists structured records, but local photo uploads and data-protection keys still need durable storage configuration before relying on them across deployments.
