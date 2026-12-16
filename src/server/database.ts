import "server-only";
import { neon } from "@neondatabase/serverless";
import { getEnv } from "@/config/env";

export type Row = Record<string, unknown>;

// Parameterised SQL only: text uses $1, $2 placeholders and values go in params.
// Callers state the row shape they select; it is not validated at runtime.
export interface Database {
  query<T extends Row = Row>(
    text: string,
    params?: readonly unknown[],
  ): Promise<T[]>;
}

export function createNeonDatabase(url: string): Database {
  const sql = neon(url);
  return {
    query: async <T extends Row>(
      text: string,
      params: readonly unknown[] = [],
    ) => (await sql.query(text, [...params])) as T[],
  };
}

let runtimeDatabase: Database | undefined;

export function getDatabase(): Database {
  runtimeDatabase ??= createNeonDatabase(getEnv().DATABASE_URL);
  return runtimeDatabase;
}
