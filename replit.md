# Wedpho

Wedpho is a bilingual wedding photographer marketplace for couples and photographers in Amman.

## Run & Operate

- `pnpm install --frozen-lockfile` - install workspace dependencies
- `pnpm run dev` - run the Vite frontend and ASP.NET Core API together
- `PORT=5000 BASE_PATH=/ pnpm run build` - typecheck and build workspace packages (the included mockup sandbox requires these variables)
- The API uses SQLite by default. Set `MYSQL_CONNECTION_STRING` to use MySQL.
- Replit's `PORT` is used by the frontend; the API listens on `API_INTERNAL_PORT`.

## Stack

- pnpm workspaces, Node.js 20.19+ (installed: Node.js 20), TypeScript, React, and Vite
- API: ASP.NET Core on .NET 10 (or .NET 9)
- Database: SQLite by default; MySQL is supported

## Where things live

- `artifacts/wedpho` - React frontend
- `services/wedpho-api` - ASP.NET Core API
- `lib` - shared TypeScript workspace packages

## Replit

Use the root `pnpm run dev` command to start both services. Do not start the frontend or API separately unless debugging that service.

- The **Start application** workflow runs `PORT=5000 pnpm run dev`.
- The frontend binds to `0.0.0.0:5000` and proxies `/api` to the internal API on port 5081.
- The .NET 9 module is installed in `.replit`; keep it enabled alongside Node.js. Use .NET 9 with the current EF Core 9 dependencies: .NET 10 causes collection-query failures in photographer discovery.
- Local development uses SQLite and local photo storage; no external database or storage credentials are needed to start.
- Real email delivery requires SMTP configuration (`SMTP_HOST`, `SMTP_FROM`, and any provider-required credentials). Without it, email is queued rather than delivered.
