# SalesFlow – CI Pipeline Documentation

**Workflow File:** [`.github/workflows/ci.yml`](file:///d:/2026/React/.github/workflows/ci.yml)

---

## 1. Pipeline Stages

1. **Checkout & Node 20 Setup:** Uses `actions/setup-node@v4` with npm cache for `server/package-lock.json` and `client/package-lock.json`.
2. **Dependency Installation:** `npm --prefix server ci` and `npm --prefix client ci`.
3. **Prisma Schema Validation:** Validates both `server/prisma/schema.prisma` (SQLite) and `server/prisma/schema.postgresql.prisma` (PostgreSQL).
4. **Test Database Preparation:** Runs `prisma generate`, `prisma db push`, and `npm --prefix server run db:seed`.
5. **TypeScript & Production Builds:** `npm --prefix server run build` and `npm --prefix client run build`.
6. **Automated Test Suites:**
   - `npm --prefix server test` (72 integration & security tests)
   - `npm --prefix client test` (25 unit & component tests)
   - `npm --prefix client run test:e2e` (12 Playwright Chromium E2E tests)
7. **Artifact Retention:** Uploads `client/playwright-report/` and `client/test-results/` on failure (7-day retention).
