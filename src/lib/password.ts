// Passwords, stored only as a slow, salted scrypt hash. Pure node:crypto, so nothing to install.
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";

export { PASSWORD_MAX, PASSWORD_MIN, passwordProblem } from "./password-rules";

const N = 16384; // CPU and memory cost
const R = 8;
const P = 1;
const KEYLEN = 32;
const MAX_MEM = 64 * 1024 * 1024;

function scrypt(password: string, salt: Buffer, n: number, r: number, p: number, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password.normalize("NFKC"), salt, keylen, { N: n, r, p, maxmem: MAX_MEM }, (err, key) => (err ? reject(err) : resolve(key))),
  );
}

/** "scrypt$16384$8$1$<salt>$<hash>", both base64url. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, N, R, P, KEYLEN);
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored) {
    // Still do the work, so a missing account takes as long as a wrong password.
    await scrypt(password, randomBytes(16), N, R, P, KEYLEN);
    return false;
  }
  const [alg, n, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64url");
  const got = await scrypt(password, Buffer.from(salt, "base64url"), Number(n), Number(r), Number(p), want.length);
  return got.length === want.length && timingSafeEqual(got, want);
}
