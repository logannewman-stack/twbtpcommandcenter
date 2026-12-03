// Runs once as each server starts. In the open preview, the built-in database starts filling now,
// alongside the rest of the server, so the first visitor waits less.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("./lib/env");
  if (!env.demo) return;
  const { previewDatabase } = await import("./lib/preview-db");
  previewDatabase().catch((err) => console.error("[lounge] The preview database did not start.", err));
}
