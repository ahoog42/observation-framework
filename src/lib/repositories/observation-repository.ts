import type Database from "better-sqlite3";
import { randomUUID } from "crypto";
import { Observation, ObservationUpsert } from "../../types/observation";

export class ObservationRepository {
  constructor(private db: Database.Database) {}

  upsert(input: ObservationUpsert): Observation {
    const id = input.id ?? randomUUID();
    this.db
      .prepare(
        `INSERT INTO observations (
          id, entity_type, entity_id, field_path, record_data, field_observations,
          observed_at, document_date, source_id, analysis_run_id, confidence, decision_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (source_id, entity_type, entity_id, field_path) DO UPDATE SET
          record_data = excluded.record_data,
          field_observations = excluded.field_observations,
          observed_at = excluded.observed_at,
          document_date = excluded.document_date,
          analysis_run_id = excluded.analysis_run_id,
          confidence = excluded.confidence,
          decision_status = excluded.decision_status`
      )
      .run(
        id,
        input.entity_type,
        input.entity_id,
        input.field_path,
        input.record_data,
        input.field_observations ?? null,
        input.observed_at ?? null,
        input.document_date ?? null,
        input.source_id,
        input.analysis_run_id ?? null,
        input.confidence ?? null,
        input.decision_status ?? "pending"
      );

    // Return the actual row (may have existing id on conflict)
    const row = this.db
      .prepare(
        `SELECT * FROM observations
         WHERE source_id = ? AND entity_type = ? AND entity_id = ? AND field_path = ?`
      )
      .get(
        input.source_id,
        input.entity_type,
        input.entity_id,
        input.field_path
      ) as Observation;
    return row;
  }

  findById(id: string): Observation | null {
    return (
      (this.db
        .prepare("SELECT * FROM observations WHERE id = ?")
        .get(id) as Observation) ?? null
    );
  }

  findByEntity(entityType: string, entityId: string): Observation[] {
    return this.db
      .prepare(
        "SELECT * FROM observations WHERE entity_type = ? AND entity_id = ? ORDER BY created_at"
      )
      .all(entityType, entityId) as Observation[];
  }
}
