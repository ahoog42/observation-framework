import Database from "better-sqlite3";
import { runMigrations, migrationStatus } from "../../src/lib/migrator";

describe("Migrator", () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(":memory:");
    db.pragma("foreign_keys = ON");
  });

  afterEach(() => {
    db.close();
  });

  it("should run all migrations without error", async () => {
    await runMigrations(db);
  });

  it("should create all expected pipeline tables", async () => {
    await runMigrations(db);

    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
      )
      .all() as Array<{ name: string }>;

    const tableNames = tables.map((t) => t.name);

    expect(tableNames).toContain("sources");
    expect(tableNames).toContain("source_entity_links");
    expect(tableNames).toContain("observations");
    expect(tableNames).toContain("analysis_tasks");
    expect(tableNames).toContain("analysis_runs");
    expect(tableNames).toContain("task_runs");
    expect(tableNames).toContain("umzug_migrations");
  });

  it("should report no pending migrations after full run", async () => {
    await runMigrations(db);
    const status = await migrationStatus(db);

    expect(status.pending).toHaveLength(0);
    expect(status.executed.length).toBeGreaterThan(0);
  });

  it("should be idempotent (running twice is safe)", async () => {
    await runMigrations(db);
    await runMigrations(db);

    const status = await migrationStatus(db);
    expect(status.pending).toHaveLength(0);
  });
});
