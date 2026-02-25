import type Database from "better-sqlite3";
import { randomUUID } from "crypto";
import { Source, SourceInsert } from "../../types/source";

export class SourceRepository {
  constructor(private db: Database.Database) {}

  /**
   * Insert or update a source. Idempotent on (source_type, external_id).
   *
   * Notes:
   * - ON CONFLICT only fires when external_id is non-null (SQL NULL != NULL),
   *   so sources without external_id always insert a new row.
   * - COALESCE prevents overwriting existing values with NULL — this is
   *   intentional append-only enrichment. To clear a field, update directly.
   */
  create(input: SourceInsert): Source {
    const id = input.id ?? randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO sources (id, source_type, external_id, document_date, raw_uri, content_hash, meta_json)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (source_type, external_id) DO UPDATE SET
        document_date = COALESCE(excluded.document_date, sources.document_date),
        raw_uri = COALESCE(excluded.raw_uri, sources.raw_uri),
        content_hash = COALESCE(excluded.content_hash, sources.content_hash),
        meta_json = COALESCE(excluded.meta_json, sources.meta_json)
    `);
    stmt.run(
      id,
      input.source_type,
      input.external_id ?? null,
      input.document_date ?? null,
      input.raw_uri ?? null,
      input.content_hash ?? null,
      input.meta_json ?? null
    );

    // Return the actual row (may be existing if conflict)
    if (input.external_id) {
      return this.findByExternalId(input.source_type, input.external_id)!;
    }
    return this.findById(id)!;
  }

  findById(id: string): Source | null {
    return (
      (this.db
        .prepare("SELECT * FROM sources WHERE id = ?")
        .get(id) as Source) ?? null
    );
  }

  findByExternalId(
    sourceType: string,
    externalId: string
  ): Source | null {
    return (
      (this.db
        .prepare(
          "SELECT * FROM sources WHERE source_type = ? AND external_id = ?"
        )
        .get(sourceType, externalId) as Source) ?? null
    );
  }

  findByContentHash(contentHash: string): Source | null {
    return (
      (this.db
        .prepare("SELECT * FROM sources WHERE content_hash = ?")
        .get(contentHash) as Source) ?? null
    );
  }
}
