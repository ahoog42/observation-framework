import Database from "better-sqlite3";
import { createTestDatabase } from "../../helpers";
import { SourceRepository } from "../../../src/lib/repositories/source-repository";

describe("SourceRepository", () => {
  let db: Database.Database;
  let repo: SourceRepository;

  beforeEach(async () => {
    db = await createTestDatabase();
    repo = new SourceRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it("should create and retrieve a source", () => {
    const source = repo.create({
      source_type: "csv_import",
      external_id: "test-file-001",
      raw_uri: "/path/to/file.csv",
      content_hash: "abc123",
    });

    expect(source.id).toBeDefined();
    expect(source.source_type).toBe("csv_import");
    expect(source.external_id).toBe("test-file-001");

    const found = repo.findById(source.id);
    expect(found).not.toBeNull();
    expect(found!.id).toBe(source.id);
  });

  it("should return existing source on duplicate external_id (idempotent)", () => {
    const first = repo.create({
      source_type: "csv_import",
      external_id: "same-id",
      content_hash: "hash1",
    });

    const second = repo.create({
      source_type: "csv_import",
      external_id: "same-id",
      content_hash: "hash2",
    });

    // Should return the same source, not create a duplicate
    expect(second.id).toBe(first.id);

    // content_hash should be updated via COALESCE
    expect(second.content_hash).toBe("hash2");
  });

  it("should find by external_id", () => {
    repo.create({
      source_type: "api_response",
      external_id: "msg-abc",
    });

    const found = repo.findByExternalId("api_response", "msg-abc");
    expect(found).not.toBeNull();
    expect(found!.external_id).toBe("msg-abc");
  });

  it("should find by content_hash", () => {
    repo.create({
      source_type: "csv_import",
      external_id: "file-1",
      content_hash: "sha256-deadbeef",
    });

    const found = repo.findByContentHash("sha256-deadbeef");
    expect(found).not.toBeNull();
  });

  it("should return null for non-existent source", () => {
    expect(repo.findById("nonexistent")).toBeNull();
    expect(repo.findByExternalId("csv_import", "nope")).toBeNull();
    expect(repo.findByContentHash("nope")).toBeNull();
  });
});
