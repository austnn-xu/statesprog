import React, { useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import "../styles/film.css";

// The homepage film, built like pear.no: AI-generated clips cut into WebP frame reels
// (scripts/make-reel.mjs), scrubbed by scroll and drawn with WebGL (grain and shader joins).
const CHAPTERS = ["The shore", "The crew", "The stations", "The day"];
const JOIN = 0.18; // share of a section spent on a shader join into the next one
const MODES = { fade: 0, soft: 0, dots: 1, burn: 2 };
const JOIN_LEN = { soft: 0.06 };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function Words({ text, as: Tag = "span", offset = 0, className, id }) {
  return (
    <Tag className={className} id={id} aria-label={text}>
      {text.split(" ").map((word, i) => (
        <React.Fragment key={i}>
          <span className="film-word" aria-hidden="true" style={{ "--i": i + offset }}>{word}</span>{" "}
        </React.Fragment>
      ))}
    </Tag>
  );
}

// Inertial scrolling for the whole homepage, so the film and text glide.
function useSmoothScroll() {
  const lenis = useRef(null);
  useEffect(() => {
    if (reduced()) return;
    const l = new Lenis({ lerp: 0.06, wheelMultiplier: 0.6, touchMultiplier: 1, anchors: true });
    lenis.current = l;
    let raf = requestAnimationFrame(function loop(t) { l.raf(t); raf = requestAnimationFrame(loop); });
    return () => { cancelAnimationFrame(raf); l.destroy(); lenis.current = null; };
  }, []);
  return lenis;
}

const VERT = "attribute vec2 p; varying vec2 uv; void main() { uv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }";
const FRAG = `precision mediump float;
varying vec2 uv;
uniform sampler2D uA, uB;
uniform vec2 uRes, uResA, uResB;
uniform float uMix, uTime, uGrain, uFocusA, uFocusB, uScale, uSplit, uDpr;
uniform vec4 uCard[4], uCardInfo[4];
uniform int uMode;
vec2 cover(vec2 u, vec2 tex, float fx) {
  float sr = uRes.x / uRes.y, tr = tex.x / tex.y;
  vec2 s = sr > tr ? vec2(1., tr / sr) : vec2(sr / tr, 1.);
  return (1. - s) * vec2(fx, .5) + u * s;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
}
float sdBox(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
void main() {
  // Liquid glass: each station card is a lens that bends the painting behind it.
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y), bend = vec2(0.);
  float glass = 0., rim = 0., tint = 0., fringe = 0., light = 0.;
  for (int i = 0; i < 4; i++) {
    vec4 cd = uCard[i], info = uCardInfo[i];
    if (info.x <= 0.) continue;
    vec2 hb = cd.zw * .5, ctr = cd.xy + hb;
    float r = info.z, dd = sdBox(px - ctr, hb, r);
    if (dd > 1.5 * uDpr) continue;
    vec2 n = normalize(vec2(sdBox(px - ctr + vec2(1., 0.), hb, r) - sdBox(px - ctr - vec2(1., 0.), hb, r),
                            sdBox(px - ctr + vec2(0., 1.), hb, r) - sdBox(px - ctr - vec2(0., 1.), hb, r)) + 1e-5);
    float inside = 1. - smoothstep(-.5 * uDpr, .5 * uDpr, dd);
    float bevel = 16. * uDpr, e = clamp(-dd / bevel, 0., 1.);
    float lens = pow(1. - e, 2.4);
    // Pull the edge inward like a thick lens, and magnify the middle a little.
    bend += inside * info.x * (n * lens * 14. * uDpr + (ctr - px) * .035);
    fringe += inside * info.x * lens;
    glass = max(glass, inside * info.x);
    tint = max(tint, inside * info.x * info.y);
    light += inside * info.x * (1. - e) * max(0., dot(n, normalize(vec2(-.6, -1.)))) * .5;
    float edge = (1. - smoothstep(0., 1.6 * uDpr, abs(dd)));
    rim += edge * info.x * (.25 + .75 * max(0., dot(n, normalize(vec2(-.7, -1.)))) + .35 * max(0., dot(n, normalize(vec2(.7, 1.)))));
  }
  vec2 q = (uv - bend / uRes - .5) / uScale + .5;
  vec2 ca = cover(q, uResA, uFocusA), cb = cover(q, uResB, uFocusB), o = (q - .5) * uSplit + bend / uRes * fringe * .12;
  // A touch of lens fringing while the film is moving fast.
  vec3 a = vec3(texture2D(uA, ca + o).r, texture2D(uA, ca).g, texture2D(uA, ca - o).b), c = a;
  if (uMix > 0.) {
    vec3 b = vec3(texture2D(uB, cb + o).r, texture2D(uB, cb).g, texture2D(uB, cb - o).b);
    if (uMode == 1) {
      // Halftone join: the next shot arrives as a field of growing ink dots.
      float cell = 10.;
      vec2 g = floor(gl_FragCoord.xy / cell), f = fract(gl_FragCoord.xy / cell) - .5;
      float lum = dot(b, vec3(.299, .587, .114));
      float r = clamp(uMix * 1.7 - hash(g) * .5 - (1. - lum) * .2, 0., 1.);
      float m = 1. - smoothstep(r * .74 - .05, r * .74, length(f));
      c = mix(a, b, clamp(m + smoothstep(.72, 1., uMix), 0., 1.));
    } else if (uMode == 2) {
      // Burn join: a ragged, glowing seam eats across the frame.
      float n = noise(uv * vec2(7., 4.5)) * .16 + noise(uv * vec2(34., 22.)) * .045;
      float e = uv.x * .8 + (1. - uv.y) * .2 + n - (uMix * 1.35 - .2);
      c = mix(b, a, smoothstep(-.004, .004, e));
      float edge = exp(-abs(e) * 95.);
      c = mix(c, c * .25, smoothstep(.0, .03, e) * (1. - smoothstep(.03, .07, e)) * .8);
      c += vec3(1., .52, .16) * edge * 1.1 + vec3(1., .82, .5) * exp(-abs(e) * 320.) * .6;
    } else c = mix(a, b, uMix);
  }
  // Glass body: barely frosted, slightly deeper so text reads, a warm tint for a short station.
  c = mix(c, c * .78 + .03, glass);
  c = mix(c, c * vec3(1.18, .92, .78), tint * .55);
  c += light * .12 + rim * .55;
  c += (hash(uv * uRes + fract(uTime * 7.3) * 113.) - .5) * uGrain;
  gl_FragColor = vec4(c, 1.);
}`;

function makeRenderer(canvas) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!gl) {
    const g = canvas.getContext("2d");
    return {
      draw({ a, mix, b }) {
        const W = canvas.width, H = canvas.height;
        const one = (img, alpha) => { if (!img) return; const iw = img.videoWidth || img.naturalWidth || img.width, ih = img.videoHeight || img.naturalHeight || img.height; const s = Math.max(W / iw, H / ih); g.globalAlpha = alpha; g.drawImage(img, (W - iw * s) / 2, (H - ih * s) / 2, iw * s, ih * s); };
        one(a, 1); if (mix > 0) one(b, mix); g.globalAlpha = 1;
      },
    };
  }
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n) => gl.getUniformLocation(prog, n);
  const tex = [0, 1].map((i) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 17, 13, 255]));
    return { t, src: null };
  });
  gl.uniform1i(u("uA"), 0); gl.uniform1i(u("uB"), 1);
  const upload = (i, img, live) => {
    if (!img || (tex[i].src === img && !live)) return;
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i].t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    tex[i].src = img;
  };
  const size = (img) => [img?.videoWidth || img?.naturalWidth || 16, img?.videoHeight || img?.naturalHeight || 9];
  return {
    draw({ a, b, mix, mode, time, grain, focusA, focusB, liveA, scale = 1, split = 0, cards = null }) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      upload(0, a, liveA); if (mix > 0 && b) upload(1, b, false);
      gl.uniform2f(u("uRes"), canvas.width, canvas.height);
      gl.uniform2f(u("uResA"), ...size(a)); gl.uniform2f(u("uResB"), ...size(b));
      gl.uniform1f(u("uMix"), mix); gl.uniform1i(u("uMode"), mode); gl.uniform1f(u("uTime"), time);
      gl.uniform1f(u("uGrain"), grain); gl.uniform1f(u("uFocusA"), focusA); gl.uniform1f(u("uFocusB"), focusB);
      gl.uniform1f(u("uScale"), scale); gl.uniform1f(u("uSplit"), split);
      const box = new Float32Array(16), info = new Float32Array(16);
      (cards || []).slice(0, 4).forEach((cd, i) => { box.set(cd.rect, i * 4); info.set([cd.on, cd.tint, cd.radius, 0], i * 4); });
      gl.uniform4fv(u("uCard"), box); gl.uniform4fv(u("uCardInfo"), info); gl.uniform1f(u("uDpr"), canvas.width / canvas.clientWidth || 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}

export default function FilmHero({ action }) {
  const section = useRef(null), stage = useRef(null), canvas = useRef(null);
  const markerEls = useRef([]), panelEls = useRef([]), railEls = useRef([]);
  const api = useRef({});
  const lenis = useSmoothScroll();
  const [film, setFilm] = useState(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(0);
  const [covered, setCovered] = useState(false);
  const [still] = useState(reduced);

  useEffect(() => {
    let alive = true;
    fetch("/film/manifest.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => {
        if (!alive) return;
        if (Array.isArray(m?.sections) && m.sections.length && m.sections.every((s) => s.count > 0) && m.chapters?.length === 4) setFilm(m);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => (alive = false);
  }, []);

  useEffect(() => {
    if (!film) return;
    const secs = film.sections;
    const weights = secs.map((s) => s.weight ?? 1);
    const total = weights.reduce((n, x) => n + x, 0);
    const starts = secs.map((_, i) => weights.slice(0, i).reduce((n, x) => n + x, 0) / total);
    const render = makeRenderer(canvas.current);
    const frames = secs.map((s) => new Array(s.count).fill(null));
    const state = secs.map((s) => new Uint8Array(s.count)); // 0 waiting, 1 loading, 2 ready
    const tries = secs.map((s) => new Uint8Array(s.count));
    let w = 0, h = 0, dpr = 1, width = 1112, raf = 0, visible = true, cancelled = false;
    let pos = still ? 1 : 0, readyAt = 0, lastCovered = null, order = [], orderKey = "";
    let video = null, lastP = 0, lastT = 0, speed = 0, cards = [];

    const resize = () => {
      w = stage.current.clientWidth; h = stage.current.clientHeight;
      dpr = Math.min(window.innerWidth <= 820 ? 1.5 : 2, window.devicePixelRatio || 1);
      canvas.current.width = Math.round(w * dpr); canvas.current.height = Math.round(h * dpr);
      const need = Math.max(w, h * 4 / 3) * dpr * 0.72;
      const next = film.widths.find((x) => x >= need) || film.widths.at(-1);
      if (!width || next > width) width = next; // only ever step up, so loaded frames stay valid
    };
    resize();
    const url = (s, i) => `/film/${secs[s].id}/${width}/f_${String(i + 1).padStart(3, "0")}.webp`;

    // Where the playhead is: section, frame, and how far into the join with the next section.
    const locate = (q) => {
      const s = Math.max(0, starts.findLastIndex((st) => q >= st - 1e-9));
      const local = clamp((q - starts[s]) / (weights[s] / total));
      const joins = s < secs.length - 1 && secs[s].join !== "continuous";
      const span = JOIN_LEN[secs[s].join] ?? JOIN;
      const body = joins ? 1 - span : 1;
      const exact = clamp(local / body) * (secs[s].count - 1);
      const f = Math.min(secs[s].count - 1, Math.floor(exact));
      const mix = joins ? ease(clamp((local - body) / span)) : 0;
      return { s, f, frac: exact - f, local, mix };
    };

    // Loading, coarse to fine: every 32nd frame first, then 16, 8, 4, 2, 1,
    // always starting with the frames around the playhead.
    const plan = (s, f) => {
      const list = [], add = (x, i) => { if (i >= 0 && i < secs[x].count && state[x][i] === 0) list.push([x, i]); };
      for (let d = 0; d <= 40; d++) { add(s, f + d); if (d <= 16) add(s, f - d); }
      if (s + 1 < secs.length) for (let i = 0; i < 6; i++) add(s + 1, i);
      const near = secs.map((_, i) => i).sort((a, b) => Math.abs(a - s) - Math.abs(b - s));
      for (const step of [32, 16, 8, 4, 2, 1]) for (const x of near) for (let i = 0; i < secs[x].count; i += step) add(x, i);
      return list;
    };
    const firstBatch = [];
    for (let i = 0; i < secs[0].count; i += 8) firstBatch.push(i);
    let firstDone = 0;
    const next = () => {
      while (order.length) { const [s, i] = order.shift(); if (state[s][i] === 0) return [s, i]; }
      return null;
    };
    const worker = async () => {
      while (!cancelled) {
        const job = next();
        if (!job) { await new Promise((r) => setTimeout(r, 90)); continue; }
        const [s, i] = job;
        state[s][i] = 1;
        const img = new Image();
        img.decoding = "async";
        img.src = url(s, i);
        try {
          await img.decode();
          frames[s][i] = img; state[s][i] = 2;
          if (s === 0 && i % 8 === 0 && !readyAt) {
            firstDone++;
            setLoaded(Math.round((firstDone / firstBatch.length) * 100));
            if (firstDone >= firstBatch.length) readyAt = performance.now();
          }
        } catch {
          state[s][i] = ++tries[s][i] < 3 ? 0 : 2;
          if (state[s][i] === 0) orderKey = "";
        }
      }
    };
    if (still) { order = [[secs.length - 1, secs.at(-1).count - 1]]; readyAt = 1; setLoaded(100); }
    else order = [...firstBatch.map((i) => [0, i]), ...plan(0, 0)];
    for (let k = 0; k < 10; k++) worker();
    setTimeout(() => { if (!readyAt) { readyAt = performance.now(); setLoaded(100); } }, 9000);

    // An optional living opening shot that plays before you scroll, then hands over to frame one.
    if (film.loop && !still) {
      video = Object.assign(document.createElement("video"), { src: film.loop, muted: true, loop: true, playsInline: true, preload: "auto" });
      video.playbackRate = 0.8; // slower, calmer tide
      video.play().catch(() => {});
    }

    // The frame to show for index i: the closest loaded frame at or before it, so the picture
    // never jumps ahead and back while frames stream in. Only if nothing earlier exists, look after.
    const nearest = (s, i) => {
      const list = frames[s];
      for (let k = i; k >= 0; k--) if (list[k]) return list[k];
      for (let k = i + 1; k < list.length; k++) if (list[k]) return list[k];
      return null;
    };
    const chapters = film.chapters, marks = film.markers;
    api.current.jump = (c) => {
      const box = section.current;
      const top = box.offsetTop + Math.min(0.999, chapters[c].at + (c ? 0.03 : 0)) * (box.offsetHeight - h);
      lenis.current ? lenis.current.scrollTo(top, { duration: 2.4 }) : window.scrollTo({ top, behavior: "smooth" });
    };

    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      if (!visible) return;
      const box = section.current.getBoundingClientRect();
      const p = still ? 1 : clamp(-box.top / Math.max(1, box.height - h));
      pos += (p - pos) * (lenis.current ? 0.22 : 0.12);
      const dt = Math.max(1, now - (lastT || now)) / 1000;
      speed += (Math.abs(p - lastP) / dt - speed) * 0.08;
      lastP = p; lastT = now;
      if (Math.abs(p - pos) < 1e-5) pos = p;
      const at = locate(Math.min(pos, 0.99999));
      const key = `${at.s}:${at.f}`;
      if (key !== orderKey) { orderKey = key; order = plan(at.s, at.f); }


      const frameA = nearest(at.s, at.f);
      const useVideo = video && video.readyState >= 2 && pos < 0.02;
      const bridge = useVideo ? ease(clamp(pos / 0.02)) : 0;
      // Between joins, blend each frame into the next so the film never steps.
      const lastFrame = at.f >= secs[at.s].count - 1;
      // Blend into the next frame only when both it and the current frame are really loaded.
      const exactA = frames[at.s][at.f];
      const neighbour = lastFrame ? (at.s + 1 < secs.length ? frames[at.s + 1][0] : null) : frames[at.s][at.f + 1];
      const between = at.mix > 0 || !exactA ? null : neighbour;
      const motion = clamp(speed * 6);
      render.draw({
        a: useVideo ? video : frameA,
        liveA: useVideo,
        b: useVideo ? nearest(0, 0) : at.mix > 0 ? nearest(at.s + 1, 0) : between,
        mix: useVideo ? bridge : at.mix > 0 ? at.mix : between ? at.frac : 0,
        mode: useVideo || at.mix === 0 ? 0 : MODES[secs[at.s].join] ?? 0,
        scale: 1,
        split: motion * 0.0025,
        cards,
        time: now / 1000,
        grain: 0.07,
        focusA: secs[at.s].focus ?? 0.5,
        focusB: secs[Math.min(at.s + 1, secs.length - 1)].focus ?? 0.5,
      });

      // Text follows the scroll, word by word, in and out.
      let active = 0, best = -1;
      chapters.forEach((ch, c) => {
        const inV = still ? (c === 0 ? 1 : 0) : c === 0 ? ease(clamp((now - (readyAt || now) - 300) / 1300)) : clamp((pos - ch.at) / 0.045);
        const outV = still || c === chapters.length - 1 ? 0 : clamp((pos - (ch.at + ch.len)) / 0.035);
        const el = panelEls.current[c];
        if (el) {
          el.style.setProperty("--in", inV.toFixed(3));
          el.style.setProperty("--out", outV.toFixed(3));
          const live = inV > 0.6 && outV < 0.3;
          if (el.inert === live) el.inert = !live;
        }
        if (inV - outV > best) { best = inV - outV; active = c; }
      });
      active = Math.max(0, chapters.findLastIndex((ch) => pos >= ch.at - 0.01));
      railEls.current.forEach((b, i) => b && (i === active ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));

      // Station markers sit on the frame for one stretch of the film.
      if (marks) {
        const inRange = pos >= marks.from && pos <= marks.to;
        const show = inRange ? ease(clamp((pos - marks.from) / 0.03)) * ease(clamp((marks.to - pos) / 0.03)) : 0;
        const full = still || pos >= marks.coverAt;
        if (full !== lastCovered) { lastCovered = full; setCovered(full); }
        const img = frameA, iw = img?.naturalWidth || 16, ih = img?.naturalHeight || 9;
        const scale = Math.max(w / iw, h / ih), dw = iw * scale, dh = ih * scale;
        const ox = (w - dw) * (secs[at.s].focus ?? 0.5), oy = (h - dh) / 2;
        marks.items.forEach((m, i) => {
          const el = markerEls.current[i];
          if (!el) return;
          const x = ox + m.x * dw, y = oy + m.y * dh;
          el.style.transform = `translate3d(${x}px, ${y + (1 - show) * 12}px, 0)`;
          el.style.opacity = x > 40 && x < w - 150 ? clamp(show * 1.4 - i * 0.1) : 0;
        });
        const sb = stage.current.getBoundingClientRect();
        cards = marks.items.map((m, i) => {
          const el = markerEls.current[i], card = el?.querySelector("span");
          if (!card) return { rect: [0, 0, 0, 0], on: 0, tint: 0, radius: 0 };
          const r = card.getBoundingClientRect();
          return { rect: [(r.left - sb.left) * dpr, (r.top - sb.top) * dpr, r.width * dpr, r.height * dpr], on: Number(el.style.opacity) || 0, tint: el.dataset.short === "true" ? 1 : 0, radius: 18 * dpr };
        });
      }
      stage.current.style.setProperty("--progress", pos.toFixed(4));
      stage.current.style.setProperty("--cue", (1 - clamp(pos * 30)).toFixed(3));
    };
    // Magnetic key moments: when scrolling settles near one, glide onto its exact frame.
    const stops = film.stops || [];
    let settle = 0, snapping = false, lastQ = 0, dir = 0;
    const topFor = (q) => section.current.offsetTop + q * (section.current.offsetHeight - h);
    const onScroll = () => {
      clearTimeout(settle);
      if (snapping || still || !stops.length) return;
      const box0 = section.current.getBoundingClientRect();
      const q0 = -box0.top / Math.max(1, box0.height - h);
      if (Math.abs(q0 - lastQ) > 1e-4) { dir = Math.sign(q0 - lastQ); lastQ = q0; }
      settle = setTimeout(() => {
        const box = section.current.getBoundingClientRect();
        const q = -box.top / Math.max(1, box.height - h);
        if (q < 0 || q > 1 || !dir) return;
        // Only ever carry the film forward in the direction you were scrolling, never pull it back.
        const ahead = stops.filter((s0) => (s0 - q) * dir > 0.002 && Math.abs(s0 - q) < 0.03);
        if (!ahead.length) return;
        const near = ahead.reduce((best, s0) => (Math.abs(s0 - q) < Math.abs(best - q) ? s0 : best));
        snapping = true;
        const done = () => { snapping = false; };
        if (lenis.current) lenis.current.scrollTo(topFor(near), { duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4), onComplete: done });
        else { window.scrollTo({ top: topFor(near), behavior: "smooth" }); setTimeout(done, 900); }
      }, 170);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    raf = requestAnimationFrame(tick);
    const ro = new ResizeObserver(resize); ro.observe(stage.current);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting)); io.observe(section.current);
    return () => { cancelled = true; clearTimeout(settle); window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); video?.pause(); };
  }, [film, still, lenis]);

  const length = film ? Math.round(film.sections.reduce((n, s) => n + (s.weight ?? 1), 0) * 480 + 100) : 100;
  const markers = film?.markers?.items || [];
  const panels = [
    <>
      <Words as="h1" id="home-title" text="Everyone in the right place." />
      <Words as="p" offset={4} text="Map your event, assign your volunteers, and keep them in step when plans change." />
      <div className="film-actions">{action}</div>
    </>,
    <><Words as="h2" text="Bring the crew." /><Words as="p" offset={3} text="Schedule shifts and see who has confirmed before anyone arrives." /></>,
    <><Words as="h2" text="Mark every station." /><Words as="p" offset={3} text="Pin each station on your venue plan. When one runs short, you see it at once." /></>,
    <>
      <Words as="h2" text="Adapt on the day." />
      <Words as="p" offset={3} text="Move someone over in a tap. Their phone shows the new place and the way there." />
      <div className="film-actions">{action}</div>
    </>,
  ];

  return (
    <section className="film" ref={section} style={{ "--film-length": `${length}vh` }} aria-labelledby="home-title">
      <div className="film-stage" ref={stage}>
        <canvas ref={canvas} aria-hidden="true" />
        <div className="film-frame" aria-hidden="true" />
        {markers.map((m, i) => (
          <div key={m.label} className="film-marker" ref={(el) => (markerEls.current[i] = el)} data-short={m.have < m.need && !covered} data-align={m.align || "center"} style={{ "--lift": `${m.lift ?? 64}px` }} aria-hidden="true">
            <i />
            <span>
              <strong>{m.label}</strong>
              <small>{m.have < m.need && !covered ? `${m.have} of ${m.need} here, needs one more` : `${m.need} of ${m.need} here`}</small>
            </span>
          </div>
        ))}
        <div className="film-copy">
          {panels.map((panel, i) => (
            <div key={i} className="film-panel" ref={(el) => (panelEls.current[i] = el)} style={{ "--in": !i && failed ? 1 : 0, "--out": 0 }}>{panel}</div>
          ))}
        </div>
        {film && !still && (
          <nav className="film-rail" aria-label="Film chapters">
            {CHAPTERS.map((label, i) => (
              <button key={label} type="button" ref={(el) => (railEls.current[i] = el)} onClick={() => api.current.jump?.(i)}>{label}</button>
            ))}
          </nav>
        )}
        {film && !still && <p className="film-cue" aria-hidden="true">Scroll</p>}
        <div className="film-curtain" data-up={failed || loaded >= 100} aria-hidden="true">
          <span className="film-curtain-mark">StationWise</span>
          <span className="film-curtain-count">The film is loading {loaded}%</span>
        </div>
        <p className="film-sr" role="status">{covered ? "Every station is covered." : ""}</p>
      </div>
    </section>
  );
}

// A statement whose words light up as you scroll past it.
export function Statement({ text }) {
  const box = useRef(null);
  useEffect(() => {
    if (reduced()) { box.current.style.setProperty("--lit", 999); return; }
    let raf = requestAnimationFrame(function loop() {
      raf = requestAnimationFrame(loop);
      const r = box.current.firstElementChild.getBoundingClientRect(), vh = window.innerHeight;
      const p = clamp((vh * 0.82 - r.top) / (vh * 0.55));
      box.current.style.setProperty("--lit", (p * (text.split(" ").length + 2)).toFixed(2));
    });
    return () => cancelAnimationFrame(raf);
  }, [text]);
  return (
    <section className="film-statement" ref={box}>
      <p aria-label={text}>
        {text.split(" ").map((word, i) => (
          <React.Fragment key={i}><span aria-hidden="true" style={{ "--i": i }}>{word}</span>{" "}</React.Fragment>
        ))}
      </p>
    </section>
  );
}
