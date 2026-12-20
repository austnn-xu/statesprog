import React from "react";
import { ArrowDown, ArrowRight, CalendarDays, MapPinned, MessageCircle } from "lucide-react";
import CrowdScene from "./CrowdScene.jsx";
import "../styles/home.css";

const features = [
  { Icon: MapPinned, title: "Map your event", text: "Mark stations and landmarks. Add directions for volunteers." },
  { Icon: CalendarDays, title: "Schedule shifts", text: "Assign volunteers and spot stations that need help." },
  { Icon: MessageCircle, title: "Respond to requests", text: "Update assignments and respond to help requests from volunteers." },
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
            <p>Map your event, assign volunteer shifts, and keep your team informed when plans change.</p>
            <div className="home-actions">
              {demoHref ? (
                <a className="home-cta" href={demoHref}>Start demo <ArrowRight size={19} /></a>
              ) : demo ? (
                <button className="home-cta" type="button" disabled={starting} onClick={startDemo}>{starting ? "Opening demo…" : "Start demo"} <ArrowRight size={19} /></button>
              ) : (
                <a className="home-cta" href="#sign-in">Sign in <ArrowRight size={19} /></a>
              )}
              <a className="home-secondary" href="#how-it-works">See how it works <ArrowDown size={17} /></a>
            </div>
            {(demo || demoHref) && <p className="home-demo-note">Free interactive demo · No account required</p>}
            {error && <p className="home-error" role="alert">{error}</p>}
          </div>
          <CrowdScene />
        </section>
        <section className="home-workflow" id="how-it-works" aria-labelledby="home-workflow-title">
          <h2 id="home-workflow-title">How StationWise works</h2>
          <div className="home-features">
            {features.map(({ Icon, title, text }) => (
              <article key={title}>
                <Icon size={25} strokeWidth={1.8} />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
          {(demo || demoHref) && <p className="home-demo-detail">Organize the Harborlight Beach Cleanup, then switch to the volunteer view.</p>}
        </section>
        {children && <section className="home-access" id="sign-in">{children}</section>}
      </main>
    </div>
  );
}
