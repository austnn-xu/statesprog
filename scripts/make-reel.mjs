#!/usr/bin/env node
// Turns the homepage film clips into scroll frames, the way pear.no ships its films.
// Usage: node scripts/make-reel.mjs film-src/clips/01.mp4 film-src/clips/02.mp4 ... [--frames 121] [--trim 0.08] [--join continuous|soft|dots|burn|fade] [--smooth 7]
// Each clip becomes one section of the reel: public/film/<nn>/<width>/f_001.webp ...
// Needs ffmpeg and ffprobe (brew install ffmpeg).
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args.splice(i, 2)[1] : fallback; };
const FRAMES = Number(opt("frames", 121));
const TRIM = Number(opt("trim", 0.08)); // AI clips slow down at the end; drop the tail
const JOIN = opt("join", "continuous");
const SMOOTH = Number(opt("smooth", 7)); // temporal blur: fast flutter (flags, surf) strobes when scrubbed
const clips = args;
if (!clips.length) { console.error("Usage: node scripts/make-reel.mjs clip1.mp4 clip2.mp4 ... [--frames 121] [--trim 0.08] [--join continuous]"); process.exit(1); }
const WIDTHS = [768, 1112, 1600];
const manifestPath = "public/film/manifest.json";
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
for (const d of readdirSync("public/film", { withFileTypes: true })) if (d.isDirectory() && /^\d\d$/.test(d.name)) rmSync(join("public/film", d.name), { recursive: true });

const sections = [];
for (const [n, clip] of clips.entries()) {
  const id = String(n + 1).padStart(2, "0");
  const duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", clip]).toString());
  const keep = duration * (1 - TRIM);
  const tmp = mkdtempSync(join(tmpdir(), "reel-"));
  // Even spacing across the kept part of the clip, one frame per scroll step.
  execFileSync("ffmpeg", ["-v", "error", "-i", clip, "-t", String(keep), "-vf", `${SMOOTH > 1 ? `tmix=frames=${SMOOTH}:weights='${Array.from({ length: SMOOTH }, (_, i) => Math.min(i + 1, SMOOTH - i)).join(" ")}',` : ""}fps=${FRAMES / keep},scale=1600:-2:flags=lanczos`, "-frames:v", String(FRAMES), join(tmp, "f_%03d.png")]);
  const pngs = readdirSync(tmp).filter((f) => f.endsWith(".png")).sort();
  let bytes = 0, size;
  for (const w of WIDTHS) mkdirSync(join("public/film", id, String(w)), { recursive: true });
  for (const [i, png] of pngs.entries()) {
    const src = sharp(join(tmp, png));
    size ||= await src.metadata().then((m) => [m.width, m.height]);
    for (const w of WIDTHS) {
      const info = await sharp(join(tmp, png)).resize(w).webp({ quality: w > 1200 ? 72 : 76, effort: 5 }).toFile(join("public/film", id, String(w), `f_${String(i + 1).padStart(3, "0")}.webp`));
      if (w === 1112) bytes += info.size;
    }
  }
  rmSync(tmp, { recursive: true, force: true });
  const old = manifest.sections?.[n] || {};
  sections.push({ id, count: pngs.length, size, weight: old.weight ?? 1, join: old.join ?? JOIN, focus: old.focus ?? 0.5 });
  console.log(`${id}: ${pngs.length} frames from ${clip}, ${(bytes / 1e6).toFixed(1)} MB at 1112px`);
}
manifest.widths = WIDTHS;
manifest.sections = sections;
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
