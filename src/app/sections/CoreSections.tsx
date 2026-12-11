import { useRef, useState, type KeyboardEvent } from "react";
import { ArrowRight } from "lucide-react";
import coreImage from "../../assets/mira-core.webp";
import coreImageSmall from "../../assets/mira-core-640.webp";
import { openEarlyAccess } from "../components/early-access/EarlyAccessModal";
import { Reveal } from "../components/ui/Reveal";

const ORBITS = [
  "M16 50 C25 18 74 16 84 49 C75 82 26 84 16 50",
  "M22 30 C43 14 76 33 76 57 C62 82 29 75 22 30",
  "M23 69 C35 34 65 25 81 45 C75 70 48 86 23 69",
  "M33 17 C62 27 76 52 61 79 C35 77 19 48 33 17",
  "M18 40 C42 54 57 71 83 61",
  "M19 61 C42 47 59 29 82 38",
];
const PARTICLES = [ORBITS[0], ORBITS[2], ORBITS[3], ORBITS[5]];

function Core() {
  return (
    <div className="c-stage" role="img" aria-label="MIRA core: a recorded session goes in, evidence-linked findings come out">
      <div className="c-core" aria-hidden="true">
        <img className="c-orb" src={coreImage} srcSet={`${coreImageSmall} 640w, ${coreImage} 1100w`} sizes="(max-width: 760px) 520px, 860px" alt="" width="1100" height="1100" fetchPriority="high" decoding="async" />
        <svg className="c-proc" viewBox="0 0 100 100">
          <g className="c-orbits">{ORBITS.map((d) => <path key={d} d={d} />)}</g>
          <g className="c-particles">{PARTICLES.map((d) => <path key={d} d={d} />)}</g>
        </svg>
      </div>
    </div>
  );
}

export function CoreHero() {
  return (
    <section className="c-hero" id="top">
      <div className="c-wrap c-hero__inner">
        <div className="c-hero__copy">
          <p className="c-eyebrow">For sales enablement and L&amp;D</p>
          <h1>See whether<br />training shows up<br /><span>in real work</span></h1>
          <p className="c-lead">MIRA helps companies turn training into skills used on the job. It shows, with evidence from real conversations, which skills show up in real work, where people need support, and what changed after it.</p>
          <ul className="c-points">
            <li>Evidence behind every finding</li>
            <li>Clear priorities for coaching</li>
            <li>Skill application tracked over time</li>
          </ul>
          <p className="c-hero__status">Private MVP. When the evidence is insufficient, MIRA says so.</p>
          <div className="c-actions">
            <a className="c-btn c-btn--primary" href="#early-access" onClick={(event) => { event.preventDefault(); openEarlyAccess("hero", event.currentTarget); }}>Become a design partner</a>
            <a className="c-btn c-btn--link" href="#how">See how it works <ArrowRight size={16} aria-hidden="true" /></a>
          </div>
        </div>
      </div>
      <Core />
    </section>
  );
}

const problems = [
  ["Completion is not comprehension.", "Attendance, quiz scores and course completion say that training happened — not what people understood."],
  ["Summaries say what was said.", "Recordings, transcripts and AI summaries capture the session. None of them show whether a skill landed."],
  ["The gap stays invisible.", "What stayed unclear returns in the next session and in real conversations — and nobody can point to where it started."],
] as const;

export function CoreProblem() {
  return (
    <section className="c-section" id="problem">
      <div className="c-wrap">
        <Reveal><p className="c-eyebrow">The problem</p><h2>Teams invest in training. Leaders still can’t see what landed.</h2></Reveal>
        <div className="c-problems">{problems.map(([title, text], index) => <Reveal key={title} className="c-problem" delay={index * 60}><span className="c-mono">0{index + 1}</span><h3>{title}</h3><p>{text}</p></Reveal>)}</div>
      </div>
    </section>
  );
}

const steps = [
  ["Share a recording", "Upload an approved session recording. Every participant must consent before analysis."],
  ["The MIRA core analyses it", "MIRA is designed to show which trained skills were applied, which were not — and where the data is insufficient to say."],
  ["Get an evidence-linked report", "Each finding links to source quotes and, where available, timestamps, so your team can check it."],
] as const;

export function HowItWorks() {
  return (
    <section className="c-section" id="how">
      <div className="c-wrap">
        <Reveal><p className="c-eyebrow">How it works</p><h2>From a recorded session to findings you can verify.</h2></Reveal>
        <ol className="c-steps">{steps.map(([title, text], index) => <Reveal key={title} className="c-step" delay={index * 60}><span className="c-mono">Step {index + 1}</span><h3>{title}</h3><p>{text}</p></Reveal>)}</ol>
      </div>
    </section>
  );
}

const findings = [
  {
    status: "Applied", tone: "ok", skill: "Anchoring a first offer", time: "14:32",
    quote: <>“So if we open at forty, <mark>we set the frame before they name a number</mark> — and every concession is measured from there.”</>,
    source: "Participant B · Role-play 2",
  },
  {
    status: "Not applied", tone: "no", skill: "Walk-away criteria", time: "41:18",
    quote: <>“Okay, if that’s really your final number, <mark>I think we can probably make it work</mark>.”</>,
    source: "Participant B · Role-play 2",
  },
  {
    status: "Insufficient data", tone: "mid", skill: "Concession trading", time: "—",
    quote: null,
    source: "Participant B · Role-play 2",
  },
] as const;

