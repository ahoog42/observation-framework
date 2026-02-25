export const ANALYSIS_METHODS = ["llm", "function"] as const;
export type AnalysisMethod = (typeof ANALYSIS_METHODS)[number];

export interface AnalysisTask {
  id: string;
  name: string;
  entity_type: string;
  description: string | null;
  analysis_method: AnalysisMethod;
  created_at: string;
  updated_at: string;
}

export interface AnalysisRun {
  id: string;
  analysis_task_id: string;
  task_run_id: string | null;
  source_id: string | null;
  entity_type: string | null;
  entity_id: string | null;
  status: "pending" | "processing" | "completed" | "failed";
  prompt_version: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  estimated_cost_usd: number | null;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}
