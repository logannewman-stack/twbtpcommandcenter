/**
 * Any database that is not on this machine (Supabase in production) is reached over an
 * encrypted connection, whether or not the pasted connection string asks for one.
 */
export function sslFor(url: string): "require" | false {
  if (/[?&]sslmode=/.test(url)) return false; // the string says what it wants; postgres.js reads it
  try {
    const host = new URL(url).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "" ? false : "require";
  } catch {
    return false;
  }
}
