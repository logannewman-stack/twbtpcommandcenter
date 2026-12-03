import postgres from "postgres";
import { sslFor } from "./db-ssl";
import { env } from "./env";

// One shared connection pool per server instance. On Vercel, point DATABASE_URL at the
// Supabase transaction pooler (port 6543); prepared statements are off for that reason.
declare global {
  var __loungeSql: postgres.Sql | undefined;
}

function create() {
  return postgres(env.databaseUrl, {
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    prepare: false,
    ssl: sslFor(env.databaseUrl),
    idle_timeout: 20,
    transform: { undefined: null },
  });
}

export const sql: postgres.Sql = globalThis.__loungeSql ?? create();
if (process.env.NODE_ENV !== "production") globalThis.__loungeSql = sql;
