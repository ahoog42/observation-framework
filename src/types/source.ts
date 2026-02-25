export interface Source {
  id: string;
  source_type: string;
  external_id: string | null;
  document_date: string | null;
  raw_uri: string | null;
  content_hash: string | null;
  meta_json: string | null;
  created_at: string;
}

export interface SourceInsert {
  id?: string;
  source_type: string;
  external_id?: string | null;
  document_date?: string | null;
  raw_uri?: string | null;
  content_hash?: string | null;
  meta_json?: string | null;
}
