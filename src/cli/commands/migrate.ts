import { Command } from "commander";
import { openDatabase, backupDatabase } from "../../lib/database";
import {
  runMigrations,
  migrationStatus,
  revertLastMigration,
} from "../../lib/migrator";
import { loadConfig } from "../../lib/config";
import * as path from "path";
import * as fs from "fs";

export const migrateCommand = new Command("migrate")
  .description("Run pending database migrations")
  .action(async () => {
    const config = loadConfig();
    const dbExists = fs.existsSync(config.databasePath);
    const db = openDatabase({ path: config.databasePath });

    try {
      // Auto-backup before migration if DB already existed
      if (dbExists) {
        const backupDir = path.join(path.dirname(config.databasePath), "backups");
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
        const backupPath = path.join(backupDir, `pre-migrate-${timestamp}.db`);
        console.log(`Backing up database to ${backupPath}...`);
        await backupDatabase(db, backupPath);
      }

      console.log("Running migrations...");
      await runMigrations(db);
      console.log("Migrations complete.");
    } catch (error) {
      console.error("Migration failed:", error instanceof Error ? error.message : error);
      process.exit(1);
    } finally {
      db.close();
    }
  });

migrateCommand
  .command("status")
  .description("Show migration status")
  .action(async () => {
    const config = loadConfig();
    const db = openDatabase({ path: config.databasePath });

    try {
      const status = await migrationStatus(db);
      console.log(`\nExecuted migrations (${status.executed.length}):`);
      for (const name of status.executed) {
        console.log(`  ✓ ${name}`);
      }
      console.log(`\nPending migrations (${status.pending.length}):`);
      for (const name of status.pending) {
        console.log(`  ○ ${name}`);
      }
      console.log();
    } catch (error) {
      console.error("Failed to get migration status:", error instanceof Error ? error.message : error);
      process.exit(1);
    } finally {
      db.close();
    }
  });

migrateCommand
  .command("down")
  .description("Revert the last migration (dev only)")
  .action(async () => {
    const config = loadConfig();
    const db = openDatabase({ path: config.databasePath });

    try {
      console.log("Reverting last migration...");
      await revertLastMigration(db);
      console.log("Revert complete.");
    } catch (error) {
      console.error("Migration revert failed:", error instanceof Error ? error.message : error);
      process.exit(1);
    } finally {
      db.close();
    }
  });
