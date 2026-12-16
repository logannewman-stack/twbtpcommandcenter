// The preview's own database: Postgres running inside this server (PGlite), filled with the year's
// program and the twenty sample women when the server starts. Nothing in it is real and nothing is
// kept: each new server starts fresh. Only used while env.demo is on.
import { readFile } from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import { parseAdminEmails } from "./env";
import { PREVIEW_ADMIN_EMAIL, PREVIEW_TEAM } from "./preview";

type Address = { host: string; port: number };

declare global {
  var __loungePreviewDb: Promise<Address> | undefined;
}

/** PGlite accepts any login; postgres.js still wants one. */
export const PREVIEW_LOGIN = { user: "postgres", password: "postgres", database: "postgres" } as const;

/** Starts the preview database once per server, and waits for it to be filled. */
export function previewDatabase(): Promise<Address> {
  globalThis.__loungePreviewDb ??= start().catch((err) => {
    globalThis.__loungePreviewDb = undefined; // let the next request try again
    throw err;
  });
  return globalThis.__loungePreviewDb;
}

/** A connected socket to the preview database, for postgres.js's `socket` option. */
export async function previewSocket(): Promise<net.Socket> {
  const { host, port } = await previewDatabase();
  return connectTo(host, port);
}

function connectTo(host: string, port: number): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, host);
    socket.once("connect", () => resolve(socket));
    socket.once("error", reject);
  });
}

/**
 * A head start, made at build time by scripts/preview-snapshot.ts: an empty Postgres with the
 * tables and the year's program in it, which opens several times faster than a new one. The
 * sample women are still added when the server starts, so their dates are always fresh.
 */
export const SNAPSHOT_FILE = path.join(process.cwd(), ".preview", "base.tar.gz");

async function openDatabase(withSnapshot: boolean): Promise<PGlite> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { pgcrypto } = await import("@electric-sql/pglite/contrib/pgcrypto");
  if (withSnapshot) {
    const saved = await readFile(path.join(process.cwd(), ".preview", "base.tar.gz")).catch(() => null);
    if (saved) {
      try {
        return await PGlite.create({ extensions: { pgcrypto }, loadDataDir: new Blob([new Uint8Array(saved)]) });
      } catch (err) {
        console.warn("[lounge] The preview snapshot could not be opened, so starting from scratch.", err);
      }
    }
  }
  return PGlite.create({ extensions: { pgcrypto } });
}

/** Serves a PGlite database on a free local port, so postgres.js can talk to it. */
async function serve(db: PGlite): Promise<Address> {
  const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
  // PGlite is one session. The site keeps a single connection to it (see db.ts); the spare
  // slots only cover a connection being replaced while the old one closes.
  const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 4 });
  await server.start();
  const [host, port] = server.getServerConn().split(":");
  return { host, port: Number(port) };
}

/** Tables and the year's program, without the sample women. Safe to run on a snapshot. */
async function prepare(sql: postgres.Sql): Promise<void> {
  // Loaded only here, so the real site never loads the setup code.
  const { runMigrations } = await import("./setup/migrations");
  const { seedProgram } = await import("./setup/program-seed");
  const quiet = () => {};
  await runMigrations(sql, quiet);
  await sameIdsEverywhere(sql);
  await seedProgram(sql, parseAdminEmails(PREVIEW_ADMIN_EMAIL), quiet, parseAdminEmails(PREVIEW_TEAM, { firstIsLeah: false }));
}

/**
 * The live preview can run on several servers at once, each with its own database. A link made by
 * one (Jenna's page, a post at the Table) must open on the next, so new rows take their ids from a
 * counter instead of at random: every server fills the same rows in the same order, and so gives
 * them the same ids.
 */
async function sameIdsEverywhere(sql: postgres.Sql): Promise<void> {
  await sql.unsafe(`
    create sequence if not exists preview_id_seq;
    create or replace function preview_id() returns uuid language sql as
      $$ select md5('owners-lounge-preview:' || nextval('preview_id_seq'))::uuid $$;
    do $$
    declare c record;
    begin
      for c in select table_name, column_name from information_schema.columns
               where table_schema = 'public' and column_default like 'gen_random_uuid()%'
      loop
        execute format('alter table %I alter column %I set default preview_id()', c.table_name, c.column_name);
      end loop;
    end $$;`);
}

/** Puts the id counter at the same place on every server before the sample women arrive. */
async function startIdsAt(sql: postgres.Sql, n: number): Promise<void> {
  await sql`select setval('preview_id_seq', ${n}, false)`;
}

function client(address: Address) {
  return postgres({ ...PREVIEW_LOGIN, ...address, max: 1, prepare: false, ssl: false, onnotice: () => {} });
}

async function start(): Promise<Address> {
  const began = Date.now();
  const db = await openDatabase(true);
  const address = await serve(db);
  const sql = client(address);
  try {
    await prepare(sql);
    await startIdsAt(sql, 1_000_000);
    const { fillSampleWomen } = await import("./sample-women");
    await fillSampleWomen(sql, { files: true });
  } finally {
    await sql.end();
  }
  console.log(`[lounge] Preview database ready with sample women (${Date.now() - began} ms).`);
  return address;
}

/** For scripts/preview-snapshot.ts: the head start described at SNAPSHOT_FILE, as gzipped bytes. */
export async function makePreviewSnapshot(): Promise<Uint8Array> {
  const db = await openDatabase(false);
  const address = await serve(db);
  const sql = client(address);
  try {
    await prepare(sql);
  } finally {
    await sql.end();
  }
  const dump = await db.dumpDataDir("gzip");
  return new Uint8Array(await dump.arrayBuffer());
}
