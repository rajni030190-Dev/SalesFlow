# SalesFlow – Database Architecture Specification

**Project:** SalesFlow – Sales & Customer Management Platform  
**Location:** `D:\2026\React`  
**Database Engines:**
- **Development & Local Testing:** SQLite (Prisma Provider: `sqlite`, File: `server/prisma/dev.db`)
- **Production Staging & Live:** PostgreSQL (Prisma Provider: `postgresql`, Schema: `schema.postgresql.prisma`)

---

## 1. Multi-Tenant Relational Topology

SalesFlow uses a **shared-database, isolated-schema/tenant-scoped** multi-tenant relational architecture. Every business record is partitioned by `organizationId`.

### Core Entity Relationships
```
Organization (1) ──< User (N)
             ├──< Team (N)
             ├──< Lead (N)
             ├──< Customer (N) ──< Contact (N)
             │                 ├──< Deal (N) ──< Quotation (N) ──< QuotationItem (N)
             │                 └──< Activity (N)
             ├──< Product (N)
             └──< SalesTarget (N)
```

1. **Organization (Tenancy Root):**
   - Cascades deletion to all organization child records upon tenant termination.
   - Unique constraint: `slug`.
2. **User & Authentication:**
   - Belongs to an `Organization`. May optionally belong to a `Team`.
   - Relationships: `assignedLeads`, `ownedCustomers`, `ownedDeals`, `managedTeams`, `refreshTokens`.
   - Unique constraints: `email`, `RefreshToken.tokenHash`.
3. **Leads:**
   - References `Organization` and optional `assignedUser` (`onDelete: SetNull`).
   - Tracked conversion attributes: `convertedCustomerId`, `convertedDealId`, `convertedAt`.
4. **Customers & Contacts:**
   - 1 Customer to N Contacts.
   - Primary contact identified by `isPrimary: Boolean`.
   - Deletion: `deletedAt: DateTime?` (Soft delete pattern preserves historical deal and quotation audit trail).
5. **Sales Pipeline (Deals):**
   - Relates to `Customer` (`onDelete: Cascade`), `DealStage` (`onDelete: Restrict`), and `Organization` (`onDelete: Cascade`).
   - Restrict on `DealStage` ensures stages cannot be deleted while containing active deals.
6. **Quotations & Catalog:**
   - Quotation numbers are sequentially assigned and uniquely scoped per organization (`QT-YYYY-XXXX`).
   - Quotation line items reference catalog `Product` with `onDelete: SetNull` to preserve line item history if catalog products are phased out.
7. **Sales Targets:**
   - Scoped by `Organization` and either a `userId` or `teamId`.
   - Tracks `revenueTarget`, `achievedRevenue`, `dealCountTarget`, and `achievedDeals`.

---

## 2. Indexing Strategy & Performance Optimization

To guarantee sub-50ms query latency under enterprise multitenancy, high-cardinality foreign keys and search filters utilize compound B-Tree indexes:

| Table | Index Columns | Purpose |
|---|---|---|
| `leads` | `[organizationId, status]` | Dashboard status counts, lead pipeline filtering |
| `leads` | `[organizationId, priority]` | Priority triage & lead assignment views |
| `leads` | `[organizationId, email]` | Fast duplicate detection on lead capture |
| `customers` | `[organizationId, companyName]` | Rapid customer search & duplicate company detection |
| `deals` | `[organizationId, stageId]` | Kanban board column queries and aggregation |
| `deals` | `[organizationId, customerId]` | Customer account detail deal tabs |
| `deals` | `[organizationId, closedAt]` | Monthly revenue trend calculations |
| `quotations` | `[organizationId, customerId]` | Customer quotation history |
| `quotations` | `[organizationId, status]` | Quotation status pipeline & expiration jobs |
| `activities` | `[organizationId, scheduledAt]` | Upcoming task alerts & calendar schedule queries |
| `activities` | `[organizationId, status]` | Overdue task filtering |
| `activities` | `[organizationId, userId]` | Sales representative daily agenda views |
| `sales_targets` | `[organizationId, userId]` | Individual quota tracking |
| `sales_targets` | `[organizationId, teamId]` | Team-wide quota aggregation |
| `products` | `[organizationId, sku]` | Unique constraint & fast catalog pricing lookup |
