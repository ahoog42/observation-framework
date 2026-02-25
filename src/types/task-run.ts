export const TASK_STATUSES = [
  "queued",
  "processing",
  "completed",
  "failed",
  "skipped",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface TaskRun {
  id: string;
  task_type: string;
  task_params: string | null;
  status: TaskStatus;
  error_message: string | null;
  queued_at: string;
  started_at: string | null;
  completed_at: string | null;
}
