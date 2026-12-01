# SalesFlow – Frontend State Management & Authentication Flow

**Libraries:** TanStack Query v5 (`@tanstack/react-query`), React Context (`AuthContext`, `ToastContext`), React Hook Form v7 + Zod v3

---

## 1. State Separation Strategy

State in SalesFlow is cleanly partitioned by responsibility:
1. **Server State (TanStack Query):** All API reads and mutations across Leads, Customers, Deals, Activities, Quotations, Sales Targets, Users/Teams, Organizations, Notifications, Audit Logs, and Analytics.
2. **Authentication & Session State (`AuthContext`):** Authenticated user identity, `isLoading`, `sessionExpired`, `login()`, `logout()`, `refreshUser()`, and `hasRole()`.
3. **Transient UI State (`useState` / `ToastContext`):** Modal open flags, active filter inputs, pagination page number, drag-and-drop ID, and toast queue.
4. **Form State (React Hook Form + Zod):** Field values, dirty/submitting flags, client validation, and mapped server `422` field errors.

---

## 2. Centralized Query Keys & Cache Invalidation

Defined in [`client/src/hooks/queryKeys.ts`](file:///d:/2026/React/client/src/hooks/queryKeys.ts):

- `queryKeys.leads.*` (`all`, `list(params)`, `detail(id)`)
- `queryKeys.customers.*` (`all`, `list(params)`, `detail(id)`)
- `queryKeys.deals.*` (`all`, `list(params)`, `kanban`, `stages`, `detail(id)`)
- `queryKeys.activities.*` (`all`, `list(params)`, `calendar`, `detail(id)`)
- `queryKeys.quotations.*` (`all`, `list(params)`, `products`, `detail(id)`)
- `queryKeys.salesTargets.*` (`all`, `list(params)`, `detail(id)`)
- `queryKeys.teams.*` (`all`, `users(params)`)
- `queryKeys.organization.current`
- `queryKeys.analytics.*` (`all`, `dashboard`, `revenueTrends`, `repPerformance`, `leadSources`)
- `queryKeys.notifications.all`
- `queryKeys.audit.*` (`all`, `list(params)`)

### Cross-Module Cache Invalidation Matrix

| Mutation | Invalidated Query Scopes |
| :--- | :--- |
| Lead Create / Update / Delete | `leads.all`, `analytics.all` |
| Lead Convert | `leads.all`, `customers.all`, `deals.all`, `analytics.all` |
| Customer Create / Update / Add Contact | `customers.all`, `customers.detail(id)`, `analytics.dashboard` |
| Deal Create / Update | `deals.all`, `analytics.all` |
| Deal Stage Move / Close | `deals.all`, `analytics.all`, `salesTargets.all` |
| Activity Create / Update / Delete | `activities.all`, `analytics.dashboard` |
| Quotation Create / Status Update | `quotations.all`, `quotations.detail(id)` |
| Sales Target Create / Update / Recalculate | `salesTargets.all` |
| User / Team Create / Update | `['users']`, `teams.all` |
| Organization Update | `organization.current` + `refreshUser()` |

---

## 3. Authentication, Token Rotation & Multi-Tenant Cache Isolation

- **In-Memory Access Token:** The JWT access token is stored strictly in memory inside [`api.ts`](file:///d:/2026/React/client/src/lib/api.ts) (`inMemoryAccessToken`) and is never written to `localStorage` or `sessionStorage`.
- **HTTP-Only Refresh Cookie:** Refresh tokens are managed via the server's `httpOnly` cookie sent automatically with `withCredentials: true`. Only a non-sensitive boolean session marker (`salesflow_authenticated = '1'`) is kept in `localStorage` to coordinate cross-tab logout and page-reload session restoration.
- **Single-Flight Refresh Queue:** `refreshAccessToken()` shares a single in-flight promise (`refreshPromise`) across concurrent `401` responses so Phase A refresh-token rotation never triggers `TOKEN_REUSE_DETECTED`.
- **Loop Prevention:** Auth endpoints (`/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/forgot-password`) are excluded from 401 refresh retries.
- **Tenant Isolation:** `queryClient.clear()` is invoked on `login()`, `logout()`, session expiration, and cross-tab `storage` logout events so cached tenant records are never exposed across organizations or users.
