import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { BASE_PATH, env } from "./env";
import { hmac, safeEqual } from "./crypto";

// Private file storage. Files are never served from a public address: every link is signed and
// expires. "local" is for local work only; production uses a private Supabase Storage bucket.

// The preview keeps its sample files in the server's temporary folder, the only place it can write.
function localRoot(): string {
  return env.demo ? path.join(os.tmpdir(), "owners-lounge-preview", "uploads") : path.join(process.cwd(), ".data", "uploads");
}

function cleanKey(key: string): string {
  const k = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (k.split("/").some((part) => part === ".." || part === "")) throw new Error("Bad file path");
  return k;
}

function supabaseHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const key = env.supabaseServiceKey;
  if (!env.supabaseUrl || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for supabase storage");
  // Supabase's newer secret keys (sb_secret_...) go in the apikey header only; the older
  // service_role key is a token that also goes in Authorization.
  return key.startsWith("sb_") ? { apikey: key, ...extra } : { Authorization: `Bearer ${key}`, apikey: key, ...extra };
}

/**
 * Makes sure the private bucket exists, creating it (never public) if not. Run on every
 * production deploy, so nobody has to create it by hand. Returns what it did, in plain words.
 */
export async function ensureBucket(): Promise<string> {
  if (env.storageProvider !== "supabase") return "Files are kept locally.";
  const bucket = env.supabaseBucket;
  const found = await fetch(`${env.supabaseUrl}/storage/v1/bucket/${bucket}`, { headers: supabaseHeaders() });
  if (found.ok) {
    const info = (await found.json()) as { public?: boolean };
    if (info.public) throw new Error(`The "${bucket}" bucket is public. Make it private in Supabase before going on.`);
    return `Private files: the "${bucket}" bucket is ready.`;
  }
  const made = await fetch(`${env.supabaseUrl}/storage/v1/bucket`, {
    method: "POST",
    headers: supabaseHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ id: bucket, name: bucket, public: false }),
  });
  if (!made.ok) throw new Error(`Could not create the "${bucket}" bucket (${made.status}): ${await made.text()}`);
  return `Private files: created the private "${bucket}" bucket.`;
}

export async function putFile(key: string, body: Buffer | Uint8Array, contentType: string): Promise<string> {
  const k = cleanKey(key);
  if (env.storageProvider === "supabase") {
    const res = await fetch(`${env.supabaseUrl}/storage/v1/object/${env.supabaseBucket}/${k}`, {
      method: "POST",
      headers: supabaseHeaders({ "Content-Type": contentType, "x-upsert": "true" }),
      body: Buffer.from(body),
    });
    if (!res.ok) throw new Error(`Upload failed (${res.status}): ${await res.text()}`);
    return k;
  }
  const full = path.join(localRoot(), k);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, body);
  return k;
}

export async function deleteFile(key: string | null | undefined): Promise<void> {
  if (!key) return;
  const k = cleanKey(key);
  if (env.storageProvider === "supabase") {
    await fetch(`${env.supabaseUrl}/storage/v1/object/${env.supabaseBucket}`, {
      method: "DELETE",
      headers: supabaseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ prefixes: [k] }),
    });
    return;
  }
  await unlink(path.join(localRoot(), k)).catch(() => undefined);
}

type SignOptions = { expiresIn?: number; download?: string };

/** A link that works for `expiresIn` seconds (default one hour). */
export async function signedUrl(key: string, opts: SignOptions = {}): Promise<string> {
  const [url] = await signedUrls([key], opts);
  return url;
}

export async function signedUrls(keys: string[], opts: SignOptions = {}): Promise<string[]> {
  if (!keys.length) return [];
  const expiresIn = opts.expiresIn ?? 3600;
  const clean = keys.map(cleanKey);
  if (env.storageProvider === "supabase") {
    const res = await fetch(`${env.supabaseUrl}/storage/v1/object/sign/${env.supabaseBucket}`, {
      method: "POST",
      headers: supabaseHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ expiresIn, paths: clean }),
    });
    if (!res.ok) throw new Error(`Could not sign file links (${res.status})`);
    const data = (await res.json()) as { signedURL: string | null; path: string }[];
    return clean.map((k) => {
      const hit = data.find((d) => d.path === k);
      if (!hit?.signedURL) return "";
      const u = `${env.supabaseUrl}/storage/v1${hit.signedURL}`;
      return opts.download ? `${u}&download=${encodeURIComponent(opts.download)}` : u;
    });
  }
  const exp = Math.floor(Date.now() / 1000) + expiresIn;
  return clean.map((k) => {
    const dl = opts.download ?? "";
    const sig = hmac(`${k}|${exp}|${dl}`);
    const q = new URLSearchParams({ exp: String(exp), sig });
    if (dl) q.set("dl", dl);
    return `${BASE_PATH}/files/${k.split("/").map(encodeURIComponent).join("/")}?${q}`;
  });
}

/** Used by the local file route to check a signed link. */
export function verifyLocalSignature(key: string, exp: string, sig: string, dl: string): boolean {
  if (!/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(hmac(`${cleanKey(key)}|${exp}|${dl}`), sig);
}

export async function readLocalFile(key: string): Promise<Buffer> {
  return readFile(path.join(localRoot(), cleanKey(key)));
}

export function contentTypeFor(key: string): string {
  const ext = key.split(".").pop()?.toLowerCase();
  return (
    { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }[ext ?? ""] ??
    "application/octet-stream"
  );
}
