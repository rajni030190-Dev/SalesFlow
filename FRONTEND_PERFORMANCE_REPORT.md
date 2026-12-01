# SalesFlow – Frontend Performance Report

**Build Tool:** Vite v6.4.6 (`tsc -b && vite build`)  
**State & Caching:** TanStack Query v5 (`staleTime: 30_000`, `refetchOnWindowFocus: false`)

---

## 1. Code Splitting & Production Bundle Analysis

Route-level code splitting is implemented in [`client/src/routes/index.tsx`](file:///d:/2026/React/client/src/routes/index.tsx) via `React.lazy()` and `<Suspense>` for all 12 pages.

Verified Vite production build output (`npm run build` in `client`):

- Total modules transformed: **2,191**
- Build duration: **15.19s** (`0` TypeScript errors)
- Stylesheet: `dist/assets/index-D_XhSX-z.css` — **35.42 kB** (`6.60 kB` gzip)
- Entry HTML: `dist/index.html` — **0.83 kB** (`0.48 kB` gzip)
- Primary app runtime chunk: `dist/assets/index-DnzlzNA9.js` — **320.89 kB** (`104.75 kB` gzip)
- Shared analytics/Recharts chunk: `dist/assets/useAnalytics-B7zU060c.js` — **398.92 kB** (`109.60 kB` gzip) — loaded lazily only when visiting `/dashboard` or `/reports`
- Route-specific lazy chunks (gzipped):
  - `AuditLogsPage`: `1.65 kB`
  - `OrganizationSettingsPage`: `2.34 kB`
  - `LoginPage`: `2.39 kB`
  - `TeamsPage`: `3.44 kB`
  - `ActivitiesPage`: `3.82 kB`
  - `SalesTargetsPage`: `4.59 kB`
  - `PipelinePage`: `4.45 kB`
  - `CustomersPage`: `4.30 kB`
  - `LeadsPage`: `4.83 kB`
  - `QuotationsPage`: `5.35 kB`
  - `DashboardPage`: `6.57 kB`
  - `ReportsPage`: `9.35 kB`

---

## 2. Eliminated Redundant API Requests & Re-Renders

1. **Shared Dashboard & Reports Cache:** `ReportsPage` previously issued duplicate `useEffect` requests for the same 4 analytics endpoints as `DashboardPage`. Both pages now share `useDashboardData()` (`queryKeys.analytics.dashboard`, 30s `staleTime`), eliminating redundant fetches when navigating between Dashboard and Reports.
2. **TanStack Query Migration:** Replaced manual `useEffect` + `useState` polling/fetching in `Header`, `TeamsPage`, `ReportsPage`, `AuditLogsPage`, and `CustomersPage` detail views with declarative TanStack Query hooks.
3. **Single-Flight Auth Refresh:** Deduplicated concurrent `401` refresh calls into a single HTTP request instead of N parallel refresh attempts.
4. **Memoized Derived Calculations:**
   - `ToastContext` memoizes the `toast` helper object (`useMemo`) to avoid triggering re-renders in mutation hooks and pages.
   - `QuotationsPage` memoizes live subtotal/discount/tax/grand-total calculations (`useMemo`) over watched line items.
   - `SalesTargetsPage`, `ActivitiesPage`, `TeamsPage`, `QuotationsPage`, and `AuditLogsPage` memoize client-side search filtering (`useMemo`).
5. **Server-Side Pagination:** `LeadsPage`, `CustomersPage`, and `AuditLogsPage` paginate via backend `page`/`limit` metadata (`15`–`20` rows per page) to bound DOM size.
6. **Object URL Cleanup:** `ReportsPage` CSV export revokes temporary Blob URLs (`URL.revokeObjectURL`) after triggering download.
