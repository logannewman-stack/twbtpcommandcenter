import postgres from "postgres";
import { env } from "./env";

// One shared connection pool per server instance. On Vercel, point DATABASE_URL at the
// Supabase transaction pooler (port 6543); prepared statements are off for that reason.
declare global {
  var __loungeSql: postgres.Sql | undefined;
}

function create() {
  const { url, ssl } = env.database;
  return postgres(url, {
    max: process.env.NODE_ENV === "production" ? 5 : 10,
    prepare: false,
    ssl,
    idle_timeout: 20,
    transform: { undefined: null },
  });
}

export const sql: postgres.Sql = globalThis.__loungeSql ?? create();
if (process.env.NODE_ENV !== "production") globalThis.__loungeSql = sql;
