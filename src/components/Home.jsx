import React from "react";
import { ArrowDown, ArrowRight, CalendarDays, MapPinned, MessageCircle } from "lucide-react";
import CrowdScene from "./CrowdScene.jsx";
import "../styles/home.css";

const features = [
  { Icon: MapPinned, title: "Map your event", text: "Mark stations, landmarks and directions on a shared venue map." },
  { Icon: CalendarDays, title: "Organize your team", text: "Schedule shifts and see where volunteers are assigned or needed." },
  { Icon: MessageCircle, title: "Stay connected", text: "Volunteers see assignment updates and send help requests from their phones." },
];

export default function Home({ brand, demo = false, starting = false, startDemo, demoHref, error, children }) {
  return (
    <div className="home">
      <header className="home-header">
        <a href="#home-top" className="home-brand" aria-label="StationWise home">{brand}</a>
        <nav className="home-nav" aria-label="Homepage navigation">
          <a href="#how-it-works">How it works</a>
          {demoHref ? (
            <a className="home-nav-action" href={demoHref}>Try the demo <ArrowRight size={15} /></a>
          ) : demo ? (
            <button className="home-nav-action" type="button" onClick={startDemo} disabled={starting}>Try the demo <ArrowRight size={15} /></button>
          ) : (
            <a className="home-nav-action" href="#sign-in">Sign in <ArrowRight size={15} /></a>
          )}
        </nav>
      </header>
      <main id="home-top">
        <section className="home-hero" aria-labelledby="home-title">
          <div className="home-intro">
            <h1 id="home-title">Everyone in the<br className="home-title-break" /> <span>right place.</span></h1>
            <p>Plan your venue, organize volunteer shifts, and keep your whole team on the same page, even when plans change.</p>
            <div className="home-actions">
              {demoHref ? (
                <a className="home-cta" href={demoHref}>Start demo <ArrowRight size={19} /></a>
              ) : demo ? (
                <button className="home-cta" type="button" disabled={starting} onClick={startDemo}>{starting ? "Opening demo…" : "Start demo"} <ArrowRight size={19} /></button>
              ) : (
                <a className="home-cta" href="#sign-in">Get organized <ArrowRight size={19} /></a>
              )}
              <a className="home-secondary" href="#how-it-works">See how it works <ArrowDown size={17} /></a>
            </div>
            {(demo || demoHref) && <p className="home-demo-note">Free interactive demo · No account required</p>}
            {error && <p className="home-error" role="alert">{error}</p>}
          </div>
          <CrowdScene />
        </section>
        <section className="home-workflow" id="how-it-works" aria-labelledby="home-workflow-title">
          <h2 id="home-workflow-title">From the first shift to the last.</h2>
          <div className="home-features">
            {features.map(({ Icon, title, text }) => (
              <article key={title}>
                <Icon size={25} strokeWidth={1.8} />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
          {(demo || demoHref) && <p className="home-demo-detail">Try organizing the fictional Harborlight Beach Cleanup, then open the volunteer view to see what your team sees.</p>}
        </section>
        {children && <section className="home-access" id="sign-in">{children}</section>}
      </main>
    </div>
  );
}
