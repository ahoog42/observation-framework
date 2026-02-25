import type Database from "better-sqlite3";
import { TaskRun } from "../../types/task-run";

export class TaskRunRepository {
  constructor(private db: Database.Database) {}

  findById(id: string): TaskRun | null {
    return (
      (this.db
        .prepare("SELECT * FROM task_runs WHERE id = ?")
        .get(id) as TaskRun) ?? null
    );
  }
}
