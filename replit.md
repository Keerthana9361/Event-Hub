# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## EventHub App (artifacts/api-server)

Event management portal for AUDISANKARA INSTITUTE OF TECHNOLOGY. Express server that serves both REST API (`/api/*`) and the static SPA frontend (HTML/CSS/JS) from `public/`.

**Routes**
- `GET /api/events` (public) — list events with `registeredCount`
- `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id` (admin)
- `POST /api/registrations` (public) — student registration
- `GET /api/registrations` (admin) — all registrations with event details
- `GET /api/registrations/by-roll/:roll` (public) — student "my registrations"
- `PATCH /api/registrations/:id/payment` (admin) — update payment status
- `GET/PUT /api/qr` (public GET, admin PUT) — payment QR image (data URL stored in `settings`)
- `POST /api/auth/admin/login` — returns HMAC-signed bearer token

**Auth**: HMAC SHA-256 token signed with `SESSION_SECRET`, sent as `Authorization: Bearer <token>`. Demo admin: `admin@college.edu` / `password123`.

**DB tables** (`lib/db/src/schema/`): `events`, `registrations`, `settings` (key/value).
