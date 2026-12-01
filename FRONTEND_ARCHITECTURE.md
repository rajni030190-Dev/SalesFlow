# SalesFlow – Frontend Architecture Guide

**Application:** SalesFlow – Sales & Customer Management Platform  
**Location:** `D:\2026\React\client`  
**Stack:** React 18, TypeScript, Vite, Tailwind CSS, React Router v7, TanStack Query v5, React Hook Form, Zod, Recharts, Lucide React  

---

## 1. Architectural Overview

The SalesFlow frontend follows a modular, feature-aligned layered architecture designed for multi-tenant B2B CRM workflows:

```text
client/src/
├── App.tsx                  # Root providers: QueryClientProvider, BrowserRouter, AuthProvider, ToastProvider
├── main.tsx                 # React 18 StrictMode entry point
├── index.css                # Tailwind directives & autofill/scrollbar styles
├── vite-env.d.ts            # Vite client ambient types
├── lib/
│   ├── api.ts               # Axios client, in-memory access token, single-flight refresh queue
│   ├── errors.ts            # Phase C API error parser & React Hook Form 422 field mapper
│   └── utils.ts             # Tailwind class merging helper (cn)
├── context/
│   ├── AuthContext.tsx      # Session lifecycle, RBAC hasRole(), cross-tab logout, cache wipe
│   └── ToastContext.tsx     # Accessible aria-live notification stack
├── hooks/
│   ├── queryKeys.ts         # Centralized TanStack Query key factory
│   ├── useLeads.ts          # Lead queries & CRUD/conversion mutations
│   ├── useCustomers.ts      # Customer list/detail queries & customer/contact mutations
│   ├── useDeals.ts          # Deal list/kanban/stage queries & mutations
│   ├── useActivities.ts     # Activity queries & mutations
│   ├── useQuotations.ts     # Quotation list/detail/product queries & mutations
│   ├── useSalesTargets.ts   # Sales Target queries, achievement math & mutations
│   ├── useUsers.ts          # Users & Teams queries/mutations
│   ├── useOrganization.ts   # Current Organization settings query & update mutation
│   ├── useNotifications.ts  # Polling notification queries & read mutations
│   ├── useAuditLogs.ts      # Paginated compliance audit trail query
│   └── useAnalytics.ts      # Shared Dashboard & Reports analytics queries
├── schemas/                 # Client-side Zod validation schemas aligned with backend contracts
│   ├── auth.schema.ts
│   ├── lead.schema.ts
│   ├── customer.schema.ts
│   ├── deal.schema.ts
│   ├── activity.schema.ts
│   ├── quotation.schema.ts
│   ├── salesTarget.schema.ts
│   ├── user.schema.ts
│   └── organization.schema.ts
├── components/
│   ├── layout/
│   │   ├── AppShell.tsx     # Skip-link, responsive sidebar container, main ErrorBoundary
│   │   ├── Sidebar.tsx      # Role-based navigation & mobile drawer
│   │   └── Header.tsx       # Tenant indicator, mobile toggle, notification popover
│   └── ui/                  # Shared accessible UI primitives
├── pages/                   # Lazy-loaded route views per CRM domain
└── routes/
    └── index.tsx            # Route-level React.lazy code splitting & ProtectedRoute RBAC guards
```

---

## 2. Routing & Access Control

Routing is defined in [`client/src/routes/index.tsx`](file:///d:/2026/React/client/src/routes/index.tsx) using `React.lazy()` and `<Suspense>` wrapped in a root `<ErrorBoundary>`:

| Path | Component | Allowed Roles |
| :--- | :--- | :--- |
| `/login` | `LoginPage` | Public |
| `/dashboard` | `DashboardPage` | All authenticated roles |
| `/leads` | `LeadsPage` | All authenticated roles |
| `/customers` | `CustomersPage` | All authenticated roles |
| `/pipeline` | `PipelinePage` | All authenticated roles |
| `/activities` | `ActivitiesPage` | All authenticated roles |
| `/quotations` | `QuotationsPage` | All authenticated roles (approval restricted in UI & API) |
| `/targets` | `SalesTargetsPage` | All authenticated roles (management restricted to Managers/Admins) |
| `/teams` | `TeamsPage` | `SUPER_ADMIN`, `COMPANY_ADMIN`, `SALES_MANAGER` |
| `/reports` | `ReportsPage` | All authenticated roles |
| `/audit-logs` | `AuditLogsPage` | `SUPER_ADMIN`, `COMPANY_ADMIN` |
| `/settings` | `OrganizationSettingsPage` | `SUPER_ADMIN`, `COMPANY_ADMIN` |

`ProtectedRoute` handles three states:
1. `isLoading === true`: Displays a centered loading indicator while session restoration runs.
2. `!user`: Redirects to `/login` with `replace`.
3. `allowedRoles && !hasRole(allowedRoles)`: Redirects unauthorized users to `/dashboard`.

Backend `authenticate`, `tenantContext`, and `authorize` middlewares remain the authoritative security boundary.

---

## 3. API Integration & Error Normalization

- All HTTP calls pass through [`api.ts`](file:///d:/2026/React/client/src/lib/api.ts) configured with `baseURL: '/api/v1'`, `withCredentials: true`, and `timeout: 25000`.
- Responses conform to the Phase C backend envelope `{ success, message, data, meta, error, code, errors }`.
- [`errors.ts`](file:///d:/2026/React/client/src/lib/errors.ts) exports `parseApiError`, `getErrorMessage`, and `applyServerValidationErrors`:
  - Network failures (`ERR_NETWORK`, `ECONNABORTED`) return user-friendly retry messages.
  - `401`, `403`, `404`, `409`, `422`, `429`, and `5xx` responses are normalized without exposing stack traces or internal database errors.
  - `422` Zod error paths (e.g. `body.email`) are stripped of their envelope prefix and mapped onto React Hook Form fields via `setError`.
