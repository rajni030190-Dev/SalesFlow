# SalesFlow – Component Design System

**Location:** `D:\2026\React\client\src\components`  
**Styling Engine:** Tailwind CSS v3.4 (`Plus Jakarta Sans`, Indigo/Slate semantic palette)

---

## 1. Design Tokens & Visual Language

- **Primary Brand Accent:** `indigo-600` (`#4f46e5`) with hover `indigo-700` and focus ring `focus:ring-indigo-500`.
- **Surface Hierarchy:** App canvas `bg-slate-50`, cards/tables `bg-white` with `border-slate-200/80` and `rounded-xl`/`rounded-2xl`, dark navigation rail `bg-slate-900`.
- **Semantic Status Palette:**
  - Success: `emerald-50` / `emerald-700` / `emerald-200`
  - Warning: `amber-50` / `amber-700` / `amber-200`
  - Danger: `rose-50` / `rose-700` / `rose-200`
  - Info: `sky-50` / `sky-700` / `sky-200`
  - Neutral: `slate-100` / `slate-700` / `slate-200`

---

## 2. Shared UI Components Catalog

| Component | File | Key Props & Capabilities |
| :--- | :--- | :--- |
| `Button` | [`Button.tsx`](file:///d:/2026/React/client/src/components/ui/Button.tsx) | Variants (`primary`, `secondary`, `outline`, `danger`, `ghost`), sizes (`sm`, `md`, `lg`), `isLoading` spinner + automatic disable, `leftIcon`, `rightIcon`. |
| `Input` | [`Input.tsx`](file:///d:/2026/React/client/src/components/ui/Input.tsx) | `forwardRef` for RHF, `useId()` label association, `required` marker, `aria-invalid`, `aria-describedby`, `leftIcon`, `rightElement`, `error`, `helperText`. |
| `Select` | [`Select.tsx`](file:///d:/2026/React/client/src/components/ui/Select.tsx) | `forwardRef` for RHF, `useId()` label association, `placeholder`, `options`, `aria-invalid`, accessible error alert. |
| `Textarea` | [`Textarea.tsx`](file:///d:/2026/React/client/src/components/ui/Textarea.tsx) | `forwardRef` for RHF, `useId()` label association, `aria-invalid`, `error`, `helperText`. |
| `DatePicker` | [`DatePicker.tsx`](file:///d:/2026/React/client/src/components/ui/DatePicker.tsx) | Reusable wrapper over `Input` supporting `mode="date" \| "datetime-local"` with calendar icon. |
| `Modal` | [`Modal.tsx`](file:///d:/2026/React/client/src/components/ui/Modal.tsx) | `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`, Escape key close, Tab focus trap, focus restoration on close, responsive `maxWidth`. |
| `ConfirmDialog` | [`ConfirmDialog.tsx`](file:///d:/2026/React/client/src/components/ui/ConfirmDialog.tsx) | Confirmation modal for destructive/critical actions (`danger`, `warning`, `primary`), loading state. |
| `Dropdown` | [`Dropdown.tsx`](file:///d:/2026/React/client/src/components/ui/Dropdown.tsx) | Menu trigger (`aria-haspopup="menu"`, `aria-expanded`), Escape & outside-click dismissal, item variants. |
| `DataTable` | [`DataTable.tsx`](file:///d:/2026/React/client/src/components/ui/DataTable.tsx) | Generic `DataTable<T>`, `TableSkeleton` loading, `ErrorState` with retry, `EmptyState`, `scope="col"` headers, keyboard-activatable rows (`Enter`/`Space`). |
| `Pagination` | [`Pagination.tsx`](file:///d:/2026/React/client/src/components/ui/Pagination.tsx) | Range summary (`Showing X to Y of Z`), ellipsis page windowing, `aria-current="page"`, disabled boundary controls. |
| `SearchFilterBar` | [`SearchFilterBar.tsx`](file:///d:/2026/React/client/src/components/ui/SearchFilterBar.tsx) | `role="search"`, `sr-only` accessible labels, dynamic select filters, active filter reset button. |
| `Badge` | [`Badge.tsx`](file:///d:/2026/React/client/src/components/ui/Badge.tsx) | Status pill badges across 6 semantic variants and `sm`/`md` sizes. |
| `StatCard` | [`StatCard.tsx`](file:///d:/2026/React/client/src/components/ui/StatCard.tsx) | KPI summary card with icon badge, value, subtitle, and positive/negative MoM trend indicator. |
| `Skeleton` | [`Skeleton.tsx`](file:///d:/2026/React/client/src/components/ui/Skeleton.tsx) | `Skeleton`, `TableSkeleton`, and `CardSkeleton` loading placeholders. |
| `EmptyState` | [`EmptyState.tsx`](file:///d:/2026/React/client/src/components/ui/EmptyState.tsx) | Dashed empty state card with icon, title, description, and optional primary CTA. |
| `ErrorState` | [`ErrorState.tsx`](file:///d:/2026/React/client/src/components/ui/ErrorState.tsx) | Full-panel and `compact` inline error alerts (`role="alert"`) with Retry action. |
| `ErrorBoundary` | [`ErrorBoundary.tsx`](file:///d:/2026/React/client/src/components/ui/ErrorBoundary.tsx) | React class error boundary catching unexpected render failures without exposing stack traces. |

---

## 3. Layout & Navigation Components

- [`AppShell.tsx`](file:///d:/2026/React/client/src/components/layout/AppShell.tsx): Provides the skip-to-content link, fixed desktop / slide-over mobile `Sidebar`, sticky `Header`, and `<main id="main-content">` wrapped in `<ErrorBoundary>`.
- [`Sidebar.tsx`](file:///d:/2026/React/client/src/components/layout/Sidebar.tsx): Renders role-filtered `<NavLink>` items, Escape-to-close on mobile, user initials badge, and sign-out action.
- [`Header.tsx`](file:///d:/2026/React/client/src/components/layout/Header.tsx): Displays mobile sidebar toggle (`aria-expanded`), active tenant organization badge, and TanStack Query-backed notifications popover.
