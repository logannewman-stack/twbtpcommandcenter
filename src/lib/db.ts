import postgres from "postgres";
import { env } from "./env";
import { PREVIEW_LOGIN, previewSocket } from "./preview-db";

// One shared connection pool per server instance. On Vercel, point DATABASE_URL at the
// Supabase transaction pooler (port 6543); prepared statements are off for that reason.
declare global {
  var __loungeSql: postgres.Sql | undefined;
}

const shared = { prepare: false, transform: { undefined: null } } as const;

function create() {
  if (env.demo) {
    // The preview's database lives inside this server. It is a single session, so the whole
    // server shares one connection to it, kept open.
    return postgres({ ...shared, ...PREVIEW_LOGIN, max: 1, ssl: false, idle_timeout: 0, socket: previewSocket as unknown as postgres.Options<{}>["socket"] });
  }
  const { url, ssl } = env.database;
  return postgres(url, {
    ...shared,
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    ssl,
    idle_timeout: 20,
  });
}

// Kept on globalThis so every part of the server shares it: in local work across reloads, and in
// the preview because its database takes one connection only.
export const sql: postgres.Sql = globalThis.__loungeSql ?? create();
if (process.env.NODE_ENV !== "production" || env.demo) globalThis.__loungeSql = sql;
