import type Database from "better-sqlite3";

interface MigrationContext {
  db: Database.Database;
}

export function up({ db }: MigrationContext): void {
  db.exec(`
    CREATE TABLE sources (
      id TEXT PRIMARY KEY,
      source_type TEXT NOT NULL,
      external_id TEXT,
      document_date TEXT,
      raw_uri TEXT,
      content_hash TEXT,
      meta_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (source_type, external_id)
    );
    CREATE UNIQUE INDEX idx_sources_type_external_id_not_null
      ON sources(source_type, external_id) WHERE external_id IS NOT NULL;
    CREATE INDEX idx_sources_content_hash ON sources(content_hash);

    CREATE TABLE source_entity_links (
      id TEXT PRIMARY KEY,
      source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (source_id, entity_type, entity_id)
    );
    CREATE INDEX idx_source_entity_links_entity ON source_entity_links(entity_type, entity_id);

    CREATE TABLE task_runs (
      id TEXT PRIMARY KEY,
      task_type TEXT NOT NULL,
      task_params TEXT,
      status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'skipped')),
      error_message TEXT,
      queued_at TEXT NOT NULL DEFAULT (datetime('now')),
      started_at TEXT,
      completed_at TEXT
    );
    CREATE INDEX idx_task_runs_status ON task_runs(status);
    CREATE INDEX idx_task_runs_type_status ON task_runs(task_type, status);

    CREATE TABLE analysis_tasks (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      entity_type TEXT NOT NULL,
      description TEXT,
      analysis_method TEXT NOT NULL DEFAULT 'llm'
        CHECK (analysis_method IN ('llm', 'function')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE analysis_runs (
      id TEXT PRIMARY KEY,
      analysis_task_id TEXT NOT NULL REFERENCES analysis_tasks(id) ON DELETE CASCADE,
      task_run_id TEXT REFERENCES task_runs(id) ON DELETE SET NULL,
      source_id TEXT REFERENCES sources(id) ON DELETE SET NULL,
      entity_type TEXT,
      entity_id TEXT,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
      prompt_version TEXT,
      prompt_tokens INTEGER,
      completion_tokens INTEGER,
      estimated_cost_usd REAL,
      error_message TEXT,
      started_at TEXT,
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE observations (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      field_path TEXT NOT NULL,
      record_data TEXT NOT NULL,
      field_observations TEXT,
      observed_at TEXT,
      document_date TEXT,
      source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
      analysis_run_id TEXT REFERENCES analysis_runs(id) ON DELETE SET NULL,
      confidence REAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
      decision_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (decision_status IN ('pending', 'accepted', 'rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (source_id, entity_type, entity_id, field_path)
    );
    CREATE INDEX idx_observations_entity ON observations(entity_type, entity_id);
    CREATE INDEX idx_observations_status ON observations(decision_status);
  `);
}

export function down({ db }: MigrationContext): void {
  db.exec(`
    DROP TABLE IF EXISTS observations;
    DROP TABLE IF EXISTS analysis_runs;
    DROP TABLE IF EXISTS analysis_tasks;
    DROP TABLE IF EXISTS task_runs;
    DROP TABLE IF EXISTS source_entity_links;
    DROP TABLE IF EXISTS sources;
  `);
}
