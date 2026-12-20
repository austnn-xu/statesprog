import { timingSafeEqual } from "node:crypto";
import sharp from "sharp";

export function reject(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

export function sameSecret(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function parseCommand(text) {
  let cmd;
  try {
    cmd = JSON.parse(text);
  } catch {
    reject("Invalid JSON.");
  }
  if (
    typeof cmd?.requestId !== "string" ||
    !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(cmd.requestId)
  )
    reject("Expected a unique request ID.");
  return cmd;
}

// Decode photos before taking the database write lock so image work does not block other writes.
export async function validatePhotos(cmd) {
  if (cmd.type !== "draft" || !Array.isArray(cmd.zones)) return;
  if (cmd.zones.length > 24) reject("Use up to 24 locations.");
  for (const zone of cmd.zones) {
    if (!zone?.photo) continue;
    const prefix = "data:image/jpeg;base64,";
    if (typeof zone.photo !== "string" || !zone.photo.startsWith(prefix))
      reject("Expected a JPEG photo.");
    const bytes = Buffer.from(zone.photo.slice(prefix.length), "base64");
    if (
      bytes.length > 500000 ||
      bytes.length < 3 ||
      bytes.readUIntBE(0, 3) !== 0xffd8ff
    )
      reject("Use a JPEG up to 500 KB.");
    try {
      await sharp(bytes, { limitInputPixels: 16000000, failOn: "warning" })
        .resize(1, 1)
        .raw()
        .toBuffer();
    } catch {
      reject("Use a readable JPEG of at most 16 megapixels.");
    }
  }
}

