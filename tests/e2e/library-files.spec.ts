import { expect, test } from "@playwright/test";
import { attachLibraryFiles, describeLibraryFiles } from "../../src/lib/setup/library-files";
import { LIBRARY } from "../../src/lib/setup/program-seed";
import { db } from "./helpers";

const PDF = Buffer.from("%PDF-1.7\n% a stand in for one of Leah's guides\n");
const SLUGS = LIBRARY.map((i) => i.slug);

test("the deploy attaches Leah's Library PDFs once, and never replaces one she uploaded", async ({ request }) => {
  const before = await db<{ slug: string; file_path: string | null }[]>`select slug, file_path from library_items where slug = any(${SLUGS})`;
  try {
    await db`update library_items set file_path = null where slug = any(${SLUGS})`;
    await db`update library_items set file_path = 'library/leah-uploaded-this.pdf' where slug = 'book-club'`;

    const stored: string[] = [];
    const copies: Record<string, Buffer> = { "joy-list": PDF, "leadership-code": PDF, "vision-studio": Buffer.from("<html>not a pdf</html>") };
    const fetchPdf = async (slug: string) => copies[slug] ?? null;
    const putPdf = async (key: string) => {
      stored.push(key);
      return key;
    };

    const first = await attachLibraryFiles(db, fetchPdf, putPdf);
    expect(first.attached).toEqual(["The Joy List Challenge", "The Leadership Code"]);
    expect(first.already).toBe(1);
    expect(first.missing).toContain("The Becoming Vision Studio"); // not a PDF, so left for Leah
    expect(first.missing).toContain("Strong in 15");
    expect(stored).toHaveLength(2);
    expect(stored.every((k) => /^library\/(joy-list|leadership-code)-[0-9a-f]{8}\.pdf$/.test(k))).toBe(true);
    expect(describeLibraryFiles(first)).toMatch(/^Library PDFs: 2 attached, 1 already had one, still needed: /);

    const rows = await db<{ slug: string; file_path: string | null }[]>`select slug, file_path from library_items where slug in ('book-club', 'joy-list')`;
    expect(rows.find((r) => r.slug === "book-club")?.file_path).toBe("library/leah-uploaded-this.pdf");
    expect(rows.find((r) => r.slug === "joy-list")?.file_path).toMatch(/^library\/joy-list-/);

    // The next deploy changes nothing.
    const second = await attachLibraryFiles(db, fetchPdf, putPdf);
    expect(second.attached).toEqual([]);
    expect(second.already).toBe(3);
    expect(stored).toHaveLength(2);

    // The status page says which still need a PDF.
    const status = await (await request.get("/lounge/api/status")).text();
    expect(status).toMatch(/Library: 4 of 11 have their PDF\. Still to add in Leah's Desk, Library: .*Strong in 15/);
  } finally {
    for (const b of before) await db`update library_items set file_path = ${b.file_path} where slug = ${b.slug}`;
  }
});
