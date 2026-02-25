import Database from "better-sqlite3";
import { Umzug } from "umzug";
import * as path from "path";

export interface MigrationContext {
  db: Database.Database;
}

export function createMigrator(db: Database.Database): Umzug<MigrationContext> {
  const migrationsPath = path.resolve(__dirname, "../../migrations");

  return new Umzug({
    migrations: {
      glob: ["*.{ts,js}", { cwd: migrationsPath }],
      resolve: ({ name, path: migrationPath }) => {
        if (!migrationPath) {
          throw new Error(`Migration path not found for ${name}`);
        }
        const migration = require(migrationPath);
        return {
          name,
          up: async () => migration.up({ db }),
          down: async () => migration.down({ db }),
        };
      },
    },
    context: { db },
    storage: {
      async executed() {
        db.exec(`
          CREATE TABLE IF NOT EXISTS umzug_migrations (
            name TEXT PRIMARY KEY,
            executed_at TEXT NOT NULL DEFAULT (datetime('now'))
          )
        `);
        const rows = db
          .prepare("SELECT name FROM umzug_migrations ORDER BY name")
          .all() as Array<{ name: string }>;
        return rows.map((r) => r.name);
      },
      async logMigration({ name }) {
        db.prepare("INSERT INTO umzug_migrations (name) VALUES (?)").run(name);
      },
      async unlogMigration({ name }) {
        db.prepare("DELETE FROM umzug_migrations WHERE name = ?").run(name);
      },
    },
    logger: console,
  });
}

export async function runMigrations(db: Database.Database): Promise<void> {
  const migrator = createMigrator(db);
  await migrator.up();
}

export async function migrationStatus(
  db: Database.Database
): Promise<{ pending: string[]; executed: string[] }> {
  const migrator = createMigrator(db);
  const pending = await migrator.pending();
  const executed = await migrator.executed();
  return {
    pending: pending.map((m) => m.name),
    executed: executed.map((m) => m.name),
  };
}

export async function revertLastMigration(
  db: Database.Database
): Promise<void> {
  const migrator = createMigrator(db);
  await migrator.down();
}
