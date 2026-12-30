/** The invoice files: uploaded bytes, or the path of a public sample. */
import { randomUUID } from "node:crypto";
import type { Query } from "./client";

export interface NewDocument {
  fileName: string;
  mime: string;
  /** Fingerprint of the bytes. Two identical files have the same one. */
  sha256: string;
  pages: number;
  content: { bytes: Uint8Array } | { samplePath: string };
}

export async function addDocument(q: Query, ws: string, doc: NewDocument): Promise<string> {
  const id = randomUUID();
  const bytes = "bytes" in doc.content ? Buffer.from(doc.content.bytes) : null;
  const samplePath = "samplePath" in doc.content ? doc.content.samplePath : null;
  await q(
    `insert into documents (workspace_id, id, file_name, mime, sha256, pages, bytes, sample_path)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [ws, id, doc.fileName, doc.mime, doc.sha256, doc.pages, bytes, samplePath],
  );
  return id;
}

export interface StoredFile {
  fileName: string;
  mime: string;
  /** Exactly one of these two is set. */
  bytes: Buffer | null;
  samplePath: string | null;
}

export async function getDocument(q: Query, ws: string, id: string): Promise<StoredFile | null> {
  const [file] = await q<StoredFile>(
    `select file_name as "fileName", mime, bytes, sample_path as "samplePath"
     from documents where workspace_id = $1 and id = $2`,
    [ws, id],
  );
  return file ?? null;
}
