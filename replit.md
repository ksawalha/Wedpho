# Wedpho

Wedpho is a bilingual wedding photographer marketplace for couples and photographers in Amman.

## Run & Operate

- `pnpm install --frozen-lockfile` - install workspace dependencies
- `pnpm run dev` - run the Vite frontend and ASP.NET Core API together
- `pnpm run build` - typecheck and build workspace packages
- The API uses SQLite by default. Set `MYSQL_CONNECTION_STRING` to use MySQL.
- Replit's `PORT` is used by the frontend; the API listens on `API_INTERNAL_PORT`.

## Stack

- pnpm workspaces, Node.js 24, TypeScript, React, and Vite
- API: ASP.NET Core on .NET 10 (or .NET 9)
- Database: SQLite by default; MySQL is supported

## Where things live

- `artifacts/wedpho` - React frontend
- `services/wedpho-api` - ASP.NET Core API
- `lib` - shared TypeScript workspace packages

## Replit

Use the root `pnpm run dev` command to start both services. Do not start the frontend or API separately unless debugging that service.
