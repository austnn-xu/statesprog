import React, { useEffect, useRef, useState } from "react";
import { Check, Layers, Pause, Play } from "lucide-react";

const spriteUrls = Object.values(import.meta.glob("../assets/crowd/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
}));

// Each pair is an example of the organizer and volunteer using the real app.
const dialogue = [
  { role: "Organizer", text: "I’ve moved you to Dune Sweep.", update: "Assignment updated" },
  { role: "Volunteer", text: "Got it. I see the new directions!", update: "Directions available" },
  { role: "Volunteer", text: "I’m at the check-in tent.", update: "Arrival reported" },
  { role: "Organizer", text: "Check-in is fully covered now.", update: "Station coverage updated" },
  { role: "Volunteer", text: "We’re running low on gloves.", update: "Help request received" },
  { role: "Organizer", text: "I’ve seen your request. On it!", update: "Request acknowledged" },
  { role: "Organizer", text: "Your next shift starts at 11.", update: "Shift details available" },
  { role: "Volunteer", text: "I’ve confirmed my assignment.", update: "Assignment acknowledged" },
];

const randomBetween = (min, max) => min + Math.random() * (max - min);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const choose = (items) => items[Math.floor(Math.random() * items.length)];

function loadSprite(url) {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

function createPeople(width, height, sprites) {
  const mobile = width < 700;
  const rows = [
    { top: 0.29, height: mobile ? 155 : 190, spacing: mobile ? 125 : 154, opacity: 0.38 },
    { top: 0.41, height: mobile ? 195 : 236, spacing: mobile ? 150 : 192, opacity: 0.67 },
    { top: 0.53, height: mobile ? 230 : 284, spacing: mobile ? 150 : 220, opacity: 1 },
  ];
  return rows.flatMap((row, depth) => {
    const count = Math.ceil(width / row.spacing) + 1;
    const gap = (width + row.spacing) / count;
    return Array.from({ length: count }, (_, index) => {
      const image = sprites[(index + depth * 3) % sprites.length];
      const size = row.height * randomBetween(0.9, 1.12);
      return {
        image,
        width: size * image.naturalWidth / image.naturalHeight,
        height: size,
        x: -gap / 2 + gap * index + randomBetween(-gap * 0.13, gap * 0.13),
        y: height * row.top + randomBetween(-12, 12),
        direction: depth === 1 ? -1 : 1,
        speed: randomBetween(20, 31) + depth * 8,
        phase: randomBetween(0, Math.PI * 2),
        opacity: row.opacity,
        depth,
        targeted: false,
        lastTargeted: -Infinity,
      };
    });
  });
}

function headPosition(person, elapsed) {
  const bob = Math.sin(elapsed * 7 + person.phase) * (2 + person.depth);
  return { x: person.x, y: person.y + person.height * 0.22 + bob, bob };
}

function drawScenery(ctx, width, height) {
  const scale = width < 700 ? 0.66 : 1;
  const ground = height * 0.56;
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.fillStyle = "#dce8d8";
  ctx.beginPath();
  ctx.moveTo(0, ground - 10);
  ctx.bezierCurveTo(width * 0.25, ground - 52, width * 0.32, ground + 15, width * 0.56, ground - 18);
  ctx.bezierCurveTo(width * 0.79, ground - 57, width * 0.9, ground - 8, width, ground - 23);
  ctx.lineTo(width, height);
  ctx.lineTo(0, height);
  ctx.closePath();
  ctx.fill();

  function tree(x, size) {
    ctx.save();
    ctx.translate(x, ground + 8);
    ctx.scale(size * scale, size * scale);
    ctx.strokeStyle = "#a2b8a2";
    ctx.lineWidth = 2.2;
    ctx.fillStyle = "#d8e7d4";
    ctx.beginPath();
    ctx.moveTo(-16, -42);
    ctx.bezierCurveTo(-68, -49, -72, -103, -39, -115);
    ctx.bezierCurveTo(-44, -161, 16, -185, 39, -142);
    ctx.bezierCurveTo(82, -138, 84, -77, 51, -64);
    ctx.bezierCurveTo(45, -35, 14, -31, -16, -42);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(3, 0);
    ctx.quadraticCurveTo(0, -54, 7, -119);
    ctx.moveTo(4, -73);
    ctx.lineTo(-26, -99);
    ctx.moveTo(7, -94);
    ctx.lineTo(31, -119);
    ctx.stroke();
    ctx.restore();
  }

  function tent(x, size, accent) {
    ctx.save();
    ctx.translate(x, ground + 1);
    ctx.scale(size * scale, size * scale);
    ctx.strokeStyle = "#9cb5a1";
    ctx.lineWidth = 1.8;
    ctx.fillStyle = "#e8efe1";
    ctx.beginPath();
    ctx.moveTo(-96, -86);
    ctx.lineTo(-96, 4);
    ctx.lineTo(96, 4);
    ctx.lineTo(96, -86);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#cae0cb";
    ctx.beginPath();
    ctx.moveTo(-113, -86);
    ctx.quadraticCurveTo(-47, -108, 0, -150);
    ctx.quadraticCurveTo(48, -109, 113, -86);
    ctx.lineTo(100, -78);
    ctx.lineTo(-100, -78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, -150);
    ctx.quadraticCurveTo(-12, -110, -37, -83);
    ctx.lineTo(38, -83);
    ctx.quadraticCurveTo(11, -111, 0, -150);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-24, 4);
    ctx.lineTo(-24, -69);
    ctx.lineTo(28, -69);
    ctx.lineTo(28, 4);
    ctx.stroke();
    ctx.restore();
  }

  tree(width * 0.055, 1.22);
  tree(width * 0.94, 1.16);
  tent(width * 0.25, 1.05, "#e8efe1");
  tent(width * 0.77, 0.83, "#f0e9d4");
  ctx.restore();
}

