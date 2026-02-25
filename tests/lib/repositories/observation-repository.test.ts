import Database from "better-sqlite3";
import { createTestDatabase } from "../../helpers";
import { ObservationRepository } from "../../../src/lib/repositories/observation-repository";
import { SourceRepository } from "../../../src/lib/repositories/source-repository";

describe("ObservationRepository", () => {
  let db: Database.Database;
  let obsRepo: ObservationRepository;
  let sourceRepo: SourceRepository;
  let sourceId: string;

  beforeEach(async () => {
    db = await createTestDatabase();
    obsRepo = new ObservationRepository(db);
    sourceRepo = new SourceRepository(db);

    const source = sourceRepo.create({
      source_type: "csv_import",
      external_id: "test-source",
    });
    sourceId = source.id;
  });

  afterEach(() => {
    db.close();
  });

  it("should upsert and retrieve an observation", () => {
    const obs = obsRepo.upsert({
      entity_type: "item",
      entity_id: "item-001",
      field_path: "item.profile",
      record_data: JSON.stringify({ name: "Widget", category: "Hardware" }),
      source_id: sourceId,
      confidence: 0.95,
    });

    expect(obs.id).toBeDefined();
    expect(obs.entity_type).toBe("item");
    expect(obs.field_path).toBe("item.profile");
    expect(obs.decision_status).toBe("pending");

    const found = obsRepo.findById(obs.id);
    expect(found).not.toBeNull();
  });

  it("should update on duplicate idempotency key (upsert)", () => {
    const first = obsRepo.upsert({
      entity_type: "item",
      entity_id: "item-001",
      field_path: "item.profile",
      record_data: JSON.stringify({ name: "Widget" }),
      source_id: sourceId,
      confidence: 0.8,
    });

    const second = obsRepo.upsert({
      entity_type: "item",
      entity_id: "item-001",
      field_path: "item.profile",
      record_data: JSON.stringify({ name: "Super Widget" }),
      source_id: sourceId,
      confidence: 0.95,
    });

    // Same idempotency key -> same row, updated data
    expect(second.id).toBe(first.id);
    expect(JSON.parse(second.record_data).name).toBe("Super Widget");
    expect(second.confidence).toBe(0.95);
  });

  it("should find by entity", () => {
    obsRepo.upsert({
      entity_type: "item",
      entity_id: "item-001",
      field_path: "item.profile",
      record_data: "{}",
      source_id: sourceId,
    });
    obsRepo.upsert({
      entity_type: "item",
      entity_id: "item-001",
      field_path: "item.metadata",
      record_data: "{}",
      source_id: sourceId,
    });

    const observations = obsRepo.findByEntity("item", "item-001");
    expect(observations).toHaveLength(2);
  });

  it("should return null for non-existent observation", () => {
    expect(obsRepo.findById("nonexistent")).toBeNull();
  });
});
