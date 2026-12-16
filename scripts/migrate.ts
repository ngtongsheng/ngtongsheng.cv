import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Pool } from "@neondatabase/serverless";

// Both Neon (WebSocket pool) and PGlite expose these two calls. `exec` runs a
// multi-statement string, which Postgres executes as one implicit transaction.
export interface MigrationTarget {
  exec(sql: string): Promise<void>;
  appliedNames(): Promise<string[]>;
}

const migrationFile = /^\d{4}_[a-z0-9_]+\.sql$/;

export const migrationsDirectory = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../db/migrations",
);

export async function applyMigrations(
  target: MigrationTarget,
  directory = migrationsDirectory,
): Promise<string[]> {
  await target.exec(
    "CREATE TABLE IF NOT EXISTS schema_migration (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const applied = new Set(await target.appliedNames());
  const files = (await readdir(directory)).filter((f) => migrationFile.test(f));
  const pending = files.sort().filter((f) => !applied.has(f));

  for (const file of pending) {
    const sql = await readFile(path.join(directory, file), "utf8");
    // The filename passed the pattern above, so it holds no quote characters.
    await target.exec(
      `${sql}\nINSERT INTO schema_migration (name) VALUES ('${file}');`,
    );
  }
  return pending;
}

async function main(): Promise<void> {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) {
    throw new Error("MIGRATION_DATABASE_URL is not set");
  }
  const pool = new Pool({ connectionString: url });
  try {
    const applied = await applyMigrations({
      exec: async (sql) => {
        await pool.query(sql);
      },
      appliedNames: async () => {
        const result = await pool.query<{ name: string }>(
          "SELECT name FROM schema_migration",
        );
        return result.rows.map((row) => row.name);
      },
    });
    console.log(
      applied.length
        ? `Applied: ${applied.join(", ")}`
        : "No pending migrations",
    );
  } finally {
    await pool.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
