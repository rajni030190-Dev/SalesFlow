# SalesFlow AI – Database Backup, Recovery & Migration Safety Guide

**Milestone:** G13 – Client Operations & Reliability  
**Budget:** ₹0 (Free-tier compatible: Render / Neon / Supabase PostgreSQL + GitHub Actions)

---

## 1. Current Production Database & Hosting Capabilities

- **Backend API:** Render Free Web Service (`salesflow-api`)
- **Production Database:** PostgreSQL (`schema.postgresql.prisma`)
- **Development/CI Database:** SQLite (`schema.prisma`, `file:./dev.db`)
- **Free-Tier Hosting Reality:**
  - Managed free-tier PostgreSQL providers (such as Render Free PostgreSQL) do **not** include automated point-in-time recovery (PITR) or long-term managed snapshots, and Render Free Postgres instances have a 30-day lifespan unless upgraded or hosted on a persistent free tier (e.g., Neon/Supabase).
  - Therefore, SalesFlow AI uses **logical `pg_dump` backups** via GitHub Actions (`.github/workflows/db-backup.yml`) and pre-migration manual snapshots.

---

## 2. Automated Backup Strategy (₹0)

- **Workflow:** `.github/workflows/db-backup.yml`
- **Schedule:** Daily at `02:00 UTC` (`cron: '0 2 * * *'`) + manual `workflow_dispatch`.
- **Tooling:** Standard PostgreSQL `pg_dump --format=custom --no-owner --no-acl`.
- **Activation:** Add `PROD_DATABASE_URL` as a GitHub Repository Secret (`Settings → Secrets and variables → Actions`). If `PROD_DATABASE_URL` is not configured, the workflow skips cleanly without failing.
- **Note:** Automated GitHub Actions backups are only operational once `PROD_DATABASE_URL` is configured in GitHub Secrets and a scheduled/manual run completes successfully.

---

## 3. Backup Retention & Secure Storage Policy

| Backup Type | Frequency | Retention | Storage Location |
| :--- | :--- | :--- | :--- |
| **Automated Daily Logical Dump** | Daily (`02:00 UTC`) | **14 days** | Private GitHub Actions Artifacts (access restricted to repo admins) |
| **Pre-Migration Snapshot** | Before any `db push` / `migrate` | **30 days** | Encrypted local archive (`gpg -c` / `openssl enc`) — **never committed to git** |

### Manual Encrypted Backup Command
```bash
pg_dump "$PROD_DATABASE_URL" --format=custom --no-owner --no-acl -f salesflow_backup_$(date +%Y%m%d).dump
gpg --symmetric --cipher-algo AES256 salesflow_backup_$(date +%Y%m%d).dump
rm salesflow_backup_$(date +%Y%m%d).dump
```

---

## 4. Recovery Procedure

> [!CAUTION]
> Always test restores against a **staging or local scratch database** first. Never overwrite production data without verifying the dump file integrity.

1. **Download / Decrypt Backup:**
   ```bash
   gpg --decrypt salesflow_backup_YYYYMMDD.dump.gpg > restore.dump
   ```
2. **Verify Dump Archive Contents (Non-Destructive):**
   ```bash
   pg_restore --list restore.dump | head -n 30
   ```
3. **Restore to Scratch Database First:**
   ```bash
   createdb salesflow_restore_test
   pg_restore --dbname="$SCRATCH_DATABASE_URL" --no-owner --no-acl restore.dump
   ```
4. **Verify Row Counts & Health:**
   - Check `Organization`, `User`, `Lead`, `Customer`, `Deal`, `Quotation` counts.
   - Point a local server to `SCRATCH_DATABASE_URL` and hit `GET /health/ready`.
5. **Production Restore (Emergency Only):**
   ```bash
   pg_restore --dbname="$PROD_DATABASE_URL" --clean --if-exists --no-owner --no-acl restore.dump
   ```

---

## 5. Restore Verification & Migration Safety Checks

Run the automated safety verification script locally or in CI:
```bash
npm --prefix server run db:verify
```

This script verifies:
1. Both `prisma/schema.prisma` and `prisma/schema.postgresql.prisma` parse cleanly and share identical model definitions (no schema drift).
2. Local SQLite database (`dev.db`) passes `PRAGMA integrity_check`.
3. A non-destructive copy-and-restore verification succeeds in an isolated temporary directory without modifying `dev.db` or production data.