function ReportDemo() {
  const [active, setActive] = useState(0);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const item = findings[active];
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const keys: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    let next = index;
    if (event.key in keys) next = (index + keys[event.key] + findings.length) % findings.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = findings.length - 1;
    else return;
    event.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  };
  return (
    <div className="c-report__cols">
      <div className="c-report__list" role="tablist" aria-label="Findings" aria-orientation="vertical">
        {findings.map((finding, index) => (
          <button
            key={finding.skill}
            ref={(el) => { tabs.current[index] = el; }}
            type="button"
            role="tab"
            id={`report-tab-${index}`}
            aria-selected={index === active}
            aria-controls="report-evidence"
            tabIndex={index === active ? 0 : -1}
            className={index === active ? "is-selected" : undefined}
            onClick={() => setActive(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            <span className={`c-status c-status--${finding.tone}`}>{finding.status}</span>
            <span className="c-report__skill">{finding.skill}</span>
            <span className="c-mono c-report__time">{finding.time}</span>
          </button>
        ))}
      </div>
      <div className="c-report__quote" role="tabpanel" id="report-evidence" aria-labelledby={`report-tab-${active}`} aria-live="polite">
        {item.quote ? (
          <>
            <span className="c-mono">Source quote · {item.time}</span>
            <blockquote>{item.quote}</blockquote>
          </>
        ) : (
          <>
            <span className="c-mono">No source quote</span>
            <p className="c-report__empty">No moment in this recording is long enough to judge this skill. MIRA reports it as insufficient data instead of guessing.</p>
          </>
        )}
        <span className="c-mono c-report__src">{item.source}</span>
      </div>
    </div>
  );
}

export function SampleReport() {
  return (
    <section className="c-section" id="report">
      <div className="c-wrap">
        <Reveal><p className="c-eyebrow">Sample report</p><h2>A session report you can check.</h2><p className="c-intro">Findings point back to source quotes, so sales and L&amp;D leaders can verify them instead of taking them on trust. Where the recording doesn’t support a conclusion, MIRA is designed to say so.</p></Reveal>
        <Reveal className="c-report" delay={60}>
          <div className="c-report__bar"><strong>Negotiation module 3 · Session report</strong><span className="c-mono">Illustration</span></div>
          <ReportDemo />
        </Reveal>
        <p className="c-note">Select a finding to see its evidence · illustration · not real data · private MVP</p>
      </div>
    </section>
  );
}

const terms = [
  ["Who it’s for", "Sales and enablement leaders with 50+ sellers — our first market — and L&D teams that need proof their training landed."],
  ["Set-up", "Up to 2 weeks."],
  ["Measurement", "60 days."],
  ["Manager view", "Which participants may need support on a specific skill, with the evidence behind it. In pilot."],
  ["Participant view", "Each participant sees their own findings. In pilot."],
  ["CRM", "Salesforce integration in pilot, or an export of deal stages."],
] as const;

export function DesignPartner() {
  return (
    <section className="c-section c-section--tint" id="pilot">
      <div className="c-wrap c-partner">
        <Reveal className="c-partner__copy">
          <p className="c-eyebrow">Design partners</p>
          <h2>We’re looking for 3–5 design partners.</h2>
          <p className="c-intro">MIRA is in private MVP. Design partners use it on one programme or one sales motion and shape what we build next.</p>
          <p className="c-partner__give"><strong>From your side:</strong> an executive sponsor, recordings shared with participants’ consent, and one review meeting.</p>
          <a className="c-btn c-btn--primary" href="#early-access" onClick={(event) => { event.preventDefault(); openEarlyAccess("organization_cta_design_partner", event.currentTarget); }}>Become a design partner</a>
        </Reveal>
        <Reveal className="c-terms" delay={60}><dl>{terms.map(([label, value]) => <div key={label}><dt className="c-mono">{label}</dt><dd>{value}</dd></div>)}</dl></Reveal>
      </div>
    </section>
  );
}

export function TeamCTA() {
  return (
    <section className="c-section" id="team">
      <div className="c-wrap c-team">
        <Reveal>
          <p className="c-eyebrow">Who we are</p>
          <h2>Built by founders who answer the request themselves.</h2>
          <ul className="c-people">
            <li><strong>Sergei Kofanov</strong><span>Co-founder &amp; CEO</span></li>
            <li><strong>Alina Kofanova</strong><span>Co-founder &amp; CTO</span></li>
          </ul>
          <p className="c-mono c-entity">MIRA Capability Intelligence, Inc. · Delaware</p>
        </Reveal>
        <Reveal className="c-final" delay={60}>
          <h3>Talk to us about a design partnership.</h3>
          <p>Leave your work email. We reply by email.</p>
          <a className="c-btn c-btn--primary" href="#early-access" onClick={(event) => { event.preventDefault(); openEarlyAccess("final_cta_design_partner", event.currentTarget); }}>Request a conversation</a>
        </Reveal>
      </div>
    </section>
  );
}
