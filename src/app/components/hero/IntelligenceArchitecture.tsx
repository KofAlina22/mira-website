import {
  BarChart3,
  Building2,
  Database,
  GraduationCap,
  MessagesSquare,
  Network,
} from "lucide-react";
import intelligenceCore from "../../../assets/mira-intelligence-layer-core.png";

export function IntelligenceArchitecture() {
  return (
    <figure
      className="hero-intelligence"
      aria-label="MIRA intelligence architecture connecting learning and business data to decision-ready business outcomes"
    >
      <figcaption className="product-concept-label">Intelligence architecture · Product concept</figcaption>

      <div className="hero-intelligence__diagram">
        <svg
          className="hero-intelligence__connectors"
          viewBox="0 0 700 440"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id="mira-flow-base" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#c9baff" stopOpacity="0.22" />
              <stop offset="0.56" stopColor="#a78bfa" stopOpacity="0.42" />
              <stop offset="1" stopColor="#f7f3ff" stopOpacity="0.34" />
            </linearGradient>
            <linearGradient id="mira-flow-highlight" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="0.5" stopColor="#f8f5ff" stopOpacity="0.92" />
              <stop offset="1" stopColor="#bca7ff" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="mira-output-volume" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#9b7dfa" stopOpacity="0.44" />
              <stop offset="0.62" stopColor="#a78bfa" stopOpacity="0.24" />
              <stop offset="1" stopColor="#c9baff" stopOpacity="0" />
            </linearGradient>
            <marker id="mira-flow-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto">
              <path d="M1 1.5 6.5 4 1 6.5" fill="none" stroke="#a78bfa" strokeOpacity="0.46" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
            </marker>
          </defs>

          <g className="hero-intelligence__paths hero-intelligence__paths--output-volume">
            <path d="M450 188 C468 188 470 154 500 154" />
            <path d="M454 218 C469 217 485 219 500 218" />
            <path d="M450 246 C468 246 470 276 500 282" />
          </g>
          <g className="hero-intelligence__paths hero-intelligence__paths--base">
            <path d="M143 126 C218 126 224 176 294 190" markerEnd="url(#mira-flow-arrow)" />
            <path d="M143 299 C218 299 224 249 294 232" markerEnd="url(#mira-flow-arrow)" />
            <path className="hero-intelligence__output-flow" d="M450 188 C468 188 470 154 500 154" />
            <path className="hero-intelligence__output-flow" d="M454 218 C469 217 485 219 500 218" />
            <path className="hero-intelligence__output-flow" d="M450 246 C468 246 470 276 500 282" />
          </g>
          <g className="hero-intelligence__paths hero-intelligence__paths--highlight hero-intelligence__paths--incoming">
            <path pathLength="1" d="M143 126 C218 126 224 176 294 190" />
            <path pathLength="1" d="M143 299 C218 299 224 249 294 232" />
          </g>
          <g className="hero-intelligence__paths hero-intelligence__paths--highlight hero-intelligence__paths--outgoing">
            <path pathLength="1" d="M450 188 C468 188 470 154 500 154" />
            <path pathLength="1" d="M454 218 C469 217 485 219 500 218" />
            <path pathLength="1" d="M450 246 C468 246 470 276 500 282" />
          </g>
          <g className="hero-intelligence__output-terminals">
            <circle className="hero-intelligence__terminal-volume" cx="500" cy="154" r="3" />
            <circle className="hero-intelligence__terminal-dot" cx="500" cy="154" r="1.1" />
            <circle className="hero-intelligence__terminal-volume" cx="500" cy="218" r="3" />
            <circle className="hero-intelligence__terminal-dot" cx="500" cy="218" r="1.1" />
            <circle className="hero-intelligence__terminal-volume" cx="500" cy="282" r="3" />
            <circle className="hero-intelligence__terminal-dot" cx="500" cy="282" r="1.1" />
          </g>
        </svg>

        <div className="hero-intelligence__side hero-intelligence__inputs">
          <p className="hero-intelligence__mobile-heading">Inputs</p>
          <article className="hero-intelligence__group">
            <span className="hero-intelligence__icon-row" aria-hidden="true">
              <GraduationCap size={18} />
              <MessagesSquare size={18} />
            </span>
            <strong>Learning Platforms</strong>
            <small>LMS · LXP · Conversations</small>
          </article>
          <article className="hero-intelligence__group">
            <span className="hero-intelligence__icon-row" aria-hidden="true">
              <Database size={18} />
              <Network size={18} />
            </span>
            <strong>CRM &amp; Business Data</strong>
            <small>CRM · HRIS · Performance</small>
          </article>
        </div>

        <div className="hero-intelligence__core">
          <img
            src={intelligenceCore}
            alt=""
            aria-hidden="true"
            className="hero-intelligence__orb"
            draggable={false}
          />
          <svg className="hero-intelligence__core-processes" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
            <g className="hero-intelligence__process-lines">
              <path d="M16 50 C25 18 74 16 84 49 C75 82 26 84 16 50" />
              <path d="M22 30 C43 14 76 33 76 57 C62 82 29 75 22 30" />
              <path d="M23 69 C35 34 65 25 81 45 C75 70 48 86 23 69" />
              <path d="M33 17 C62 27 76 52 61 79 C35 77 19 48 33 17" />
              <path d="M18 40 C42 54 57 71 83 61" />
              <path d="M19 61 C42 47 59 29 82 38" />
              <path d="M37 20 C29 48 42 76 69 80" />
              <path d="M65 19 C75 43 62 70 34 81" />
            </g>
            <g className="hero-intelligence__process-particles">
              <path d="M16 50 C25 18 74 16 84 49 C75 82 26 84 16 50" />
              <path d="M23 69 C35 34 65 25 81 45 C75 70 48 86 23 69" />
              <path d="M33 17 C62 27 76 52 61 79 C35 77 19 48 33 17" />
              <path d="M19 61 C42 47 59 29 82 38" />
            </g>
          </svg>
          <strong>MIRA Intelligence Layer</strong>
          <small>Connect · Orchestrate · Synthesize · Interpret</small>
          <div className="hero-intelligence__orchestration">
            <svg className="hero-intelligence__llm-connector" viewBox="0 0 12 28" aria-hidden="true" focusable="false">
              <path d="M6 1 V22" />
              <path d="m2.5 18.5 3.5 3.5 3.5-3.5" />
            </svg>
            <Network size={17} aria-hidden="true" />
            <b>Multi-LLM Orchestration</b>
            <span>Route · Retrieve · Validate · Govern</span>
          </div>
        </div>

        <div className="hero-intelligence__side hero-intelligence__outputs">
          <p className="hero-intelligence__mobile-heading">Business outcomes</p>
          <article className="hero-intelligence__group">
            <span className="hero-intelligence__output-icon" aria-hidden="true"><GraduationCap size={18} /></span>
            <div><strong>L&amp;D &amp; HR</strong><small>Learning impact · Programs · Workforce skills</small></div>
          </article>
          <article className="hero-intelligence__group">
            <span className="hero-intelligence__output-icon" aria-hidden="true"><BarChart3 size={18} /></span>
            <div><strong>Sales Leader &amp; CRO</strong><small>Performance · Pipeline · Revenue impact</small></div>
          </article>
          <article className="hero-intelligence__group">
            <span className="hero-intelligence__output-icon" aria-hidden="true"><Building2 size={18} /></span>
            <div><strong>Executives</strong><small>Decision intelligence · Business outcomes</small></div>
          </article>
        </div>
      </div>
    </figure>
  );
}
