# SalesFlow – Sales & Customer Management Platform

A modern, production-grade, multi-tenant Sales and Customer Relationship Management (CRM) platform engineered with React, TypeScript, Node.js, Express, and Prisma ORM.

---

## 1. System Overview & Key Capabilities

- **Multi-Tenant Architecture**: Strict organization-level data isolation. Every query is scoped to the tenant context.
- **Role-Based Access Control (RBAC)**: Backend-enforced permissions across 4 distinct user tiers:
  - **Super Admin**: Global organization provisioning and cross-tenant platform telemetry.
  - **Company Admin**: Full organization governance, user management, and financial reporting.
  - **Sales Manager**: Team management, quota allocation, and team deal reviews.
  - **Sales Executive**: Personal lead acquisition, customer profiles, and deal progression.
- **Dynamic Real-Time Dashboards**: Real database telemetry including conversion funnels, monthly revenue trends, rep leaderboards, and follow-up queues.
- **Lead Management**: Full lifecycle tracking, priority tiers, sources, and atomic 1-click conversion into Customer Accounts & Pipeline Deals.
- **Customer 360 Profiles**: Unified company records, verified contacts, and deal timelines.
- **Interactive Kanban Pipeline**: Drag-and-drop deal movement, stage value sums, and win/loss reason tracking.
- **Commercial Quotations Engine**: Product catalog integration with automated line-item calculations (subtotals, discounts, taxes, grand totals) and printable layout.
- **Activity Scheduler**: Unified follow-up calendar for calls, meetings, emails, and overdue reminders.
- **Compliance Audit Logs**: Tamper-evident logging of actor identities, network IPs, and state diffs.
- **Future AI / RAG Foundation**: Database schema and architecture prepared for `pgvector` similarity search without requiring core CRM schema modifications.

---

## 2. Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router v7, TanStack Query, React Hook Form, Zod, Recharts, Lucide React, Axios.
- **Backend**: Node.js, Express, TypeScript, Prisma ORM, JWT (Access + HTTP-Only Refresh rotation), bcryptjs, Zod validation, Express Rate Limit, Helmet.
- **Database**: PostgreSQL (Production) / SQLite (Zero-daemon local development & demonstration).
- **Testing**: Vitest, Supertest, React Testing Library, Playwright.

---

## 3. Demonstration Credentials

All demonstration accounts are pre-seeded with the password: `SalesFlow2026!`

| Role | Email | Scope |
| :--- | :--- | :--- |
| **Super Admin** | `superadmin@salesflow.com` | Global Platform & Organizations |
| **Company Admin** | `admin@apexsolutions.com` | Apex Global Technologies |
| **Sales Manager** | `manager@apexsolutions.com` | Enterprise Sales Team |
| **Sales Executive** | `alex.reed@apexsolutions.com` | Individual Rep Account |
| **Sales Executive** | `sophia.chen@apexsolutions.com` | Individual Rep Account |
| **Secondary Org Admin** | `admin@horizonlogistics.com` | Horizon Logistics (Isolated Tenant) |

*Tip: The login screen includes convenient one-click demo login buttons for each persona.*

---

## 4. Quick Start Guide

### Prerequisites
- Node.js >= 18.0.0
- npm >= 9.0.0

### Installation & Database Setup
```bash
# 1. Install dependencies for both server and client
npm --prefix server install
npm --prefix client install

# 2. Generate Prisma Client and push local schema
npm --prefix server run prisma:generate
npm --prefix server run prisma:push

# 3. Seed realistic demonstration data
npm run seed
```

### Running Locally
```bash
# Terminal 1: Run Backend API Server (Port 5000)
npm run dev:server

# Terminal 2: Run Frontend Client (Port 5173)
npm run dev:client
```
Access the application at `http://localhost:5173`.

---

## 5. Automated Tests & API Documentation

Run the backend integration & security suite and frontend unit/component suite:
```bash
npm test
```

Run Playwright end-to-end browser tests (Chromium):
```bash
npm --prefix client run test:e2e
```

Interactive OpenAPI / Swagger UI documentation is available locally at:
`http://localhost:5000/api/v1/docs`

### Live Deployment
- **Frontend (Cloudflare):** `https://salesflow.rajni030190.workers.dev`
- **Backend API (Render):** `https://salesflow-api-mohv.onrender.com`

---

## 6. Project Architecture

```
React/
├── client/                  # React 18 + Vite + Tailwind Frontend
│   ├── src/
│   │   ├── components/      # UI component library (Buttons, Badges, Modals, StatCards)
│   │   ├── context/         # AuthContext with auto-refresh interceptors
│   │   ├── pages/           # Dashboard, Leads, Customers, Pipeline, Quotations, Teams, Reports
│   │   └── routes/          # Role-based protected routes
│   └── vite.config.ts       # Dev server proxying /api to port 5000
│
├── server/                  # Node.js + Express + Prisma Backend
│   ├── prisma/
│   │   ├── schema.prisma    # Primary schema
│   │   ├── schema.postgresql.prisma # PostgreSQL production schema
│   │   └── seed.ts          # Demonstration data seeder
│   └── src/
│       ├── middleware/      # Authenticate, TenantContext, Authorize (RBAC), Validate (Zod)
│       ├── modules/         # Modular domain controllers & routes
│       └── __tests__/       # Vitest + Supertest integration tests
│
└── docs/                    # Technical & Future RAG documentation
```
