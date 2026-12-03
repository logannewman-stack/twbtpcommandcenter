import "server-only";
import sharp from "sharp";
import { randomToken } from "./crypto";
import { putFile } from "./storage";

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const MAX_EDGE = 2000;

/**
 * Store a photo from a phone: turn it upright, resize to 2000px on the long edge, save as JPEG,
 * and drop the metadata (phone photos carry the location they were taken).
 */
export async function savePhoto(file: File, folder: string): Promise<string> {
  if (!file || file.size === 0) throw new Error("Please choose a photo.");
  if (file.size > MAX_PHOTO_BYTES) throw new Error("That photo is a little large. Please choose one under 10 MB.");
  if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) {
    throw new Error("Please choose a photo (JPEG, PNG or HEIC).");
  }
  const input = Buffer.from(await file.arrayBuffer());
  let out: Buffer;
  try {
    out = await sharp(input, { failOn: "none" })
      .rotate()
      .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  } catch {
    throw new Error("We couldn't read that photo. Please try a JPEG or PNG.");
  }
  return putFile(`${folder}/${randomToken(12)}.jpg`, out, "image/jpeg");
}

/** Small square profile photo. */
export async function saveAvatar(file: File, memberId: string): Promise<string> {
  if (file.size > MAX_PHOTO_BYTES) throw new Error("That photo is a little large. Please choose one under 10 MB.");
  const input = Buffer.from(await file.arrayBuffer());
  const out = await sharp(input, { failOn: "none" })
    .rotate()
    .resize({ width: 400, height: 400, fit: "cover" })
    .jpeg({ quality: 85 })
    .toBuffer();
  return putFile(`avatars/${memberId}/${randomToken(8)}.jpg`, out, "image/jpeg");
}
