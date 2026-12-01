# SalesFlow CRM – Database Migration & Dual-Engine Strategy Guide
**Author:** SalesFlow Database Architecture Team  
**Version:** 1.0.0 (Phase B Production Readiness)  
**Status:** Approved & Implemented  

---

## 1. Executive Overview

SalesFlow CRM employs a dual-database architecture designed to provide zero-friction local development velocity while maintaining enterprise-grade ACID compliance, concurrency, and financial precision in production:

| Environment | Database Engine | Primary Drivers | Key Capabilities |
| :--- | :--- | :--- | :--- |
| **Development & CI** | **SQLite 3.x** | Zero-config, in-memory/file-based, portable (`dev.db`) | Fast test execution, local dev without Docker dependencies |
| **Staging & Production** | **PostgreSQL 15+** | Managed cloud RDS/Aurora/AlloyDB, horizontal read replicas | Native `DECIMAL(12,2)`, row-level locking, JSONB indexing, high concurrency |

To prevent schema drift and behavioral discrepancies between SQLite and PostgreSQL, SalesFlow enforces:
1. **Parallel Prisma Schemas:** `prisma/schema.prisma` (SQLite) and `prisma/schema.postgresql.prisma` (PostgreSQL).
2. **Unified Data Mapping Layer:** Abstraction of currency math via `money.ts` using `Prisma.Decimal` (precision 20, `ROUND_HALF_UP`).
3. **Compound B-Tree Index Alignment:** Mirrored multi-column indices for tenant isolation across both schemas.

---

## 2. Dual-Engine Schema Mapping

### 2.1 Numeric & Financial Data Types
- **SQLite:** Native SQLite does not have an arbitrary precision fixed-point numeric type; it stores numeric values as `Float` or integer cents. SalesFlow handles financial fields as `Float` at the SQLite schema level, but performs all arithmetic calculations using `Prisma.Decimal` in Node.js before saving.
- **PostgreSQL:** Uses native `Decimal @db.Decimal(12, 2)` for currency values, guaranteeing exact representation up to \$9,999,999,999.99 with no floating-point rounding errors.

### 2.2 Date and Timestamp Precision
- Both engines store ISO-8601 UTC timestamps via `DateTime @default(now())` and `DateTime @updatedAt`.
- Soft deletion is unified via `deletedAt DateTime?`.

### 2.3 Foreign Keys and Referential Actions
- All tenant foreign keys (`organizationId`, `userId`, `customerId`, `dealId`, `leadId`, `stageId`) are mapped with explicit `onDelete: Cascade` or `onDelete: SetNull` rules where appropriate.
- Cross-tenant integrity pre-validation occurs at the controller service layer before Prisma commits transactions.

---

## 3. Step-by-Step Production Migration to PostgreSQL

Follow this checklist when provisioning a new staging or production environment on PostgreSQL:

### Step 1: Provision Managed PostgreSQL Instance
Ensure your PostgreSQL instance is running version 15 or higher with UTF-8 encoding:
```sql
CREATE DATABASE salesflow WITH ENCODING 'UTF8' LC_COLLATE = 'en_US.UTF-8' LC_CTYPE = 'en_US.UTF-8';
```

### Step 2: Configure Environment Variables
Set the connection string in your production environment (AWS Secrets Manager, Doppler, or `.env`):
```env
NODE_ENV=production
DATABASE_URL="postgresql://salesflow_user:SecurePassword2026!@postgres-primary.internal:5432/salesflow?schema=public&sslmode=require&connection_limit=50&pool_timeout=30"
```

### Step 3: Switch Active Prisma Schema
SalesFlow provides a dedicated npm script to switch between SQLite and PostgreSQL:
```bash
# In the server directory:
# Generate Prisma Client against PostgreSQL schema:
npx prisma generate --schema=prisma/schema.postgresql.prisma

# Deploy migrations to production database:
npx prisma migrate deploy --schema=prisma/schema.postgresql.prisma
```

### Step 4: Validate Production Schema & Constraints
Run Prisma db validation to ensure all compound indices and foreign keys are active:
```bash
npx prisma validate --schema=prisma/schema.postgresql.prisma
```

### Step 5: Execute Initial Seed (First Deployment Only)
Populate standard system roles, permissions, deal stages, and default organizations:
```bash
npm run db:seed
```

---

## 4. Connection Pooling & High-Availability Guidelines

In production, SalesFlow servers operate as stateless containers behind an Application Load Balancer. Follow these connection pooling rules:

1. **PgBouncer / AWS RDS Proxy:**
   - Place a connection pooler in front of PostgreSQL configured in `transaction` pooling mode.
   - Set server query parameters: `?pgbouncer=true&connection_limit=20`.
2. **Prisma Connection Limits:**
   - Configure Prisma Client max connections based on instance vCPUs:
     $$\text{Max Pool Connections} = (\text{CPU Cores} \times 2) + 1$$
3. **Prepared Statements Caution:**
   - When using PgBouncer in transaction pooling mode, append `&statement_cache_size=0` to `DATABASE_URL` to prevent prepared statement collisions.

---

## 5. Rollback & Disaster Recovery Procedures

1. **Automated Daily Backups:** Configure WAL (Write-Ahead Logging) archiving with point-in-time recovery (PITR) up to 35 days.
2. **Schema Rollback:**
   ```bash
   # Revert to previous migration:
   npx prisma migrate resolve --rolled-back <MIGRATION_NAME>
   ```
3. **Data Integrity Check Script:**
   SalesFlow includes automated verification queries to detect orphan records or unassigned tenant resources:
   ```bash
   npm test -- src/__tests__/database_hardening.test.ts
   ```
