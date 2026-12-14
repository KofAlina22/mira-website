import { useEffect, useRef, type CSSProperties } from "react";

// Line-drawn story of how MIRA fits into work: training → real work → MIRA → manager → next sessions.
// No real-time prompts and no deal promises (decision 11.12).

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Person({ x, y, r = 7 }: { x: number; y: number; r?: number }) {
  return <g {...S} className="c-draw"><circle cx={x} cy={y} r={r} /><path d={`M${x - r * 1.6} ${y + r * 3.2} C${x - r * 1.4} ${y + r * 1.4} ${x + r * 1.4} ${y + r * 1.4} ${x + r * 1.6} ${y + r * 3.2}`} /></g>;
}

function Training() {
  return (
    <svg viewBox="0 0 200 140" aria-hidden="true">
      <g {...S} className="c-draw"><rect x="40" y="16" width="120" height="62" rx="4" /><path d="M100 78 L100 90" /></g>
      <g {...S} className="c-draw c-accent"><path d="M56 60 L84 40 L108 50 L140 28" /><path d="M132 28 L140 28 L140 36" /></g>
      <Person x={36} y={104} /><Person x={78} y={108} /><Person x={122} y={108} /><Person x={164} y={104} />
    </svg>
  );
}

function Work() {
  return (
    <svg viewBox="0 0 200 140" aria-hidden="true">
      <g {...S} className="c-draw"><rect x="28" y="18" width="144" height="88" rx="6" /><path d="M16 118 L184 118 L172 106 L28 106 Z" /><path d="M100 26 L100 98" /></g>
      <Person x={64} y={50} r={9} /><Person x={136} y={50} r={9} />
      <g className="c-draw c-rec"><circle cx="40" cy="30" r="4" /></g>
      <g {...S} className="c-draw c-accent"><path d="M84 82 L84 90" /><path d="M90 78 L90 94" /><path d="M96 82 L96 90" /><path d="M104 80 L104 92" /><path d="M110 76 L110 96" /><path d="M116 82 L116 90" /></g>
    </svg>
  );
}

function CoreScene() {
  // Four inputs (words, voice, video, written messages) converge in the core, then three statuses.
  return (
    <svg viewBox="0 0 200 140" aria-hidden="true">
      <g {...S} className="c-draw"><rect x="8" y="12" width="24" height="15" rx="4" /><path d="M14 27 L13 32 L19 27" /><path d="M13 18 L27 18" /><path d="M13 22 L23 22" /></g>
      <g {...S} className="c-draw"><path d="M10 50 L10 54" /><path d="M14 46 L14 58" /><path d="M18 49 L18 55" /><path d="M22 44 L22 60" /><path d="M26 48 L26 56" /><path d="M30 51 L30 53" /></g>
      <g {...S} className="c-draw"><path d="M8 86 Q20 75 32 86 Q20 97 8 86 Z" /><circle cx="20" cy="86" r="3.5" /></g>
      <g {...S} className="c-draw"><rect x="8" y="108" width="24" height="16" rx="2.5" /><path d="M8 110 L20 118 L32 110" /></g>
      <g {...S} className="c-draw c-accent"><path d="M38 20 C56 20 60 62 70 66" /><path d="M38 52 C52 52 60 64 68 68" /><path d="M38 86 C52 86 60 76 68 72" /><path d="M38 116 C56 116 60 78 70 74" /></g>
      <g {...S} className="c-draw c-accent" transform="translate(64 47) scale(0.46)">
        <path d="M16 50 C25 18 74 16 84 49 C75 82 26 84 16 50" /><path d="M22 30 C43 14 76 33 76 57 C62 82 29 75 22 30" /><path d="M23 69 C35 34 65 25 81 45 C75 70 48 86 23 69" /><path d="M33 17 C62 27 76 52 61 79 C35 77 19 48 33 17" />
      </g>
      <circle cx="87" cy="70" r="5" className="c-core-dot" />
      <g {...S} className="c-draw"><path d="M106 70 L124 70" /><path d="M124 34 L124 106" /><path d="M124 34 L132 34" /><path d="M124 70 L132 70" /><path d="M124 106 L132 106" /></g>
      <g className="c-chip c-chip--ok"><rect x="136" y="25" width="54" height="18" rx="9" /><path d="M155 34 L159 38 L166 30" /></g>
      <g className="c-chip c-chip--no"><rect x="136" y="61" width="54" height="18" rx="9" /><path d="M159 65 L167 75 M167 65 L159 75" /></g>
      <g className="c-chip c-chip--mid"><rect x="136" y="97" width="54" height="18" rx="9" /><path d="M157 106 L169 106" /></g>
    </svg>
  );
}