function drawPerson(ctx, person, elapsed) {
  const { x, bob } = headPosition(person, elapsed);
  ctx.save();
  ctx.globalAlpha = person.targeted ? 1 : person.opacity;
  ctx.translate(x, person.y + bob);
  ctx.scale(person.direction, 1);
  ctx.rotate(Math.sin(elapsed * 7 + person.phase) * 0.018);
  ctx.drawImage(person.image, -person.width / 2, 0, person.width, person.height);
  ctx.restore();
}

function drawConnection(ctx, origin, head, interaction, elapsed) {
  const age = elapsed - interaction.started;
  const radius = Math.max(24, interaction.person.width * 0.27);
  const control = { x: head.x, y: origin.y + 22 };
  const opacity = Math.min(1, age / 0.28, (6.1 - age) / 0.45);
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.strokeStyle = "#438f75";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 6]);
  ctx.lineDashOffset = -elapsed * 18;
  ctx.beginPath();
  ctx.moveTo(origin.x, origin.y);
  ctx.quadraticCurveTo(control.x, control.y, head.x, head.y);
  ctx.stroke();
  ctx.setLineDash([]);

  // The moving signal follows the actual position of this character every frame.
  if (age < 1.5) {
    const progress = clamp(age / 1.5, 0, 1);
    const t = progress * progress * (3 - 2 * progress);
    const rest = 1 - t;
    const x = rest * rest * origin.x + 2 * rest * t * control.x + t * t * head.x;
    const y = rest * rest * origin.y + 2 * rest * t * control.y + t * t * head.y;
    ctx.shadowColor = "#176052";
    ctx.shadowBlur = 12;
    ctx.fillStyle = "#176052";
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "white";
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = "#176052";
  ctx.lineWidth = 2;
  ctx.setLineDash([radius * 0.72, radius * 0.38]);
  ctx.lineDashOffset = -elapsed * 14;
  ctx.beginPath();
  ctx.arc(head.x, head.y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  if (age >= 1.5) {
    const pulse = clamp((age - 1.5) / 0.65, 0, 1);
    if (pulse < 1) {
      ctx.globalAlpha = opacity * (1 - pulse);
      ctx.beginPath();
      ctx.arc(head.x, head.y, radius + pulse * 23, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = opacity;
    }
    const x = head.x + radius * 0.75;
    const y = head.y - radius * 0.75;
    ctx.fillStyle = "#176052";
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x - 4, y);
    ctx.lineTo(x - 1, y + 3);
    ctx.lineTo(x + 5, y - 4);
    ctx.stroke();
  }
  ctx.restore();
}

function positionBubble(bubble, head, person, width, age) {
  const visible = age >= 1.5 && age < 5.9;
  bubble.dataset.visible = String(visible);
  if (!visible) return;
  const radius = Math.max(24, person.width * 0.27);
  const left = clamp(head.x - bubble.offsetWidth / 2, 12, width - bubble.offsetWidth - 12);
  const top = Math.max(95, head.y - radius - bubble.offsetHeight - 12);
  bubble.style.left = `${left}px`;
  bubble.style.top = `${top}px`;
  bubble.style.setProperty("--tail-x", `${clamp(head.x - left, 12, bubble.offsetWidth - 12)}px`);
}

function selectPerson(people, active, width, elapsed) {
  const margin = width < 700 ? 42 : 100;
  const separation = width < 850 ? width : 330;
  const candidates = people.filter((person) => {
    const projected = person.x + person.direction * person.speed * 2;
    return person.depth === 2 && !person.targeted &&
      elapsed - person.lastTargeted > 12 &&
      person.x > margin && person.x < width - margin &&
      projected > margin && projected < width - margin &&
      active.every(({ person: target }) => Math.abs(target.x - person.x) > separation);
  });
  const awayFromCenter = candidates.filter((person) => Math.abs(person.x - width / 2) > Math.min(100, width * 0.18));
  return candidates.length ? choose(awayFromCenter.length ? awayFromCenter : candidates) : null;
}

export default function CrowdScene() {
  const sceneRef = useRef(null);
  const canvasRef = useRef(null);
  const sceneryRef = useRef(null);
  const updateRef = useRef(null);
  const bubblesRef = useRef([]);
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const listener = () => setReducedMotion(media.matches);
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);
  useEffect(() => { pausedRef.current = paused; }, [paused]);

  useEffect(() => {
    const scene = sceneRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let disposed = false;
    let sprites = [];
    let people = [];
    let interactions = [];
    let width = 0;
    let height = 0;
    let elapsed = 0;
    let lastFrame = 0;
    let nextSelection = 0;
    let dialogueIndex = 0;
    let frameId = 0;
    let inView = true;

    function startInteraction(person, started) {
      const slot = bubblesRef.current.findIndex((bubble, index) => bubble && !interactions.some((active) => active.slot === index));
      if (!person || slot < 0) return false;
      const message = dialogue[dialogueIndex++ % dialogue.length];
      const bubble = bubblesRef.current[slot];
      bubble.querySelector(".home-speech-label").textContent = message.role;
      bubble.querySelector("p").textContent = `“${message.text}”`;
      bubble.dataset.role = message.role;
      person.targeted = true;
      person.lastTargeted = elapsed;
      interactions.push({ person, started, slot, message });
      return true;
    }

    function paint() {
      ctx.clearRect(0, 0, width, height);
      for (const person of people) if (!person.targeted) drawPerson(ctx, person, elapsed);
      for (const { person } of interactions) drawPerson(ctx, person, elapsed);
      for (const interaction of interactions) {
        const head = headPosition(interaction.person, elapsed);
        drawConnection(ctx, { x: width / 2, y: width < 700 ? 30 : 35 }, head, interaction, elapsed);
        positionBubble(bubblesRef.current[interaction.slot], head, interaction.person, width, elapsed - interaction.started);
      }
      const latest = interactions.filter(({ started }) => elapsed - started >= 1.5).at(-1);
      if (latest) updateRef.current.textContent = latest.message.update;
    }

    function resize() {
      const bounds = scene.getBoundingClientRect();
      if (!sprites.length || !bounds.width || !bounds.height) return;
      if (Math.round(bounds.width) === width && Math.round(bounds.height) === height) return;
      width = Math.round(bounds.width);
      height = Math.round(bounds.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const scenery = sceneryRef.current;
      scenery.width = Math.round(width * dpr);
      scenery.height = Math.round(height * dpr);
      const sceneryContext = scenery.getContext("2d");
      if (sceneryContext) {
        sceneryContext.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawScenery(sceneryContext, width, height);
      }
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      people = createPeople(width, height, sprites);
      interactions = [];
      bubblesRef.current.forEach((bubble) => { bubble.dataset.visible = "false"; });
      const first = selectPerson(people, interactions, width, elapsed);
      startInteraction(first, elapsed - 2.1);
      if (width >= 850) {
        startInteraction(selectPerson(people, interactions, width, elapsed), elapsed - 1.85);
      }
      nextSelection = elapsed + 2.8;
      paint();
    }

    function step(timestamp) {
      const dt = lastFrame ? Math.min((timestamp - lastFrame) / 1000, 0.06) : 0;
      lastFrame = timestamp;
      if (inView && !pausedRef.current && !document.hidden && people.length) {
        elapsed += dt;
        for (const person of people) {
          person.x += person.direction * person.speed * dt * (person.targeted ? 0.38 : 1);
          const offset = person.width / 2 + 12;
          if (!person.targeted && (person.x < -offset || person.x > width + offset)) {
            person.x = person.direction > 0 ? -offset : width + offset;
          }
        }
        interactions = interactions.filter((interaction) => {
          if (elapsed - interaction.started < 6.1) return true;
          interaction.person.targeted = false;
          bubblesRef.current[interaction.slot].dataset.visible = "false";
          return false;
        });
        const limit = width >= 850 ? 2 : 1;
        if (elapsed >= nextSelection && interactions.length < limit) {
          const person = selectPerson(people, interactions, width, elapsed);
          nextSelection = elapsed + (startInteraction(person, elapsed) ? randomBetween(2.7, 3.4) : 0.3);
        }
        paint();
      }
      frameId = requestAnimationFrame(step);
    }

    const observer = new ResizeObserver(resize);
    observer.observe(scene);
    const visibility = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; });
    visibility.observe(scene);
    Promise.all(spriteUrls.map(loadSprite)).then((loaded) => {
      if (disposed) return;
      sprites = loaded.filter(Boolean);
      resize();
      if (!reducedMotion) frameId = requestAnimationFrame(step);
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      observer.disconnect();
      visibility.disconnect();
    };
  }, [reducedMotion]);

  return (
    <figure className="home-scene" ref={sceneRef} data-paused={paused || reducedMotion}>
      <figcaption className="home-scene-caption">
        <span className="home-live-dot" /> Example conversation
      </figcaption>
      <div className="home-scene-visual">
        <canvas ref={sceneryRef} className="home-scenery-canvas" aria-hidden="true" />
        <canvas ref={canvasRef} className="home-crowd-canvas" aria-hidden="true" />
        <div className="home-hub">
          <span className="home-hub-mark"><Layers size={30} strokeWidth={2.3} /></span>
          <span className="home-update"><Check size={14} /> <span ref={updateRef}>Coordinating the event</span></span>
        </div>
        {[0, 1].map((slot) => (
          <div className="home-speech" data-visible="false" key={slot} ref={(element) => { bubblesRef.current[slot] = element; }}>
            <span className="home-speech-label" />
            <p />
          </div>
        ))}
      </div>
      {!reducedMotion && (
        <button className="home-animation-control" type="button" onClick={() => setPaused((value) => !value)} aria-label={paused ? "Play conversation animation" : "Pause conversation animation"} title={paused ? "Play animation" : "Pause animation"}>
          {paused ? <Play size={15} /> : <Pause size={15} />}
        </button>
      )}
    </figure>
  );
}
