import { env } from "@/lib/env";
import { putFile, verifyUploadSignature } from "@/lib/storage";

export const dynamic = "force-dynamic";

// Receives a course file sent straight from Leah's browser, when files are kept locally (on a
// computer, and in the preview). With Supabase the browser sends files to Supabase instead.
export async function PUT(req: Request) {
  if (env.storageProvider !== "local") return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const key = q.get("key") ?? "";
  if (!verifyUploadSignature(key, q.get("exp") ?? "", q.get("sig") ?? "")) {
    return Response.json({ error: "This upload took too long to start. Please try again." }, { status: 403 });
  }
  const body = new Uint8Array(await req.arrayBuffer());
  if (!body.length) return Response.json({ error: "That file is empty." }, { status: 400 });
  await putFile(key, body, req.headers.get("content-type") ?? "application/octet-stream");
  return Response.json({ ok: true, size: body.length });
}
