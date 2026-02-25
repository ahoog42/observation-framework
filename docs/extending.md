# Extending the Observation Framework

This guide explains how to add domain-specific entities, source types, and accumulation logic to a project built on the observation framework.

## 1. Define Your Source Types

The framework's `sources.source_type` column is a free-text field (no CHECK constraint in the framework migration). Define your source types as a const array in your types:

```typescript
// src/types/source.ts
export const SOURCE_TYPES = [
  "csv_import",
  "api_response",
  "manual_entry",
  "other",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
```

If you want schema-level enforcement, add a CHECK constraint in your domain migration:

```sql
-- migrations/002-source-types.ts
ALTER TABLE sources ADD CONSTRAINT check_source_type
  CHECK (source_type IN ('csv_import', 'api_response', 'manual_entry', 'other'));
```

Note: SQLite doesn't support ALTER TABLE ADD CONSTRAINT. Instead, you can enforce source types at the application layer or recreate the table with the constraint.

## 2. Add Entity Tables

Create a new migration for your domain entities. Follow the pattern from the pipeline migration:

```typescript
// migrations/002-entities.ts
import type Database from "better-sqlite3";

interface MigrationContext {
  db: Database.Database;
}

export function up({ db }: MigrationContext): void {
  db.exec(`
    CREATE TABLE products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      sku TEXT UNIQUE,
      record_status TEXT NOT NULL DEFAULT 'active'
        CHECK (record_status IN ('active', 'stub', 'archived')),
      current_state_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE product_attributes (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      source_id TEXT REFERENCES sources(id),
      observed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (product_id, key)
    );
    CREATE INDEX idx_product_attributes_product ON product_attributes(product_id);
  `);
}

export function down({ db }: MigrationContext): void {
  db.exec(`
    DROP TABLE IF EXISTS product_attributes;
    DROP TABLE IF EXISTS products;
  `);
}
```

## 3. Create Type Definitions

Define TypeScript interfaces for your entities:

```typescript
// src/types/product.ts
export interface Product {
  id: string;
  name: string;
  sku: string | null;
  record_status: "active" | "stub" | "archived";
  current_state_json: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProductInsert {
  id?: string;
  name: string;
  sku?: string | null;
  record_status?: "active" | "stub" | "archived";
}
```

## 4. Create Repositories

Follow the repository pattern from the framework:

```typescript
// src/lib/repositories/product-repository.ts
import type Database from "better-sqlite3";
import { randomUUID } from "crypto";
import { Product, ProductInsert } from "../../types/product";

export class ProductRepository {
  constructor(private db: Database.Database) {}

  create(input: ProductInsert): Product {
    const id = input.id ?? randomUUID();
    this.db
      .prepare(
        `INSERT INTO products (id, name, sku, record_status)
         VALUES (?, ?, ?, ?)`
      )
      .run(id, input.name, input.sku ?? null, input.record_status ?? "active");
    return this.findById(id)!;
  }

  findById(id: string): Product | null {
    return (
      (this.db
        .prepare("SELECT * FROM products WHERE id = ?")
        .get(id) as Product) ?? null
    );
  }
}
```

## 5. Define Entity Types for Observations

The `observations.entity_type` field links observations to your domain entities. Define your entity types:

```typescript
// src/types/observation.ts (extend from framework)
export const ENTITY_TYPES = ["product", "vendor", "order"] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];
```

If you want schema-level enforcement, add a CHECK constraint in your domain migration. Otherwise, enforce at the application layer.

## 6. Implement Accumulation Strategies

Accumulation merges accepted observations into entity tables. Implement per-field-path strategies:

```typescript
// src/lib/accumulation/product-accumulator.ts
import type Database from "better-sqlite3";
import { Observation } from "../../types/observation";

export class ProductAccumulator {
  constructor(private db: Database.Database) {}

  /**
   * Apply accepted observations to a product.
   * - product.profile → replace (latest document_date wins)
   * - product.attribute → append/merge (collect all, deduplicate)
   */
  apply(entityId: string, observations: Observation[]): void {
    const profileObs = observations
      .filter((o) => o.field_path === "product.profile" && o.decision_status === "accepted")
      .sort((a, b) => (b.document_date ?? "").localeCompare(a.document_date ?? ""));

    if (profileObs.length > 0) {
      const data = JSON.parse(profileObs[0].record_data);
      this.db
        .prepare("UPDATE products SET name = ?, updated_at = datetime('now') WHERE id = ?")
        .run(data.name, entityId);
    }

    // Append attributes
    const attrObs = observations.filter(
      (o) => o.field_path === "product.attribute" && o.decision_status === "accepted"
    );
    for (const obs of attrObs) {
      const data = JSON.parse(obs.record_data);
      this.db
        .prepare(
          `INSERT INTO product_attributes (id, product_id, key, value, source_id, observed_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (product_id, key) DO NOTHING`
        )
        .run(randomUUID(), entityId, data.key, data.value, obs.source_id, obs.observed_at);
    }
  }
}
```

## 7. Add CLI Commands

Extend the CLI with domain-specific commands:

```typescript
// src/cli/commands/product.ts
import { Command } from "commander";
import { openDatabase } from "../../lib/database";
import { loadConfig } from "../../lib/config";
import { ProductRepository } from "../../lib/repositories/product-repository";

export const productCommand = new Command("product")
  .description("Manage products");

productCommand
  .command("add")
  .description("Add a new product")
  .requiredOption("-n, --name <name>", "Product name")
  .option("-s, --sku <sku>", "Product SKU")
  .action((options: { name: string; sku?: string }) => {
    const config = loadConfig();
    const db = openDatabase({ path: config.databasePath });

    try {
      const repo = new ProductRepository(db);
      const product = repo.create({ name: options.name, sku: options.sku });
      console.log(`Created product: ${product.id} (${product.name})`);
    } finally {
      db.close();
    }
  });
```

Register it in `src/cli/index.ts`:

```typescript
import { productCommand } from "./commands/product";
program.addCommand(productCommand);
```

## 8. Write Tests

Follow the test patterns from the framework:

```typescript
// tests/lib/repositories/product-repository.test.ts
import Database from "better-sqlite3";
import { createTestDatabase } from "../../helpers";
import { ProductRepository } from "../../../src/lib/repositories/product-repository";

describe("ProductRepository", () => {
  let db: Database.Database;
  let repo: ProductRepository;

  beforeEach(async () => {
    db = await createTestDatabase();
    repo = new ProductRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it("should create and retrieve a product", () => {
    const product = repo.create({ name: "Widget", sku: "WDG-001" });
    expect(product.id).toBeDefined();
    expect(product.name).toBe("Widget");

    const found = repo.findById(product.id);
    expect(found).not.toBeNull();
  });
});
```

## Summary: Extension Checklist

When starting a new project from the observation framework:

1. [ ] Clone/copy the framework repo
2. [ ] Update `package.json` (name, description, bin, repository)
3. [ ] Update `.env.example` and `src/lib/config.ts` (database path defaults)
4. [ ] Update `src/cli/index.ts` (CLI name and description)
5. [ ] Update `CLAUDE.md` with project-specific details
6. [ ] Define source types for your domain
7. [ ] Create entity migration(s) in `migrations/002-*.ts`
8. [ ] Create type definitions in `src/types/`
9. [ ] Create repositories in `src/lib/repositories/`
10. [ ] Implement accumulation strategies in `src/lib/accumulation/`
11. [ ] Add domain CLI commands in `src/cli/commands/`
12. [ ] Write tests in `tests/`
13. [ ] Run `npm test`, `npm run typecheck`, `npm run lint`
