// The preview's own database: Postgres running inside this server (PGlite), filled with the year's
// program and the twenty sample women when the server starts. Nothing in it is real and nothing is
// kept: each new server starts fresh. Only used while env.demo is on.
import net from "node:net";
import postgres from "postgres";
import { parseAdminEmails } from "./env";
import { PREVIEW_ADMIN_EMAIL } from "./preview";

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

async function start(): Promise<Address> {
  const began = Date.now();
  const { PGlite } = await import("@electric-sql/pglite");
  const { pgcrypto } = await import("@electric-sql/pglite/contrib/pgcrypto");
  const { PGLiteSocketServer } = await import("@electric-sql/pglite-socket");
  // Loaded only here, so the real site never loads the sample women or the image tools for them.
  const { runMigrations } = await import("./setup/migrations");
  const { seedProgram } = await import("./setup/program-seed");
  const { fillSampleWomen } = await import("./sample-women");

  const db = await PGlite.create({ extensions: { pgcrypto } });
  // PGlite is one session. The site keeps a single connection to it (see db.ts); the spare
  // slots only cover a connection being replaced while the old one closes.
  const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 4 });
  await server.start();
  const [host, port] = server.getServerConn().split(":");
  const address = { host, port: Number(port) };

  const sql = postgres({ ...PREVIEW_LOGIN, ...address, max: 1, prepare: false, ssl: false, onnotice: () => {} });
  try {
    const quiet = () => {};
    await runMigrations(sql, quiet);
    await seedProgram(sql, parseAdminEmails(PREVIEW_ADMIN_EMAIL), quiet);
    await fillSampleWomen(sql, { files: true });
  } finally {
    await sql.end();
  }
  console.log(`[lounge] Preview database ready with sample women (${Date.now() - began} ms).`);
  return address;
}
