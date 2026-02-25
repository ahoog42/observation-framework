import type Database from "better-sqlite3";
import { AnalysisRun } from "../../types/analysis";

export class AnalysisRunRepository {
  constructor(private db: Database.Database) {}

  findById(id: string): AnalysisRun | null {
    return (
      (this.db
        .prepare("SELECT * FROM analysis_runs WHERE id = ?")
        .get(id) as AnalysisRun) ?? null
    );
  }
}
