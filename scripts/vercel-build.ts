// Runs before `next build` on Vercel (package.json "vercel-build").
// On a production deploy with a database configured, it brings the database up to date:
// new migrations, the program content and Leah's admin account. Both steps are safe to
// rerun on every deploy and never overwrite anything Leah has edited. If either step fails,
// the build stops and the site that is already live keeps running.
import { execFileSync } from "node:child_process";
import { databaseUrlFromEnv } from "../src/lib/db-config";

const isProduction = process.env.VERCEL_ENV === "production";
const hasDatabase = Boolean(databaseUrlFromEnv());

if (!isProduction) {
  console.log(`[lounge] ${process.env.VERCEL_ENV ?? "local"} build: leaving the database alone.`);
} else if (!hasDatabase) {
  console.log("[lounge] No database is connected in Vercel yet (DATABASE_URL or POSTGRES_URL), so there is nothing to prepare.");
  console.log("[lounge] The site opens as a preview: anyone with the link looks around with sample women, no sign in.");
  console.log("[lounge] Connect a database and redeploy to turn the preview off. See README, Going live.");
} else {
  for (const script of ["scripts/migrate.ts", "scripts/seed.ts"]) {
    console.log(`[lounge] Running ${script}`);
    execFileSync(process.execPath, ["--import", "tsx", script], { stdio: "inherit", env: process.env });
  }
}
