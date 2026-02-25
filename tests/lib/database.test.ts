import Database from "better-sqlite3";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { openDatabase, backupDatabase } from "../../src/lib/database";

describe("Database", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "obs-fw-test-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("should open database with WAL mode", () => {
    const dbPath = path.join(tmpDir, "test.db");
    const db = openDatabase({ path: dbPath });

    const walMode = db.pragma("journal_mode", { simple: true });
    expect(walMode).toBe("wal");

    db.close();
  });

  it("should open database with foreign keys enabled", () => {
    const dbPath = path.join(tmpDir, "test.db");
    const db = openDatabase({ path: dbPath });

    const fk = db.pragma("foreign_keys", { simple: true });
    expect(fk).toBe(1);

    db.close();
  });

  it("should create parent directories if they don't exist", () => {
    const dbPath = path.join(tmpDir, "nested", "deep", "test.db");
    const db = openDatabase({ path: dbPath });

    expect(fs.existsSync(dbPath)).toBe(true);

    db.close();
  });

  it("should produce a valid backup", async () => {
    const dbPath = path.join(tmpDir, "source.db");
    const backupPath = path.join(tmpDir, "backup.db");

    const db = openDatabase({ path: dbPath });
    db.exec("CREATE TABLE test_table (id INTEGER PRIMARY KEY, name TEXT)");
    db.prepare("INSERT INTO test_table (id, name) VALUES (?, ?)").run(
      1,
      "hello"
    );

    await backupDatabase(db, backupPath);
    db.close();

    expect(fs.existsSync(backupPath)).toBe(true);
    const backupDb = new Database(backupPath, { readonly: true });
    const row = backupDb
      .prepare("SELECT name FROM test_table WHERE id = 1")
      .get() as { name: string };
    expect(row.name).toBe("hello");
    backupDb.close();
  });
});
