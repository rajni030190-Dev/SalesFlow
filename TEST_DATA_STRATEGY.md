# SalesFlow – Test Data & Environment Safety Strategy

**Location:** `D:\2026\React`

---

## 1. Environment Isolation

- **Development/Test Database:** SQLite (`server/prisma/dev.db`) configured via `DATABASE_URL="file:./dev.db"` in `server/.env`.
- **Production Schema:** `server/prisma/schema.postgresql.prisma` (validated separately with a `postgresql://` URL override; never mutated by local tests).
- **Rate-Limiting in Test Mode:** Playwright `webServer` starts Express with `NODE_ENV=test` so `authLimiter` allows 1,000 requests/15 min instead of 30.

## 2. Deterministic Seed & Unique Identifiers

- [`server/prisma/seed.ts`](file:///d:/2026/React/server/prisma/seed.ts) provisions two isolated organizations (`Apex Global Technologies` and `Horizon Logistics Inc.`) and role-based demo accounts (`SUPER_ADMIN`, `COMPANY_ADMIN`, `SALES_MANAGER`, `SALES_EXECUTIVE`).
- Playwright E2E specs use `uniqueId(prefix)` (`${prefix}-${Date.now()}-${random}`) for every created Lead, Customer, Contact, Activity, and Quotation so repeated runs never collide.
- Backend integration tests (`phase_e_regression.test.ts`) create isolated test records in `beforeAll` and clean them up deterministically in `afterAll`.
