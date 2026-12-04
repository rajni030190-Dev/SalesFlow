import fs from 'fs';
import os from 'os';
import path from 'path';
import { execSync } from 'child_process';
import { PrismaClient } from '@prisma/client';

function extractModelNames(schemaPath: string): string[] {
  const content = fs.readFileSync(schemaPath, 'utf-8');
  const matches = [...content.matchAll(/^model\s+(\w+)\s+\{/gm)];
  return matches.map((m) => m[1]).sort();
}

async function verifySchemaParity(): Promise<void> {
  const prismaDir = path.resolve(__dirname, '../prisma');
  const sqliteSchema = path.join(prismaDir, 'schema.prisma');
  const pgSchema = path.join(prismaDir, 'schema.postgresql.prisma');

  const sqliteModels = extractModelNames(sqliteSchema);
  const pgModels = extractModelNames(pgSchema);

  const missingInPg = sqliteModels.filter((m) => !pgModels.includes(m));
  const missingInSqlite = pgModels.filter((m) => !sqliteModels.includes(m));

  if (missingInPg.length > 0 || missingInSqlite.length > 0) {
    throw new Error(
      `Schema drift detected! Missing in PostgreSQL: [${missingInPg.join(', ')}], Missing in SQLite: [${missingInSqlite.join(', ')}]`
    );
  }

  console.log(`✓ Schema parity verified (${sqliteModels.length} models match across SQLite and PostgreSQL).`);

  execSync('npx prisma validate --schema=prisma/schema.prisma', {
    cwd: path.resolve(__dirname, '..'),
    stdio: 'pipe',
  });
  execSync('npx prisma validate --schema=prisma/schema.postgresql.prisma', {
    cwd: path.resolve(__dirname, '..'),
    env: {
      ...process.env,
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/salesflow',
    },
    stdio: 'pipe',
  });
  console.log('✓ Both Prisma schemas passed `prisma validate`.');
}

async function verifyLocalBackupAndRestore(): Promise<void> {
  const dbPath = path.resolve(__dirname, '../prisma/dev.db');
  if (!fs.existsSync(dbPath)) {
    console.log('! Skipping local SQLite restore verification (prisma/dev.db not found).');
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'salesflow-backup-verify-'));
  const backupCopy = path.join(tmpDir, 'backup.db');

  try {
    fs.copyFileSync(dbPath, backupCopy);
    const scratchPrisma = new PrismaClient({
      datasources: { db: { url: `file:${backupCopy}` } },
    });

    try {
      const integrity = await scratchPrisma.$queryRawUnsafe<Array<{ integrity_check: string }>>(
        'PRAGMA integrity_check'
      );
      if (integrity?.[0]?.integrity_check !== 'ok') {
        throw new Error(`SQLite integrity check failed: ${JSON.stringify(integrity)}`);
      }
      const orgCount = await scratchPrisma.organization.count();
      const userCount = await scratchPrisma.user.count();
      console.log(
        `✓ Scratch backup restore verified (integrity_check=ok, organizations=${orgCount}, users=${userCount}).`
      );
    } finally {
      await scratchPrisma.$disconnect();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  await verifySchemaParity();
  await verifyLocalBackupAndRestore();
}

main().catch((err) => {
  console.error('Database safety verification failed:', err);
  process.exit(1);
});
