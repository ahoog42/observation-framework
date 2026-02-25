import { Command } from "commander";
import { openDatabase, backupDatabase } from "../../lib/database";
import { loadConfig } from "../../lib/config";
import * as path from "path";

export const dbCommand = new Command("db").description(
  "Database management commands"
);

dbCommand
  .command("backup")
  .description("Create a WAL-safe database backup")
  .option("-o, --output <path>", "Output path for backup file")
  .action(async (options: { output?: string }) => {
    const config = loadConfig();
    const db = openDatabase({ path: config.databasePath });

    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const outputPath =
        options.output ??
        path.join(
          path.dirname(config.databasePath),
          "backups",
          `backup-${timestamp}.db`
        );

      console.log(`Backing up to ${outputPath}...`);
      await backupDatabase(db, outputPath);
      console.log("Backup complete.");
    } catch (error) {
      console.error("Backup failed:", error instanceof Error ? error.message : error);
      process.exit(1);
    } finally {
      db.close();
    }
  });
