import { DatabaseSync } from "node:sqlite";
import { drizzle, type SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy";
import * as schema from "./schema";
import { schemaSql } from "./sql";

export type AppDb = SqliteRemoteDatabase<typeof schema>;

export function openDatabase(file: string) {
  const sqlite = new DatabaseSync(file);
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec("PRAGMA journal_mode = WAL");
  sqlite.exec(schemaSql);

  const db = drizzle<typeof schema>(
    async (query, params, method) => {
      const stmt = sqlite.prepare(query);
      const bind = (params ?? []).map((value) => (value === undefined ? null : value));
      if (method === "run") {
        stmt.run(...bind);
        return { rows: [] };
      }
      // Joins repeat column names (complexes.name, developers.name, districts.name).
      // Object rows keep only the last duplicate, so every name became the district.
      stmt.setReturnArrays(true);
      if (method === "get") {
        const row = stmt.get(...bind) as unknown[] | undefined;
        return { rows: row };
      }
      const rows = stmt.all(...bind) as unknown[][];
      return { rows };
    },
    { schema },
  );

  return { sqlite, db };
}