function Manager() {
  return (
    <svg viewBox="0 0 200 140" aria-hidden="true">
      <g {...S} className="c-draw"><rect x="20" y="14" width="104" height="112" rx="6" /></g>
      {[34, 62, 90].map((y, i) => (
        <g key={y} {...S} className={`c-draw${i === 1 ? " c-accent" : ""}`}><circle cx="38" cy={y + 8} r="6" /><path d={`M52 ${y + 4} L104 ${y + 4}`} /><path d={`M52 ${y + 12} L84 ${y + 12}`} /></g>
      ))}
      <g {...S} className="c-draw c-accent"><path d="M124 70 L134 70" /><path d="M134 50 L186 50 L186 98 L152 98 L142 108 L144 98 L134 98 Z" /></g>
      <g {...S} className="c-draw"><path d="M144 64 L176 64" /><path d="M144 74 L170 74" /><path d="M144 84 L160 84" /></g>
    </svg>
  );
}

function NextSessions() {
  const dots = [["mid", 34], ["no", 66], ["ok", 98], ["ok", 130], ["ok", 162]] as const;
  return (
    <svg viewBox="0 0 200 140" aria-hidden="true">
      <g {...S} className="c-draw"><path d="M20 70 L184 70" /><path d="M176 64 L184 70 L176 76" /></g>
      {dots.map(([tone, x]) => <circle key={x} cx={x} cy="70" r="7" className={`c-dot c-dot--${tone}`} />)}
      <g {...S} className="c-draw c-accent"><path d="M34 46 C70 40 110 30 162 24" /></g>
      <g {...S} className="c-draw c-faint"><rect x="34" y="98" width="128" height="20" rx="10" strokeDasharray="3 4" /></g>
      <text x="98" y="111.5" textAnchor="middle" className="c-svg-label">DEAL STAGES · IN PILOT</text>
    </svg>
  );
}

const scenes = [
  { n: "01", title: "Training", text: "Your team learns a skill in your LMS. In pilot, MIRA records the session automatically, with consent.", Art: Training },
  { n: "02", title: "Real work", text: "Real customer conversations, from calls to WhatsApp and email, are captured with every participant’s consent. In pilot.", Art: Work },
  { n: "03", title: "MIRA core", text: "MIRA reads words, voice, video and written messages together and checks them against the trained skills. In pilot.", Art: CoreScene },
  { n: "04", title: "Manager", text: "The manager sees who needs support on which skill, with the quote behind it. In pilot.", Art: Manager },
  { n: "05", title: "Next sessions", text: "Later sessions show whether the skill now shows up. Deal-stage comparison: in pilot.", Art: NextSessions },
] as const;

export function Story() {
  const root = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const list = root.current;
    if (!list || window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    list.querySelectorAll<HTMLElement>(".c-story__scene").forEach((scene) => {
      let n = 0;
      scene.querySelectorAll<SVGGeometryElement>(".c-draw:not(.c-faint) > *:not(text)").forEach((shape) => {
        shape.setAttribute("pathLength", "1");
        shape.style.setProperty("--o", String(n++));
      });
      let k = 0;
      scene.querySelectorAll<SVGElement>(".c-chip, .c-dot, .c-svg-label, .c-faint").forEach((el) => el.style.setProperty("--k", String(k++)));
    });
    list.classList.add("is-anim");
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-drawn");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.45 });
    list.querySelectorAll(".c-story__scene").forEach((scene) => observer.observe(scene));
    return () => observer.disconnect();
  }, []);
  return (
    <ol ref={root} className="c-story" aria-label="How MIRA fits into your team’s work">
      {scenes.map(({ n, title, text, Art }, index) => (
        <li key={n} className="c-story__scene" style={{ "--s": index } as CSSProperties}>
          <div className="c-story__art"><Art /></div>
          <div className="c-story__copy"><span className="c-mono">{n} · {title}</span><p>{text}</p></div>
        </li>
      ))}
    </ol>
  );
}
