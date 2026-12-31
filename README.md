# CareSync Server

REST API backend for **CareSync**, a healthcare booking platform where patients find verified specialists,
reserve consultation slots, pay securely, and manage prescriptions and receipts. This repository is the
server half of the project; the web frontend lives in a separate `caresync-client` repository.

## Tech stack

- **Express 5** + **TypeScript** (run with `tsx`)
- **MongoDB Node driver** (Atlas or local)
- **jose** signed JWT session tokens stored in an HttpOnly cookie (Bearer tokens also accepted)
- **bcryptjs** password hashing, **zod** request validation
- **Vercel AI SDK** + AI Gateway for the triage assistant, with a deterministic offline fallback
- **helmet** + **cors** hardening

## Architecture

```
api/index.ts                 Vercel serverless entry (exports the Express app)
src/index.ts                 Local dev entry (loads .env, listens on PORT)
src/app.ts                   Express app factory: middleware, route mounting, error handling
src/routes/                  Every REST endpoint, mirroring the URL path (e.g. src/routes/doctors/[id]/route.ts -> GET /api/doctors/:id)
src/routes/registry.ts       Generated route table used by src/app.ts
src/lib/server/              Domain code: mongodb, auth, guards, queries, serializers, validation, payments, documents
src/lib/server/node-adapter.ts  Bridges Express (req, res) to Web-standard (Request -> Response) handlers
src/lib/server/next-server.ts   Small NextResponse-compatible shim used by the route handlers
scripts/seed.mjs             Seeds MongoDB with demo accounts, doctors, slots, appointments and payments
```

Route handlers are written as Web-standard `(request: Request) => Response` functions, so each one works
both in Express and in any Fetch-API runtime.

## Getting started

```bash
pnpm install
cp .env.example .env      # set MONGODB_URI at minimum
pnpm seed                 # optional: load demo data (admin, doctors, patients, slots)
pnpm dev                  # http://localhost:4000
```

Health check: `GET /health` → `{ "ok": true, "service": "caresync-server" }`

### Seeded demo accounts

| Role     | Email                    | Password     |
| -------- | ------------------------ | ------------ |
| Admin    | admin@caresync.com       | Admin@1234   |
| Patient  | patient@caresync.com     | Patient@123  |
| Doctor   | farhana@caresync.com     | Doctor@123   |

## Environment variables

| Variable                             | Required | Purpose                                                                 |
| ------------------------------------ | -------- | ----------------------------------------------------------------------- |
| `MONGODB_URI`                        | yes      | MongoDB connection string                                               |
| `MONGODB_DB`                         | no       | Database name override                                                  |
| `JWT_SECRET`                         | no       | Session signing secret (auto-generated and stored in DB if omitted)     |
| `CLIENT_URL`                         | no       | Origin of the web client, used for browser-facing redirects             |
| `SSLCZ_STORE_ID` / `SSLCZ_STORE_PASSWD` | no    | SSLCommerz credentials; when absent the built-in sandbox simulator is used |
| `SSLCZ_IS_SANDBOX`                   | no       | `false` to use the live SSLCommerz endpoints                            |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | Enables Google sign-in                                                  |
| `IMGBB_API_KEY`                      | no       | Image uploads for profile / specialist photos                           |
| `AI_GATEWAY_API_KEY`                 | no       | Vercel AI Gateway key (automatic when deployed on Vercel with OIDC)     |
| `PORT`                               | no       | Local listen port (default `4000`)                                      |

## API overview

All routes are prefixed with `/api`.

- **Auth**: `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `GET /auth/providers`, `GET /auth/google`, `GET /auth/google/callback`
- **Doctors**: `GET /doctors` (search, filter, sort, paginate), `GET /doctors/cities`, `GET /doctors/:id`, `GET /doctors/:id/viewer`, `GET|POST /doctors/:id/reviews`
- **Departments**: `GET /departments`
- **Slots & appointments**: `GET /slots`, `GET|POST /slots/:id`, `GET|POST /appointments`, `GET|PATCH /appointments/:id`
- **Payments**: `GET /payments`, `POST /payments/initiate`, `GET /payments/config`, `GET /payments/lookup`, `POST /payments/sandbox`, `GET /payments/sandbox/:transactionId`, `GET|POST /payments/sslcommerz/:action`
- **Patient**: `GET|PATCH /profile`, `GET|POST /saved`, `GET /prescriptions/:id`
- **Admin**: `/admin/users`, `/admin/doctors`, `/admin/appointments`, `/admin/messages`, `/admin/transactions`, `GET /analytics/admin`, `GET /analytics/operator`
- **Misc**: `POST /contact`, `POST /ai/assistant` (streaming triage chat), `POST /upload/imgbb`

Authorization is always re-verified server-side from the signed session and the account's current role/status in the
database; the client never sends a trusted role or price.

## Deploying

The repository includes `vercel.json` and `api/index.ts`, so it can be deployed directly to Vercel as a Node
function (or run on any Node 20+ host with `pnpm start`). Remember to set the environment variables above on the host.
