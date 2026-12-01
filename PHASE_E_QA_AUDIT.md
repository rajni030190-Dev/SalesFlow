# SalesFlow – Phase E: QA Audit & Test Architecture Plan

**Project:** SalesFlow – Sales & Customer Management Platform  
**Location:** `D:\2026\React`  
**Audit Date:** December 1, 2026  

---

## 1. Existing Testing Architecture

- **Frontend (`client/`):**
  - **Runner:** Vitest v5.1.2 (`jsdom` + `@testing-library/react` + `@testing-library/jest-dom`).
  - **Config:** `client/vitest.config.ts` with `client/src/__tests__/setup.ts`.
  - **Current Suites (3 files, 25 tests):**
    - `shared-components.test.tsx` (11 tests)
    - `auth-and-routing.test.tsx` (4 tests)
    - `crm-pages-and-queries.test.tsx` (10 tests)
- **Backend (`server/`):**
  - **Runner:** Vitest v3.2.7 (`node` environment + `supertest`).
  - **Config:** `server/vitest.config.ts`.
  - **Current Suites (6 files, 66 tests):**
    - `auth.test.ts` (4 tests)
    - `security.test.ts` (15 tests — Phase A IDOR, RBAC, token rotation)
    - `database_hardening.test.ts` (15 tests — Phase B Decimal math, duplicates, targets)
    - `crm_modules.test.ts` (6 tests)
    - `backend_architecture.test.ts` (15 tests — Phase C envelopes, OpenAPI, correlation, cache)
    - `frontend_engineering.test.ts` (11 tests — Phase D schema & API contract parity)

---

## 2. Identified Coverage Gaps & Risks

1. **Zero Real Browser End-to-End (E2E) Coverage:**
   - No Playwright configuration or browser tests exist.
   - Frontend Vitest specs mock `client/src/lib/api`, meaning real HTTP-only cookie refresh, Vite proxy routing, CORS, real Prisma/SQLite persistence, and browser rendering are not yet tested end-to-end.
2. **Missing Multi-Tenant UI + API Regression Coverage:**
   - While `security.test.ts` tests some backend IDOR cases, full cross-tenant isolation across *all* 10 specified resources (Customers, Activities, Deals, Quotations, Users, Audit Logs, Sales Targets, URL ID tampering, payload `organizationId` tampering) needs explicit regression coverage.
3. **Missing Database Transaction & Rollback Tests:**
   - Need explicit tests verifying atomic rollback on lead conversion failure, quotation creation with line items, foreign-key integrity, and duplicate prevention across all unique constraints.
4. **Missing Accessibility & Cross-Device Viewport Verification:**
   - No automated Playwright checks for keyboard navigation, modal focus trapping, Escape handling, or horizontal overflow across Desktop (`1440x900`), Laptop (`1366x768`), Tablet (`768x1024`), and Mobile (`390x844`).
5. **No CI/CD Pipeline:**
   - `.github/workflows/` does not exist yet.

---

## 3. Proposed Phase E Test Architecture

1. **Playwright E2E (`client/e2e/`):**
   - Install `@playwright/test` in `client` (`devDependencies`) with Chromium.
   - `client/playwright.config.ts` configured with `webServer` starting Express backend (`5000`) and Vite frontend (`5173`), `screenshot: 'only-on-failure'`, `trace: 'retain-on-failure'`, `video: 'retain-on-failure'`.
   - Dedicated `client/e2e/` directory (separate from `client/src/__tests__/`):
     - `fixtures/auth.ts` (reusable login helper, API context, unique test data generators)
     - `auth.spec.ts` (login, invalid login, validation, logout, protected routes, token storage check, refresh cookie behavior)
     - `crm-workflows.spec.ts` (Leads + conversion, Customers + contacts, Pipeline stages + close, Activities, Quotations + Decimal totals, Sales Targets + recalculation, Teams/Users, Organization Settings, Dashboard & Reports + CSV, Audit Logs)
     - `accessibility-responsive.spec.ts` (keyboard nav, modal focus trap/Escape, landmarks, 4 viewports overflow checks)
2. **Backend Security & Transaction Regression (`server/src/__tests__/phase_e_regression.test.ts`):**
   - Multi-tenant isolation across Organization A & Organization B for all 10 scenarios.
   - RBAC matrix (Sales Executive, Sales Manager, Company Admin, Super Admin, self-escalation, lead deletion, quotation approval).
   - Database transaction rollback & constraint tests.
3. **CI Pipeline (`.github/workflows/ci.yml`):**
   - Dependency caching, Prisma schema validation, TypeScript checks, unit/integration tests, production builds, Playwright E2E, and artifact upload on failure.
