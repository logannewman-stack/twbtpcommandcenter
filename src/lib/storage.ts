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

const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  key: "application/vnd.apple.keynote",
  pages: "application/vnd.apple.pages",
  numbers: "application/vnd.apple.numbers",
  txt: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  zip: "application/zip",
  heic: "image/heic",
  rtf: "application/rtf",
  epub: "application/epub+zip",
};

export function contentTypeFor(key: string): string {
  const ext = key.split(".").pop()?.toLowerCase();
  return TYPES[ext ?? ""] ?? "application/octet-stream";
}

/** The file endings a course can take, for the file pickers. */
export const COURSE_FILE_TYPES = Object.keys(TYPES).filter((t) => t !== "jpeg" && t !== "m4v");

// Direct uploads ----------------------------------------------------------------------------------
//
// Course videos and workbooks can be far bigger than a server request may carry (4.5 MB on Vercel),
// so the browser sends them straight to storage. The server only hands out a one time address that
// lets this one file go to this one place, for a few minutes.

export type UploadTarget = { url: string; headers: Record<string, string> };

const UPLOAD_MINUTES = 30;

export async function uploadTarget(key: string, contentType: string): Promise<UploadTarget> {
  const k = cleanKey(key);
  if (env.storageProvider === "supabase") {
    const res = await fetch(`${env.supabaseUrl}/storage/v1/object/upload/sign/${env.supabaseBucket}/${k}`, {
      method: "POST",
      headers: supabaseHeaders({ "Content-Type": "application/json" }),
      body: "{}",
    });
    if (!res.ok) throw new Error(`Could not get ready for the upload (${res.status}): ${await res.text()}`);
    const data = (await res.json()) as { url?: string };
    if (!data.url) throw new Error("Could not get ready for the upload.");
    return { url: `${env.supabaseUrl}/storage/v1${data.url}`, headers: { "Content-Type": contentType, "cache-control": "max-age=3600" } };
  }
  const exp = Math.floor(Date.now() / 1000) + UPLOAD_MINUTES * 60;
  const sig = hmac(`upload|${k}|${exp}`);
  const q = new URLSearchParams({ key: k, exp: String(exp), sig });
  return { url: `${BASE_PATH}/api/upload?${q}`, headers: { "Content-Type": contentType } };
}

/** Used by the local upload route to check the one time address. */
export function verifyUploadSignature(key: string, exp: string, sig: string): boolean {
  if (!/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  try {
    return safeEqual(hmac(`upload|${cleanKey(key)}|${exp}`), sig);
  } catch {
    return false;
  }
}

/** Whether a file has arrived, and how big it is (null when it isn't there). */
export async function fileSize(key: string): Promise<number | null> {
  const k = cleanKey(key);
  if (env.storageProvider === "supabase") {
    const res = await fetch(`${env.supabaseUrl}/storage/v1/object/info/${env.supabaseBucket}/${k}`, { headers: supabaseHeaders() });
    if (res.ok) {
      const info = (await res.json()) as { size?: number; metadata?: { size?: number; contentLength?: number } };
      return Number(info.size ?? info.metadata?.size ?? info.metadata?.contentLength ?? 0);
    }
    // Older storage versions: ask for the file's headers instead.
    const head = await fetch(`${env.supabaseUrl}/storage/v1/object/authenticated/${env.supabaseBucket}/${k}`, { method: "HEAD", headers: supabaseHeaders() });
    if (!head.ok) return null;
    return Number(head.headers.get("content-length") ?? 0);
  }
  try {
    return (await readLocalFile(k)).length;
  } catch {
    return null;
  }
}
