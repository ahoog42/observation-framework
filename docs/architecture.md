# Observation Framework Architecture

> Provenance-first observation pipeline for acquiring, analyzing, and accumulating data from multiple sources.

## Overview

The observation framework provides a generic pipeline for ingesting data from multiple sources, extracting structured observations with provenance, and accumulating them into domain entities. It is designed to be extended with domain-specific entity tables and accumulation strategies.

## Design Principles

1. **Provenance-first**: Every extracted fact references a source, observed_at/document_date, and confidence
2. **Time-aware accumulation**: Current state is computed from observations using field-path-specific strategies (replace vs append)
3. **Idempotent**: Re-ingesting the same source does not duplicate records or observations
4. **Single package, clear boundaries**: Core logic, CLI, API, and worker live in one package with directory-based separation
5. **task_run architecture**: Generic job queue compatible across projects
6. **Direct service calls for manual operations**: CLI commands call core services directly without creating task_runs. The task_run queue is for automated/batch pipeline work only.

## Pipeline: The 8 A's

```
Acquire → Associate → Analyze → Adjudicate → Accumulate → Apply
```

| Step | Responsibility |
|------|---------------|
| **Acquire** | Fetch/import raw source (file, API response). Create `source` record. Cache content to filesystem. |
| **Associate** | Find or create the target entity. Create `source_entity_link`. |
| **Analyze** | Extract structured facts via LLM or deterministic function. Create `observation` records via `analysis_run`. |
| **Adjudicate** | Accept/reject observations. Auto-accept above confidence threshold (configurable, default 0.8). Low-confidence observations are logged for later review. |
| **Accumulate** | Merge accepted observations using per-field-path strategies (see Accumulation Strategies). |
| **Apply** | Write accumulated state to entity tables. |

Alert and Audit from the full 8 A's are deferred. Audit is implicit via the provenance chain.

## Data Flow

```
                    ┌─────────────┐
                    │ Raw Sources  │
                    │ (files, API) │
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │   Acquire   │
                    │ source +    │
                    │ file cache  │
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │  Associate  │
                    │ find/create │
                    │ entity +    │
                    │ src_ent_link│
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │   Analyze   │
                    │ analysis_run│
                    │ → observations│
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │ Adjudicate  │
                    │ auto-accept │
                    │ ≥ threshold │
                    └──────┬──────┘
                           │
                    ┌──────▼──────┐
                    │ Accumulate  │
                    │ + Apply     │
                    │ → entity    │
                    │   tables    │
                    └─────────────┘
```

### Adapters

```
CLI ──────┐
          ├──→ Core Services ──→ SQLite + Filesystem Cache
API ──────┘         ▲
                    │
Worker ─────────────┘ (polls task_runs)
```

- **CLI**: Thin adapter using Commander.js. Calls core services directly.
- **API**: Thin HTTP adapter. Calls same core services. Implementation deferred.
- **Worker**: Polls `task_run` queue, dispatches to pipeline handlers. Implementation deferred.

## Pipeline Schema

### sources
```sql
CREATE TABLE sources (
  id TEXT PRIMARY KEY,
  source_type TEXT NOT NULL,        -- Domain-specific: 'csv_import', 'api_response', etc.
  external_id TEXT,                 -- Dedup key within source_type
  document_date TEXT,               -- When the source was created/dated
  raw_uri TEXT,                     -- Original file path or URL
  content_hash TEXT,                -- SHA-256 of raw content (secondary dedup)
  meta_json TEXT,                   -- Source-type-specific metadata
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (source_type, external_id)
);
```

**Idempotency**: `UNIQUE (source_type, external_id)` prevents duplicate sources. A partial unique index enforces this only when `external_id IS NOT NULL` (SQLite treats each NULL as distinct in UNIQUE constraints). `content_hash` provides secondary deduplication.

### source_entity_links
```sql
CREATE TABLE source_entity_links (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL,        -- Domain-specific: 'person', 'product', etc.
  entity_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (source_id, entity_type, entity_id)
);
```

### observations
```sql
CREATE TABLE observations (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,        -- Domain-specific entity type
  entity_id TEXT NOT NULL,
  field_path TEXT NOT NULL,         -- Record type: 'person.profile', 'product.specs', etc.
  record_data TEXT NOT NULL,        -- Full extracted JSON for this record
  field_observations TEXT,          -- Per-field provenance JSON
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
```

