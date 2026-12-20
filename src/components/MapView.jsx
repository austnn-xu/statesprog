import React, { useState, useRef, useLayoutEffect } from "react";
import { Minus, Plus, Maximize } from "lucide-react";
export default function MapView({
  zones,
  selected,
  onSelect,
  onChange,
  onClear,
  stats = {},
}) {
  const [zoom, setZoom] = useState(1);
  const drag = useRef();
  const [moving, setMoving] = useState();
  const viewport = useRef(null);
  const [width, setWidth] = useState(1000);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = viewport.current;
    const item = el.querySelector("[aria-pressed=true]");
    if (!item || !width || drag.current) return;
    const frame = el.getBoundingClientRect(),
      box = item.getBoundingClientRect();
    el.scrollLeft += box.left - frame.left + (box.width - frame.width) / 2;
    el.scrollTop += box.top - frame.top + (box.height - frame.height) / 2;
  }, [selected, zoom, width]);
  function start(e, z, resize) {
    if (!onChange || e.button !== 0 || !e.isPrimary) return;
    const group = e.currentTarget.closest("g");
    group.focus({ preventScroll: true });
    onSelect(z.id, group);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { z, resize, x: e.clientX, y: e.clientY };
  }
  function move(e) {
    if (!drag.current || !e.isPrimary) return;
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
      <div className="map-scroll" ref={viewport}>
        <svg
          width={zoom * 100 + "%"}
          viewBox="0 0 1000 600"
          aria-label="Venue plan"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) onClear?.();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && drag.current) {
              e.preventDefault();
              drag.current = null;
              setMoving(null);
            }
          }}
          onPointerMove={move}
          onPointerCancel={() => {
            drag.current = null;
            setMoving(null);
          }}
          onPointerUp={(e) => {
            if (!e.isPrimary) return;
            if (
              moving &&
              drag.current &&
              ["x", "y", "w", "h"].some((k) => moving[k] !== drag.current.z[k])
            )
              onChange?.(moving);
            drag.current = null;
            setMoving(null);
          }}
        >
          {zones.map((zone) => {
            const z = moving?.id === zone.id ? moving : zone,
              s = stats[z.id],
              pin = z.kind === "landmark",
              chosen = z.id === selected;
            const font = s
              ? 18
              : Math.min(
                  pin ? 24 : Math.min(36, z.h / 2),
                  Math.max(21, 13000 / (width * zoom)),
                );
            // Keep labels within the station or the gap between adjacent pins.
            const labelWidth = pin
              ? Math.min(
                  260,
                  ...zones
                    .filter(
                      (other) =>
                        other.kind === "landmark" &&
                        other.id !== z.id &&
                        Math.abs(other.y - z.y) < 40,
                    )
                    .map((other) => Math.max(24, Math.abs(other.x - z.x) - 10)),
                )
              : Math.max(1, z.w - 16);
            const limit = Math.max(2, Math.floor(labelWidth / (font * 0.61)));
            const chars = Array.from(z.name);
            const label =
              chars.length > limit
                ? chars.slice(0, limit - 1).join("") + "…"
                : z.name;
            const half = Math.min(
              labelWidth / 2,
              Array.from(label).length * font * 0.31,
            );
            const color = chosen ? "#145b50" : s?.short ? "#984314" : "#236a5e";
            return (
              <g
                key={z.id}
                transform={"translate(" + z.x + " " + z.y + ")"}
                role="button"
                aria-pressed={chosen}
                tabIndex={0}
                aria-label={z.name + " " + (s?.label || "")}
                style={{
                  cursor: onChange ? "move" : "pointer",
                  touchAction: onChange ? "none" : "auto",
                }}
                onClick={(e) => onSelect(z.id, e.currentTarget)}
                onKeyDown={(e) => {
                  if (["Enter", " "].includes(e.key)) {
                    e.preventDefault();
                    onSelect(z.id, e.currentTarget);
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
                      ? Math.min(1000 - z.x - half, Math.max(half - z.x, z.w / 2))
                      : z.w / 2
                  }
                  y={
                    pin
                      ? z.y + z.h + font + 6 > 600
                        ? -10
                        : z.h + font + 6
                      : z.h / 2 + (s ? -4 : font * 0.34)
                  }
                  fontSize={font}
                  fontWeight="700"
                  textAnchor="middle"
                  fill={chosen && !pin ? "white" : color}
                  textLength={chars.length > limit ? half * 2 : undefined}
                  lengthAdjust="spacingAndGlyphs"
                >
                  {label}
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
                {onChange && chosen && !pin && (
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
