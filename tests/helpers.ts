import Database from "better-sqlite3";
import { runMigrations } from "../src/lib/migrator";

export async function createTestDatabase(): Promise<Database.Database> {
  const db = new Database(":memory:");
  // WAL mode is not supported on :memory: databases (SQLite silently ignores it)
  db.pragma("foreign_keys = ON");
  await runMigrations(db);
  return db;
}
