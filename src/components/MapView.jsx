import React, { useState, useRef } from "react";
import { Minus, Plus, Maximize } from "lucide-react";
export default function MapView({
  zones,
  selected,
  onSelect,
  onChange,
  stats = {},
}) {
  const [zoom, setZoom] = useState(1);
  const drag = useRef();
  const [moving, setMoving] = useState();
  function start(e, z, resize) {
    if (!onChange || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { z, resize, x: e.clientX, y: e.clientY };
  }
  function move(e) {
    if (!drag.current) return;
    const { z, resize, x, y } = drag.current;
    // Convert screen pixels to map units so dragging works at any zoom.
    const scale = 1000 / e.currentTarget.getBoundingClientRect().width;
    const dx = Math.round((e.clientX - x) * scale),
      dy = Math.round((e.clientY - y) * scale);
    const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
    setMoving(
      resize
        ? {
            ...z,
            w: clamp(z.w + dx, 110, 1000 - z.x),
            h: clamp(z.h + dy, 70, 600 - z.y),
          }
        : {
            ...z,
            x: clamp(z.x + dx, 0, 1000 - z.w),
            y: clamp(z.y + dy, 0, 600 - z.h),
          },
    );
  }
  return (
    <div className="map">
      <div className="map-scroll">
        <svg
          width={zoom * 100 + "%"}
          viewBox="0 0 1000 600"
          aria-label="Venue plan"
          onPointerMove={move}
          onPointerCancel={() => {
            drag.current = null;
            setMoving(null);
          }}
          onPointerUp={() => {
            if (moving) onChange(moving);
            drag.current = null;
            setMoving(null);
          }}
        >
          {zones.map((zone) => {
            const z = moving?.id === zone.id ? moving : zone,
              s = stats[z.id],
              pin = z.kind === "landmark",
              chosen = z.id === selected;
            const color = chosen ? "#145b50" : s?.short ? "#984314" : "#236a5e";
            return (
              <g
                key={z.id}
                transform={"translate(" + z.x + " " + z.y + ")"}
                role="button"
                tabIndex={0}
                aria-label={z.name + " " + (s?.label || "")}
                style={{
                  cursor: onChange ? "move" : "pointer",
                  touchAction: onChange ? "none" : "auto",
                }}
                onClick={() => onSelect(z.id)}
                onKeyDown={(e) => {
                  if (["Enter", " "].includes(e.key)) {
                    e.preventDefault();
                    onSelect(z.id);
                  }
                }}
                onPointerDown={(e) => start(e, z, false)}
              >
                <title>{z.name}</title>
                <rect
                  width={z.w}
                  height={z.h}
                  rx={pin ? 20 : 10}
                  fill={
                    chosen
                      ? color
                      : pin
                        ? "#ffdb72"
                        : s?.short
                          ? "#ffead8"
                          : "#daf0e8"
                  }
                  stroke={color}
                  strokeWidth={chosen ? 5 : 2}
                />
                {pin && (
                  <circle
                    cx="20"
                    cy="20"
                    r="7"
                    fill={chosen ? "white" : color}
                  />
                )}
                <text
                  x={
                    pin
                      ? Math.min(
                          1000 - z.x - z.name.length * 5,
                          Math.max(z.name.length * 5 - z.x, 20),
                        )
                      : z.w / 2
                  }
                  y={pin ? (z.y > 530 ? -10 : 63) : z.h / 2 + (s ? -4 : 6)}
                  fontSize="18"
                  fontWeight="700"
                  textAnchor="middle"
                  fill={chosen && !pin ? "white" : color}
                  {...(!pin && z.name.length * 10 > z.w - 16
                    ? { textLength: z.w - 16, lengthAdjust: "spacingAndGlyphs" }
                    : {})}
                >
                  {z.name}
                </text>
                {s && (
                  <text
                    x={z.w / 2}
                    y={z.h / 2 + 19}
                    textAnchor="middle"
                    fontSize={Math.min(16, (z.w - 8) / (s.label.length * 0.57))}
                    fill={chosen ? "white" : color}
                  >
                    {s.label}
                  </text>
                )}
                {onChange && !pin && (
                  <rect
                    x={z.w - 16}
                    y={z.h - 16}
                    width="16"
                    height="16"
                    rx="3"
                    fill="#fff"
                    stroke={color}
                    style={{ cursor: "nwse-resize" }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      start(e, z, true);
                    }}
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div className="zoom">
        <button
          type="button"
          aria-label="Zoom out"
          disabled={zoom <= 1}
          onClick={() => setZoom(zoom - 0.5)}
        >
          <Minus />
        </button>
        <button type="button" onClick={() => setZoom(1)} aria-label="Fit plan">
          <Maximize />
          {zoom * 100}%
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={zoom >= 4}
          onClick={() => setZoom(zoom + 0.5)}
        >
          <Plus />
        </button>
      </div>
    </div>
  );
}
