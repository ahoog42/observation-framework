export const DECISION_STATUSES = ["pending", "accepted", "rejected"] as const;
export type DecisionStatus = (typeof DECISION_STATUSES)[number];

export interface FieldObservation {
  reasoning: string;
  snippet?: string;
  confidence: number;
}

export interface Observation {
  id: string;
  entity_type: string;
  entity_id: string;
  field_path: string;
  record_data: string;
  field_observations: string | null;
  observed_at: string | null;
  document_date: string | null;
  source_id: string;
  analysis_run_id: string | null;
  confidence: number | null;
  decision_status: DecisionStatus;
  created_at: string;
}

export interface ObservationUpsert {
  id?: string;
  entity_type: string;
  entity_id: string;
  field_path: string;
  record_data: string;
  field_observations?: string | null;
  observed_at?: string | null;
  document_date?: string | null;
  source_id: string;
  analysis_run_id?: string | null;
  confidence?: number | null;
  decision_status?: DecisionStatus;
}
