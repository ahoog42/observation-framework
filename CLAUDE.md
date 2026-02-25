# observation-framework

Provenance-first observation pipeline framework. SQLite-backed pipeline for acquiring, analyzing, and accumulating data from multiple sources with full provenance tracking.

## Quick Reference

```bash
npm run build          # Compile TypeScript
npm run typecheck      # Type check without emitting
npm run lint           # ESLint
npm run test           # Jest tests
npm run cli:dev -- <cmd>  # Run CLI in dev mode (ts-node)
```

## Architecture

Uses the **8A pipeline** pattern: Acquire → Associate → Analyze → Adjudicate → Accumulate → Apply. See `docs/architecture.md` for full details and `docs/extending.md` for how to add domain-specific entities.

### Key Patterns
- **Provenance chain**: source → analysis_run → observation → entity
- **Observation model**: One row per extracted record with `record_data` (JSON) + `field_observations` (per-field provenance)
- **Idempotency**: Sources by `(source_type, external_id)` + `content_hash`; observations by `(source_id, entity_type, entity_id, field_path)`
- **Accumulation**: Per-field-path strategies — `replace` (latest source wins) for profile fields, `append/merge` for collection fields

### Database
- SQLite via `better-sqlite3` (synchronous API)
- WAL mode enabled, foreign keys enforced
- Migrations via umzug (`migrations/*.ts`)
- Backup via `.backup()` API (WAL-safe)

### Pipeline Schema (6 tables)
- `sources` — Raw data sources with idempotent upsert
- `source_entity_links` — Many-to-many between sources and entities
- `observations` — Extracted facts with provenance and confidence
- `analysis_tasks` — Registered analysis task definitions
- `analysis_runs` — Individual analysis execution records
- `task_runs` — Generic job queue for batch pipeline work

### Project Structure
```
src/
├── cli/commands/       # Commander.js CLI commands
├── lib/
│   ├── database.ts     # better-sqlite3 wrapper
│   ├── config.ts       # Configuration loading
│   ├── migrator.ts     # Umzug migration runner
│   └── repositories/   # One per pipeline table
└── types/              # TypeScript interfaces
migrations/             # Numbered .ts migration files
tests/                  # Mirrors src/ structure
docs/                   # Architecture and extension guide
```

## Development Workflow

- Branch-based development with conventional commits
- Feature branches: `feature/<name>`
- PR-based merging to main
- See global CLAUDE.md for full workflow details
