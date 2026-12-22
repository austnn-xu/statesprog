import React, { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, Check, MessageCircle, Pause, Play } from "lucide-react";
import { createCrowd, drawCrowd, drawVenue, loadCrowd, venueLayout } from "./crowdArtwork.js";

const conversations = [
  {
    organizer: "Can you cover check-in at Building 2A?",
    volunteer: "On my way. I have the route on my phone.",
    status: "Assignment updated",
  },
  {
    organizer: "Could you check the supply table at the North Tent?",
    volunteer: "I’m at the tent now. We need more water.",
    status: "Help request received",
  },
  {
    organizer: "Your next shift starts at 11 at Building 2A.",
    volunteer: "Confirmed. I’ll be there before 11.",
    status: "Shift confirmed",
  },
  {
    organizer: "The North Tent is covered. Head to check-in.",
    volunteer: "Got it. I’ll meet the team at Building 2A.",
    status: "Directions updated",
  },
];

const conversationDuration = 7000;

export default function CrowdScene() {
  const canvasRef = useRef(null);
  const elapsedRef = useRef(0);
  const [sprites, setSprites] = useState(null);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const [conversationIndex, setConversationIndex] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    let mounted = true;
    loadCrowd().then((loaded) => {
      if (mounted) setSprites(loaded);
    });
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer.observe(canvasRef.current.closest("figure"));
    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) return;
    const backdrop = document.createElement("canvas");
    let layout;
    let crowd;
    let lastFrame;
    let frame;
    let shownConversation;
    const playing = !paused && !reducedMotion && inView;

    // The venue and the people's positions share one coordinate system. Resizing
    // changes the render resolution only, so it never restarts their movement.
    function paint() {
      context.drawImage(backdrop, 0, 0, canvas.width, canvas.height);
      context.save();
      context.scale(canvas.width / layout.width, canvas.height / layout.height);
      const sample = Math.floor(elapsedRef.current / conversationDuration) % conversations.length;
      drawCrowd(context, crowd, elapsedRef.current / 1000, sample);
      context.restore();
      if (shownConversation !== sample) {
        shownConversation = sample;
        setConversationIndex(sample);
      }
    }

    function resize() {
      const resolution = Math.min(window.devicePixelRatio || 1, 2);
      // The tall mobile canvas fits the same 24 people in shorter rows.
      layout = venueLayout(canvas.clientHeight > canvas.clientWidth * 0.8);
      crowd = sprites ? createCrowd(sprites, layout) : [];
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * resolution));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * resolution));
      backdrop.width = canvas.width;
      backdrop.height = canvas.height;
      const scenery = backdrop.getContext("2d");
      const wide = venueLayout(false);
      scenery.scale(backdrop.width / wide.width, backdrop.height / wide.height);
      drawVenue(scenery);
      paint();
    }

    function step(now) {
      if (lastFrame !== undefined) elapsedRef.current += Math.min(now - lastFrame, 48);
      lastFrame = now;
      paint();
      frame = requestAnimationFrame(step);
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    if (playing && sprites) frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [inView, paused, reducedMotion, sprites]);

  const message = conversations[conversationIndex];
  return (
    <figure className="home-scene">
      <canvas
        ref={canvasRef}
        className="home-venue"
        role="img"
        aria-label="Twenty attendees walk around an event venue while four badged volunteers check their phones."
      />
      <figcaption className="home-conversation">
        <div className="home-conversation-header">
          <span className="home-conversation-title"><MessageCircle size={17} /> Example conversation</span>
          <span className="home-conversation-status"><Check size={14} /> {message.status}</span>
          {!reducedMotion && (
            <button
              className="home-animation-control"
              type="button"
              onClick={() => setPaused((value) => !value)}
              aria-label={paused ? "Play conversation animation" : "Pause conversation animation"}
              title={paused ? "Play animation" : "Pause animation"}
            >
              {paused ? <Play size={15} /> : <Pause size={15} />}
            </button>
          )}
        </div>
        <div className="home-messages">
          <div><strong>Organizer</strong><p>{message.organizer}</p></div>
          <ArrowLeftRight size={15} aria-hidden="true" />
          <div><strong>Volunteer</strong><p>{message.volunteer}</p></div>
        </div>
      </figcaption>
    </figure>
  );
}
