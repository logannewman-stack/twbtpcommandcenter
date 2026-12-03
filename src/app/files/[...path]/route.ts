import { contentTypeFor, readLocalFile, verifyLocalSignature } from "@/lib/storage";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

// Serves files from local storage behind expiring signed links. Production uses Supabase signed links.
export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  if (env.storageProvider !== "local") return new Response("Not found", { status: 404 });
  const { path } = await ctx.params;
  const key = path.map(decodeURIComponent).join("/");
  const q = new URL(req.url).searchParams;
  const dl = q.get("dl") ?? "";
  if (!verifyLocalSignature(key, q.get("exp") ?? "", q.get("sig") ?? "", dl)) {
    return new Response("This link has expired. Please go back and open it again.", { status: 403 });
  }
  try {
    const body = await readLocalFile(key);
    const headers: Record<string, string> = {
      "Content-Type": contentTypeFor(key),
      "Cache-Control": "private, max-age=600",
      "X-Robots-Tag": "noindex",
    };
    if (dl) headers["Content-Disposition"] = `attachment; filename="${dl.replace(/"/g, "")}"`;
    return new Response(new Uint8Array(body), { headers });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
