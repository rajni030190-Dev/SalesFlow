# SalesFlow CRM – Backend Architecture Specification
**Document:** Enterprise Backend Architecture & Systems Design  
**Version:** 1.0.0 (Phase C Production Architecture)  
**Status:** Approved & Verified by Vitest Test Suite  

---

## 1. Architectural Philosophy & Layered Separation of Concerns

SalesFlow CRM is structured as a modular, domain-driven enterprise backend built on Node.js, Express.js, TypeScript, and Prisma ORM. The architecture follows a strict layered topology ensuring predictable data flow, strict tenant isolation, and clear boundaries between transport, domain logic, and persistence:

```
[ HTTP Request (TLS) ]
         │
         ▼
[ Request Correlation & Logging Middleware ] ──► Injects X-Request-Id & starts high-resolution timer
         │
         ▼
[ Security & Transport Middlewares ] ──────────► Helmet, CORS, Rate Limiting, Body Parser (10MB limit)
         │
         ▼
[ Authentication & Tenant Isolation ] ────────► JWT Verification, Database Revocation Check, Tenant Context Injection
         │
         ▼
[ Centralized Zod Validation ] ──────────────► Body, Params & Query strict schemas
         │
         ▼
[ Domain Controllers ] ──────────────────────► HTTP mapping, request extraction, response formatting
         │
         ▼
[ Service & Persistence Layer ] ─────────────► Prisma ORM, ACID Transactions, Compound B-Tree Queries
         │
         ▼
[ Centralized Error Handling ] ──────────────► AppError hierarchy, Prisma error translation, sanitized responses
```

---

## 2. Directory Structure & Module Topology

```
server/src/
├── app.ts                  # Express application configuration, middleware pipeline & routing
├── index.ts                # Server bootstrap, HTTP listener, graceful shutdown handlers
├── config/
│   ├── db.ts               # Prisma Client singleton with connection lifecycle hooks
│   └── env.ts              # Strongly-typed environment variables via Zod
├── docs/
│   ├── openapi.json        # Complete OpenAPI 3.0.3 specification for all CRM modules
│   └── docs.routes.ts      # Swagger UI interactive HTML explorer & JSON endpoint
├── middleware/
│   ├── authenticate.ts     # JWT Bearer token authentication & token revocation check
│   ├── authorize.ts        # Role-Based Access Control (RBAC) guard middleware
│   ├── tenantContext.ts    # Multi-tenant isolation enforcement (req.organizationId)
│   ├── requestCorrelation.ts # X-Request-Id correlation & high-resolution performance logger
│   ├── validate.ts         # Centralized Zod validation for body, query, and params
│   └── errorHandler.ts     # Centralized error handler & Prisma exception translator
├── modules/                # Domain-driven feature modules
│   ├── auth/               # Login, refresh token rotation, session revocation, logout
│   ├── organizations/      # Organization settings, domain configuration, tenant management
│   ├── users/              # User management, RBAC assignments, team structures
│   ├── leads/              # Lead management, lifecycle transitions, atomic conversions
│   ├── customers/          # Customer company profiles & contact directory
│   ├── deals/              # Sales pipeline, kanban board, stage movements, deal closing
│   ├── activities/         # Follow-ups, calls, tasks, meetings, calendar views
│   ├── quotations/         # Products catalog, commercial quotations, banker's rounding
│   ├── salesTargets/       # Sales quotas, manager assignments, deal recalculation
│   ├── analytics/          # KPI dashboards, source distribution, revenue trends
│   ├── notifications/      # Real-time event notifications & read state management
│   └── audit/              # Security and business event audit logs
├── schemas/                # Centralized Zod schemas for request validation
│   ├── common.schema.ts    # UUID params, pagination, sorting & filter schemas
│   ├── auth.schema.ts      # Login and credentials schemas
│   ├── lead.schema.ts      # Lead creation, update, and conversion schemas
│   ├── customer.schema.ts  # Customer creation, update, and contact schemas
│   ├── deal.schema.ts      # Deal creation, update, stage change, and closing schemas
│   ├── quotation.schema.ts # Quotation items and status schemas
│   ├── activity.schema.ts  # Activity scheduling and update schemas
│   ├── salesTarget.schema.ts # Sales quota and timeframe schemas
│   └── user.schema.ts      # User provisioning, role update, and team schemas
└── utils/
    ├── errors.ts           # Typed AppError hierarchy (BadRequest, NotFound, Conflict, etc.)
    ├── response.ts         # Standardized API response formatters & pagination enricher
    ├── logger.ts           # Structured logging with sensitive data redaction
    ├── cache.ts            # Multi-tenant scoped in-memory LRU cache
    ├── money.ts            # Exact financial arithmetic with Prisma.Decimal
    ├── jwt.ts              # Cryptographic token signing and verification
    └── auditLogger.ts      # Audit event persistence helper
```

---

## 3. Dependency Decoupling & Clean Architecture Principles

1. **No Circular Dependencies:** Domain modules import only from shared configuration, middleware, schemas, and utilities. Modules never cross-import controller instances.
2. **Encapsulated Multi-Tenancy:** Controllers and database queries never trust tenant identifiers supplied by the client. The `organizationId` is exclusively derived from the verified JWT payload and attached to `req.organizationId` by `tenantContext` middleware.
3. **Stateless Scalability:** Authentication relies on short-lived JWT access tokens (15m) and database-backed refresh tokens with automatic rotation. No session state is held in server memory, allowing seamless horizontal scaling behind an Application Load Balancer.
4. **Graceful Shutdown & Connection Drain:** Server listens for `SIGINT` and `SIGTERM` signals, closes active HTTP listeners, permits ongoing requests up to 10 seconds to finish, and cleanly terminates database connections via `prisma.$disconnect()`.
