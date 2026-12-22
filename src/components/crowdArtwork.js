import atlasA from "../assets/crowd/attendees.webp";
import atlasB from "../assets/crowd/attendees-and-volunteers.webp";
import { spriteBounds } from "./crowdSprites.js";

// Each row has its own depth band. Within a band, a person, their shadow and
// their entire route are smaller than their allotted space at every frame.
const wideVenue = {
  width: 760, height: 448,
  lanes: [
    { top: 98, bottom: 170, count: 7, inset: 41 },
    { top: 170, bottom: 249, count: 7, inset: 63 },
    { top: 249, bottom: 333, count: 6, inset: 30 },
    { top: 333, bottom: 448, count: 4, inset: 59 },
  ],
};

const narrowVenue = {
  width: 540, height: 530,
  lanes: [
    { top: 115, bottom: 182, count: 5, inset: 24 },
    { top: 182, bottom: 253, count: 5, inset: 42 },
    { top: 253, bottom: 327, count: 5, inset: 23 },
    { top: 327, bottom: 408, count: 5, inset: 35 },
    { top: 408, bottom: 530, count: 4, inset: 21 },
  ],
};

export function venueLayout(narrow) {
  return narrow ? narrowVenue : wideVenue;
}

let spritesPromise;
export function loadCrowd() {
  spritesPromise ??= Promise.all([atlasA, atlasB].map((url) => {
    const image = new Image();
    image.src = url;
    return image.decode().then(() => image, () => null);
  })).then((images) => spriteBounds.map(([sheet, ...bounds]) => ({
    image: images[sheet],
    bounds,
  })));
  return spritesPromise;
}

export function createCrowd(sprites, layout) {
  let index = 0;
  const { width: venueWidth, lanes } = layout;
  return lanes.flatMap(({ top, bottom, count, inset }, depth) => {
    const slotWidth = (venueWidth - inset * 2) / count;
    return Array.from({ length: count }, (_, slot) => {
      const { image, bounds } = sprites[index];
      const number = index++;
      const [, , sourceWidth, sourceHeight] = bounds;
      const stagger = ((number * 7) % 11);
      const scale = Math.min(
        (bottom - top - 12 - stagger - (number % 3) * 3) / sourceHeight,
        (slotWidth - 37) / sourceWidth,
      );
      const width = sourceWidth * scale;
      const height = sourceHeight * scale;
      return {
        image, bounds, width, height,
        x: inset + (slot + 0.5) * slotWidth,
        feet: bottom - 6 - stagger,
        travel: (slotWidth - width) / 2 - 8,
        phase: number * 2.37,
        period: 5.5 + (number % 5) * 0.85,
        style: number % 4,
        volunteer: depth === lanes.length - 1 ? slot : -1,
      };
    });
  });
}

function polygon(context, color, points) {
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(...points[0]);
  for (const point of points.slice(1)) context.lineTo(...point);
  context.closePath();
  context.fill();
}

function rectangle(context, color, x, y, width, height) {
  context.fillStyle = color;
  context.fillRect(x, y, width, height);
}

function ellipse(context, color, x, y, radiusX, radiusY) {
  context.fillStyle = color;
  context.beginPath();
  context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  context.fill();
}

function drawBuilding(context) {
  polygon(context, "#d7c9be", [[66, 50], [235, 50], [256, 42], [256, 96], [235, 107], [66, 107]]);
  rectangle(context, "#e9ded2", 66, 50, 169, 57);
  polygon(context, "#68505b", [[57, 52], [79, 29], [244, 29], [263, 43], [235, 53]]);
  polygon(context, "#4d3448", [[235, 53], [263, 43], [243, 25], [225, 31]]);
  for (const x of [82, 110, 192]) {
    rectangle(context, "#faf2e5", x, 69, 20, 24);
    rectangle(context, "#a0aa97", x + 3, 72, 14, 18);
    rectangle(context, "#faf2e5", x + 9, 72, 2, 18);
  }
  rectangle(context, "#52685b", 145, 79, 34, 28);
  rectangle(context, "#697e6d", 161, 79, 2, 28);
  context.fillStyle = "#402c3b";
  context.font = "700 11px Inter Variable, system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText("Building 2A", 161, 70);
}

function drawTent(context) {
  rectangle(context, "#b4b8a1", 533, 67, 149, 36);
  rectangle(context, "#dedcca", 538, 67, 139, 36);
  for (const x of [540, 576, 638, 675]) rectangle(context, "#f6ecdc", x, 70, 3, 34);
  rectangle(context, "#626e5f", 581, 77, 53, 26);
  polygon(context, "#566b60", [[523, 67], [606, 32], [691, 67], [683, 75], [531, 75]]);
  polygon(context, "#849687", [[568, 67], [606, 32], [643, 67]]);
  rectangle(context, "#f9f2e9", 581, 65, 52, 13);
  context.fillStyle = "#352735";
  context.font = "700 9px Inter Variable, system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText("North Tent", 607, 74.5);
}

