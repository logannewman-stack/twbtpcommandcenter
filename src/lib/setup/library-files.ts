// Leah's Library PDFs, put in place by the deploy. Copies of them are kept in a private Vercel
// Blob store (connected to the project, so BLOB_READ_WRITE_TOKEN is set), each at
// library/<slug>.pdf. On a production deploy the seed copies each one into the Lounge's own file
// storage and attaches it to its Library item. It only fills an item that has no file yet: a PDF
// Leah uploaded herself in Leah's Desk is never replaced, and a second deploy changes nothing.
import { randomBytes } from "node:crypto";
import type { Sql } from "postgres";
import { LIBRARY } from "./program-seed";

export const LIBRARY_BLOB_PREFIX = "library/";

/** The PDF for a Library item, or null when there is no copy of it. */
export type FetchPdf = (slug: string) => Promise<Buffer | null>;
/** Stores a file in the Lounge's file storage and returns its key. */
export type PutPdf = (key: string, body: Buffer) => Promise<string>;

export type LibraryFilesResult = { attached: string[]; already: number; missing: string[] };

export async function attachLibraryFiles(sql: Sql, fetchPdf: FetchPdf, putPdf: PutPdf): Promise<LibraryFilesResult> {
  const result: LibraryFilesResult = { attached: [], already: 0, missing: [] };
  for (const item of LIBRARY) {
    if (!("file" in item)) continue;
    const [row] = await sql<{ file_path: string | null }[]>`select file_path from library_items where slug = ${item.slug}`;
    if (!row) continue; // Leah took it out of the Library
    if (row.file_path) {
      result.already++;
      continue;
    }
    const pdf = await fetchPdf(item.slug);
    if (!pdf || pdf.subarray(0, 4).toString("latin1") !== "%PDF") {
      result.missing.push(item.title);
      continue;
    }
    const key = await putPdf(`library/${item.slug}-${randomBytes(4).toString("hex")}.pdf`, pdf);
    const updated = await sql`update library_items set file_path = ${key} where slug = ${item.slug} and file_path is null returning 1`;
    if (updated.length) result.attached.push(item.title);
    else result.already++;
  }
  return result;
}

export function describeLibraryFiles(r: LibraryFilesResult): string {
  const parts = [`${r.attached.length} attached`, `${r.already} already had one`];
  if (r.missing.length) parts.push(`still needed: ${r.missing.join(", ")}`);
  return `Library PDFs: ${parts.join(", ")}.`;
}
