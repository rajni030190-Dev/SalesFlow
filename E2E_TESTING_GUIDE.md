# SalesFlow – End-to-End Testing Guide (Playwright)

**Framework:** `@playwright/test` (Chromium)  
**Location:** `D:\2026\React\client\e2e`  
**Config:** [`client/playwright.config.ts`](file:///d:/2026/React/client/playwright.config.ts)

---

## 1. Test Structure

```text
client/e2e/
├── fixtures/
│   └── auth.ts                        # loginAs(), logoutFromSidebar(), TEST_ACCOUNTS, uniqueId()
├── auth.spec.ts                       # Login, validation, httpOnly cookie reload, RBAC, cross-tab logout
├── crm-workflows.spec.ts              # Leads, Customers, Activities, Quotations, Targets, Settings, Reports, Audit
└── accessibility-responsive.spec.ts   # Keyboard nav, modal focus trap/Escape, 4 viewport overflow checks
```

## 2. Running E2E Tests

```bash
# Run all Playwright E2E tests (starts Express on :5000 in NODE_ENV=test and Vite on :5173)
npm --prefix client run test:e2e
```

## 3. Configuration & Artifacts

- **Serial Execution:** `workers: 1`, `fullyParallel: false` to prevent SQLite write-lock contention.
- **Failure Artifacts:** `screenshot: 'only-on-failure'`, `trace: 'retain-on-failure'`, `video: 'retain-on-failure'`.
- **HTML Report:** Generated in `client/playwright-report/`.
