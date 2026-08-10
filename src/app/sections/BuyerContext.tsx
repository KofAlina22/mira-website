import { KeyboardEvent, useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Reveal } from "../components/ui/Reveal";

type BuyerRole = "ld" | "rev";
const STORAGE_KEY = "mira:public-buyer-context";
const roles: BuyerRole[] = ["ld", "rev"];

const content = {
  ld: {
    eyebrow: "Learning & Development",
    headline: "Prove what your programmes actually changed.",
    lead: "Learning completion is not enough. Training happened. But what actually landed?",
    points: ["What was understood", "What remained unclear", "What needs reinforcement", "Whether learning transferred into later sessions or work contexts"],
    closing: "Session-level understanding, grey zones, reinforcement and learning transfer — linked to evidence.",
  },
  rev: {
    eyebrow: "Sales & Revenue",
    headline: "See whether the training reached the call.",
    lead: "Sales teams invest in training, coaching and enablement. The missing question is whether the trained skill appears when the customer conversation actually happens.",
    points: ["Where trained skills appear in customer conversations", "Where skill transfer breaks", "Which execution gaps need attention", "Where evidence can sharpen coaching priorities"],
    closing: "Gong tells you what was said on the call. MIRA tells you what made it from the training into the call — and where the skill transfer broke.",
  },
} as const;

function validRole(value: string | null): value is BuyerRole { return value === "ld" || value === "rev"; }
function initialRole(): BuyerRole {
  const urlRole = new URLSearchParams(window.location.search).get("role");
  if (validRole(urlRole)) return urlRole;
  try { const savedRole = window.localStorage.getItem(STORAGE_KEY); if (validRole(savedRole)) return savedRole; } catch { /* Storage may be unavailable. */ }
  return "ld";
}

export function BuyerContext() {
  const [role, setRole] = useState<BuyerRole>(initialRole);
  const selected = content[role];
  useEffect(() => { try { window.localStorage.setItem(STORAGE_KEY, role); } catch { /* Storage may be unavailable. */ } }, [role]);
  const selectRole = (nextRole: BuyerRole) => {
    if (nextRole === role) return;
    setRole(nextRole);
    const url = new URL(window.location.href);
    url.searchParams.set("role", nextRole);
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    // Analytics hook point: role_toggle_switch { role: nextRole }
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const nextRole = event.key === "Home" || event.key === "ArrowLeft" ? roles[0] : roles[1];
    selectRole(nextRole);
    document.getElementById(`buyer-role-${nextRole}`)?.focus();
  };
  return <section className="buyer-context" id="buyer-context"><div className="section buyer-context__inner"><Reveal className="buyer-context__intro"><div><p className="eyebrow">Choose your context</p><h2>One intelligence layer. Two enterprise questions.</h2></div><div className="buyer-toggle" role="radiogroup" aria-label="Buyer context" onKeyDown={handleKeyDown}>{roles.map((item)=><button id={`buyer-role-${item}`} key={item} type="button" role="radio" aria-checked={role===item} tabIndex={role===item?0:-1} className={role===item?"is-selected":""} onClick={()=>selectRole(item)}>{item==="ld"?"Learning & Development":"Sales & Revenue"}</button>)}</div></Reveal><Reveal key={role} className="buyer-context__panel" delay={40}><div><p className="eyebrow">{selected.eyebrow}</p><h3>{selected.headline}</h3><p className="buyer-context__lead">{selected.lead}</p></div><div className="buyer-context__details"><ul>{selected.points.map((point)=><li key={point}><CheckCircle2 size={16}/><span>{point}</span></li>)}</ul><p>{selected.closing}</p></div></Reveal></div></section>;
}
