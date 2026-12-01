# SalesFlow – Frontend Accessibility Report (WCAG 2.1 AA Alignment)

**Target:** Practical WCAG 2.1 AA compliance across navigation, forms, dialogs, tables, and interactive controls.

---

## 1. Accessibility Improvements Implemented

### Landmarks & Skip Navigation
- Added a keyboard-accessible **Skip to main content** link (`#main-content`) in [`AppShell.tsx`](file:///d:/2026/React/client/src/components/layout/AppShell.tsx).
- Marked `<main id="main-content" tabIndex={-1}>`, `<aside aria-label="Sidebar">`, `<nav aria-label="Main navigation">`, and `<form role="search">` landmarks.

### Dialogs & Focus Management
- Upgraded [`Modal.tsx`](file:///d:/2026/React/client/src/components/ui/Modal.tsx) with:
  - `role="dialog"` and `aria-modal="true"`
  - `aria-labelledby` and `aria-describedby` linked via `useId()`
  - `aria-label="Close modal"` on the close icon button
  - Automatic initial focus inside the dialog, `Tab` / `Shift+Tab` focus trapping, `Escape` dismissal, and focus restoration to the triggering element on close.

### Forms, Labels & Error Announcements
- [`Input.tsx`](file:///d:/2026/React/client/src/components/ui/Input.tsx), [`Select.tsx`](file:///d:/2026/React/client/src/components/ui/Select.tsx), [`Textarea.tsx`](file:///d:/2026/React/client/src/components/ui/Textarea.tsx), and [`DatePicker.tsx`](file:///d:/2026/React/client/src/components/ui/DatePicker.tsx):
  - Guaranteed unique `id` via `useId()` fallback so `<label htmlFor>` always binds to its control.
  - Added `aria-invalid="true"` when validation errors are present.
  - Linked error messages (`role="alert"`) and helper text via `aria-describedby`.
  - Replaced raw `<select>` and `<textarea>` elements in `LeadsPage`, `PipelinePage`, `QuotationsPage`, and `SalesTargetsPage` with shared accessible components.

### Data Tables, Pagination & Kanban Accessibility
- [`DataTable.tsx`](file:///d:/2026/React/client/src/components/ui/DataTable.tsx): Added `scope="col"` to column headers, `aria-label` on tables, and keyboard activation (`tabIndex={0}`, `Enter`/`Space`) for clickable rows.
- [`Pagination.tsx`](file:///d:/2026/React/client/src/components/ui/Pagination.tsx): Added `aria-label="Pagination Navigation"`, `aria-current="page"`, and explicit `aria-label="Page N"` buttons.
- [`PipelinePage.tsx`](file:///d:/2026/React/client/src/pages/pipeline/PipelinePage.tsx): Added an accessible `<select>` stage selector on every deal card so users who cannot use mouse drag-and-drop (keyboard-only or mobile users) can move deals across pipeline stages.
- [`SalesTargetsPage.tsx`](file:///d:/2026/React/client/src/pages/targets/SalesTargetsPage.tsx): Added `role="progressbar"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, and `aria-label` to quota progress bars.

### Notifications, Dropdowns & Contrast
- [`Header.tsx`](file:///d:/2026/React/client/src/components/layout/Header.tsx): Added `aria-expanded`, `aria-haspopup="true"`, unread count announcement in `aria-label`, Escape key and outside-click dismissal.
- [`Dropdown.tsx`](file:///d:/2026/React/client/src/components/ui/Dropdown.tsx): Added `aria-haspopup="menu"`, `aria-expanded`, `role="menu"`, and `role="menuitem"`.
- [`ToastContext.tsx`](file:///d:/2026/React/client/src/context/ToastContext.tsx): Uses `aria-live="polite"` container with `role="alert"` for error toasts and `role="status"` for informational/success toasts.
- [`Sidebar.tsx`](file:///d:/2026/React/client/src/components/layout/Sidebar.tsx): Upgraded inactive navigation link color from `text-slate-400` to `text-slate-300` on `bg-slate-900` for stronger contrast, and added visible `focus:ring-2` indicators.