export function drawVenue(context) {
  rectangle(context, "#eae3d8", 0, 0, wideVenue.width, wideVenue.height);
  polygon(context, "#deded2", [[0, 65], [157, 32], [363, 74], [586, 35], [760, 57], [760, 135], [0, 138]]);
  polygon(context, "#d1d6c6", [[0, 88], [106, 88], [257, 111], [430, 85], [760, 92], [760, 157], [0, 150]]);
  polygon(context, "#eee6d9", [[142, 108], [319, 114], [473, 99], [648, 105], [760, 164], [760, 448], [0, 448], [0, 174]]);
  polygon(context, "#e6dacf", [[0, 336], [157, 314], [374, 337], [545, 319], [760, 341], [760, 448], [0, 448]]);
  for (const [x, y, size] of [[30, 102, 1], [285, 106, 0.7], [490, 102, 0.64], [720, 108, 1.2]]) {
    rectangle(context, "#8b7163", x - 2, y - 22 * size, 4, 23 * size);
    ellipse(context, "#8a9b85", x, y - 25 * size, 14 * size, 23 * size);
    ellipse(context, "#a5ac90", x + 5 * size, y - 30 * size, 8 * size, 16 * size);
  }
  drawBuilding(context);
  drawTent(context);

  // Subtle paths lead from the two entrances into the plaza.
  context.strokeStyle = "#8e6d671f";
  context.lineWidth = 2;
  for (const [x1, y1, x2, y2] of [[205, 109, 49, 448], [539, 106, 716, 448]]) {
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  }
}

function motion(person, seconds) {
  const angle = (seconds / person.period) * Math.PI * 2 + person.phase;
  const wave = Math.sin(angle);
  const heading = Math.cos(angle);
  const turn = Math.floor((angle + Math.PI / 2) / Math.PI);
  const extent = person.style === 3 ? 0.79 : 1;
  let progress = wave;
  let depth = Math.cos(angle);
  let velocity = heading;
  // A curve, an out-and-back walk, a slow turn and a route with a short pause
  // share the same bounds. The eased endpoints give each pace a natural stop.
  switch (person.style) {
    case 1:
      depth = Math.sin(angle * 2);
      break;
    case 2:
      progress = wave * Math.abs(wave);
      velocity = 2 * Math.abs(wave) * heading;
      break;
    case 3:
      progress = Math.max(-extent, Math.min(extent, wave));
      depth = 2 * progress * heading;
      velocity = Math.abs(wave) < extent ? heading : 0;
      break;
  }
  // Count finished traversals plus progress on the current one. Feet therefore
  // stop with the character and move faster on the faster part of each route.
  const distance = (extent * (2 * turn + 1) + Math.sign(heading) * progress) * person.travel;
  return { progress, depth, heading, velocity, distance };
}

function drawLeg(context, image, [x, y, sourceWidth, sourceHeight], [left, top, width, height], step) {
  // Four short strips keep the knee anchored while the shoe moves in two axes.
  const stride = 2.6 * step;
  const lift = 3.8 * Math.max(0, step);
  for (let part = 0; part < 4; part++) {
    const progress = part / 4;
    const end = (part + 1) / 4;
    const stripHeight = (height - lift) / 4;
    context.drawImage(
      image, x, y + sourceHeight * progress, sourceWidth, sourceHeight / 4,
      left + stride * end * end, top + stripHeight * part, width, stripHeight + 0.16,
    );
  }
}

function drawWalker(context, person, stride, pace) {
  const { image, bounds, width, height } = person;
  const [x, y, sourceWidth, sourceHeight] = bounds;
  const knee = Math.round(sourceHeight * 0.79);
  const legHeight = (1 - knee / sourceHeight) * height;
  const side = Math.floor(sourceWidth / 2);
  const leftWidth = width * side / sourceWidth;

  // Keep the outfit intact above the knee. The two feet then step in opposition.
  context.drawImage(image, x, y, sourceWidth, knee, -width / 2, -height, width, height - legHeight);
  const step = Math.sin(stride) * pace;
  drawLeg(context, image, [x, y + knee, side, sourceHeight - knee], [-width / 2, -legHeight, leftWidth, legHeight], step);
  drawLeg(context, image, [x + side, y + knee, sourceWidth - side, sourceHeight - knee], [leftWidth - width / 2, -legHeight, width - leftWidth, legHeight], -step);
}

export function drawCrowd(context, crowd, seconds, activeVolunteer) {
  for (const person of crowd) {
    if (!person.image) continue;
    const { image, bounds, width, height, travel, phase, volunteer } = person;
    const walking = volunteer < 0;
    const { progress, depth, heading, velocity, distance } = motion(person, seconds);
    const x = person.x + (walking ? progress * travel : 0);
    const feet = person.feet + (walking ? depth * 2.8 : 0);
    const pace = walking ? Math.min(1, Math.abs(velocity) * 1.6) : 0;
    const stride = distance / (height * 0.32) * Math.PI * 2;
    const bounce = pace * (1 - Math.cos(stride * 2)) * 0.8;
    ellipse(context, "#69544727", x, feet + 1, width * 0.42, 2.3);
    if (volunteer === activeVolunteer) {
      ellipse(context, "#7650715c", x, feet, width * 0.52 + 4, 5);
      ellipse(context, "#e6dacf", x, feet, width * 0.52 + 2, 3.5);
    }

    context.save();
    context.translate(x, feet - bounce);
    if (walking) {
      // Turn through a narrower profile before reversing the sprite.
      const turnWidth = 0.56 + 0.44 * Math.min(1, Math.abs(heading) * 5);
      context.scale(Math.sign(heading) * turnWidth, 1);
      context.rotate(Math.sin(stride) * pace * 0.023);
      drawWalker(context, person, stride, pace);
    } else {
      // Volunteers stay planted and shift their posture as they read the screen.
      context.transform(1, 0, Math.sin(seconds * 1.4 + phase) * 0.026, 1, 0, 0);
      context.drawImage(image, ...bounds, -width / 2, -height, width, height);
    }
    context.restore();
  }
}
