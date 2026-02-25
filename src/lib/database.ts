import Database from "better-sqlite3";
import * as fs from "fs";
import * as path from "path";

export interface DatabaseOptions {
  path: string;
  readonly?: boolean;
}

export function openDatabase(options: DatabaseOptions): Database.Database {
  const dir = path.dirname(options.path);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(options.path, {
    readonly: options.readonly ?? false,
  });

  if (!options.readonly) {
    db.pragma("journal_mode = WAL");
  }
  db.pragma("foreign_keys = ON");

  return db;
}

export async function backupDatabase(
  db: Database.Database,
  outputPath: string
): Promise<void> {
  const dir = path.dirname(outputPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  await db.backup(outputPath);
}
