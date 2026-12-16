import { PGlite } from "@electric-sql/pglite";
import { applyMigrations } from "../../scripts/migrate";
import type { Database, Row } from "./database";

export interface TestDatabase {
  db: Database;
  pglite: PGlite;
}

// In-process Postgres with the real migrations applied. Test-only: never import from app code.
export async function createTestDatabase(): Promise<TestDatabase> {
  const pglite = new PGlite();
  await applyMigrations({
    exec: async (sql) => {
      await pglite.exec(sql);
    },
    appliedNames: async () => {
      const result = await pglite.query<{ name: string }>(
        "SELECT name FROM schema_migration",
      );
      return result.rows.map((row) => row.name);
    },
  });
  const db: Database = {
    query: async <T extends Row>(
      text: string,
      params: readonly unknown[] = [],
    ) => (await pglite.query<T>(text, [...params])).rows,
  };
  return { db, pglite };
}