**Idempotency key**: `(source_id, entity_type, entity_id, field_path)`. Re-analyzing the same source for the same entity and field path updates the existing observation rather than creating a duplicate.

### analysis_tasks
```sql
CREATE TABLE analysis_tasks (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,        -- e.g., 'extract_person_from_linkedin'
  entity_type TEXT NOT NULL,
  description TEXT,
  analysis_method TEXT NOT NULL DEFAULT 'llm'
    CHECK (analysis_method IN ('llm', 'function')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
```

Prompt templates and extraction logic are stored in code (TypeScript files), not in the database. The `analysis_tasks` table tracks which task produced which run.

### analysis_runs
```sql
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
```

### task_runs
```sql
CREATE TABLE task_runs (
  id TEXT PRIMARY KEY,
  task_type TEXT NOT NULL,          -- e.g., 'ingest_csv', 'analyze_batch'
  task_params TEXT,                 -- JSON with type-specific parameters
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'processing', 'completed', 'failed', 'skipped')),
  error_message TEXT,
  queued_at TEXT NOT NULL DEFAULT (datetime('now')),
  started_at TEXT,
  completed_at TEXT
);
```

The `task_runs` table provides a generic job queue. The dispatcher/worker is not included in the framework — implement it per your project's needs.

## Accumulation Strategies

Accumulation is **per-field-path**, not a single global strategy. Different types of data require different merge rules. Define these when you extend the framework with domain entities:

| Strategy | When to use | Example |
|----------|-------------|---------|
| **Replace** | Latest `document_date` wins | Profile fields (name, title, location) |
| **Append/merge** | Collect all, deduplicate | Contact methods, tags, relationships |
| **Direct insert** | Bypass observation pipeline | User-assigned tags, manual notes |
| **Append-only** | Events that never overwrite | Interactions, audit log entries |

**Replace strategy detail**: When multiple accepted observations exist for the same entity + field_path, the one from the source with the most recent `document_date` wins.

**Append strategy detail**: New values are added to the entity if they don't already exist (deduplication via unique constraints on the target table).

## Idempotency Strategy

### Sources
- **Primary**: `UNIQUE (source_type, external_id)` — same external ID is never duplicated
- **Secondary**: `content_hash` index — same content detected even with different external IDs
- On conflict: return existing source record, skip re-acquisition

### Observations
- **Key**: `UNIQUE (source_id, entity_type, entity_id, field_path)`
- On re-analysis: upsert updates the existing observation with new data
- Preserves observation ID stability for audit trail

### Task Runs
- Task runs are not inherently idempotent — they represent work attempts
- Idempotency is achieved at the source and observation layers

## Migration Strategy

Migrations use [umzug](https://github.com/sequelize/umzug) with `better-sqlite3` custom storage. Migration files are TypeScript and live in `migrations/`.

### Schema evolution rules
- Migrations are append-only — never edit an already-executed migration file
- Destructive changes get their own migration with a comment explaining why
- SQLite before 3.35.0 doesn't support DROP COLUMN — use the "create new table, copy data, drop old, rename" pattern when needed

### CLI
```bash
observation-framework migrate              # Run pending migrations
observation-framework migrate status       # Show migration status
observation-framework migrate down         # Revert last migration (dev only)
```

## Backup Strategy

Backups use `better-sqlite3`'s `.backup()` method, which is safe for WAL-mode databases (unlike file copy).

```bash
observation-framework db backup                        # Backup to default location
observation-framework db backup --output /path/to/file # Backup to specific path
```

The `migrate` command automatically runs `.backup()` before applying migrations (only if the database already exists).

## Filesystem Cache

Source content is stored on the filesystem, not in the database:

```
{cache_path}/{uuid}/source.gz
```

- Content is gzipped
- UUID from the `sources.id` field is the directory key
- DB stores metadata, content_hash, and raw_uri only

## Testing Strategy

### Layer 1: Repository unit tests (highest priority)
- In-memory SQLite database per test (`:memory:`)
- Run migrations via umzug before each test suite
- Test CRUD, unique constraints, idempotency behavior

### Layer 2: Pipeline/accumulation tests
- Verify accumulation strategies produce correct results
- Test auto-accept threshold behavior
- Test idempotency end-to-end

### Layer 3: End-to-end ingestion tests
- Feed source through the full pipeline
- Verify all records created correctly
- Feed same source again → verify idempotency
