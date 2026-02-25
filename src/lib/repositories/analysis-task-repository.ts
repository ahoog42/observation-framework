import type Database from "better-sqlite3";
import { AnalysisTask } from "../../types/analysis";

export class AnalysisTaskRepository {
  constructor(private db: Database.Database) {}

  findById(id: string): AnalysisTask | null {
    return (
      (this.db
        .prepare("SELECT * FROM analysis_tasks WHERE id = ?")
        .get(id) as AnalysisTask) ?? null
    );
  }

  findByName(name: string): AnalysisTask | null {
    return (
      (this.db
        .prepare("SELECT * FROM analysis_tasks WHERE name = ?")
        .get(name) as AnalysisTask) ?? null
    );
  }
}
