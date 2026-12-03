// Makes the open preview's head start (see SNAPSHOT_FILE in src/lib/preview-db.ts): an empty
// Postgres with the tables and the year's program, saved to .preview/base.tar.gz for the build
// to include. The preview works without it, only slower to open the first time.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { SNAPSHOT_FILE, makePreviewSnapshot } from "../src/lib/preview-db";

async function main() {
  const began = Date.now();
  const bytes = await makePreviewSnapshot();
  await mkdir(path.dirname(SNAPSHOT_FILE), { recursive: true });
  await writeFile(SNAPSHOT_FILE, bytes);
  console.log(`[lounge] Preview snapshot saved (${Math.round(bytes.length / 1024)} KB, ${Date.now() - began} ms).`);
}

main().then(
  () => process.exit(0), // the database's socket server would otherwise keep the script running
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
