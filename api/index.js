import { authorize, commit, readState, readStateTag, stateTag, uploadPart, readUpload } from "../server/postgres.js";
import { parseCommand, reject, validatePhotos } from "../server/validation.js";

const headers = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};
const maxBytes = 16 * 1024 * 1024;
const partBytes = 1024 * 1024;
const validId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

function result(value, status = 200, tag) {
  // A published map can contain many JPEGs. Stream the JSON past Vercel's buffered response limit.
  const json = JSON.stringify(value);
  const encoder = new TextEncoder();
  let offset = 0;
  const stream = new ReadableStream({
    pull(controller) {
      if (offset === json.length) {
        controller.close();
        return;
      }
      let end = Math.min(offset + 65536, json.length);
      // Keep any UTF-16 surrogate pair intact at a chunk boundary.
      if (end < json.length && /[\uD800-\uDBFF]/.test(json[end - 1])) end++;
      controller.enqueue(encoder.encode(json.slice(offset, end)));
      offset = end;
    },
  });
  return new Response(stream, { status, headers: tag ? { ...headers, ETag: tag } : headers });
}

export default {
  async fetch(request) {
    try {
      const user = await authorize(request.headers.get("Authorization"));
      if (request.method === "POST") {
        const url = new URL(request.url);
        const uploadId = url.searchParams.get("upload");
        if (uploadId) {
          if (user.actor !== "admin") reject("Organizer access required.", 403);
          const part = Number(url.searchParams.get("part") ?? NaN);
          const total = Number(url.searchParams.get("total"));
          if (
            !validId.test(uploadId) ||
            !Number.isInteger(total) || total < 1 || total > 16 ||
            !Number.isInteger(part) || part < 0 || part >= total
          ) reject("Invalid upload part.");
          const bytes = Buffer.from(await request.arrayBuffer());
          if (!bytes.length || bytes.length > partBytes) reject("Upload part is too large.", 413);
          await uploadPart(uploadId, part, total, bytes);
          return result({ ok: true });
        }
        if (!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type") ?? ""))
          reject("Expected JSON.");
        let cmd = parseCommand(await request.text());
        if (cmd.type === "uploaded") {
          if (user.actor !== "admin") reject("Organizer access required.", 403);
          if (!Number.isInteger(cmd.total) || cmd.total < 1 || cmd.total > 16)
            reject("Invalid upload.");
          const original = await readUpload(cmd.requestId, cmd.total);
          if (original.length > maxBytes) reject("Request exceeds 16 MiB.", 413);
          const uploaded = parseCommand(original.toString());
          if (uploaded.requestId !== cmd.requestId || uploaded.type !== "draft")
            reject("Invalid map upload.");
          cmd = uploaded;
        }
        if (
          user.actor !== "admin" &&
          (cmd.eventId !== user.eventId || !["status", "ack", "issue"].includes(cmd.type))
        ) reject("No permission for this action.", 403);
        await validatePhotos(cmd);
        await commit(user, cmd);
      } else if (request.method === "GET") {
        const previousTag = request.headers.get("If-None-Match");
        if (previousTag && previousTag === await readStateTag(user)) {
          return new Response(null, { status: 304, headers: { ...headers, ETag: previousTag } });
        }
      } else reject("Unsupported method.", 405);
      const state = await readState(user);
      return result(state, 200, stateTag(user.actor, state.events));
    } catch (error) {
      if (!error.status) console.error(error);
      return result({
        error: error.status ? error.message : "Server error. Refresh to check your changes.",
      }, error.status || 500);
    }
  },
};
