import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, BriefcaseBusiness, ChartNoAxesCombined, GraduationCap, Handshake, Headphones, Presentation, ShieldCheck, Sparkles, Target, Users } from "lucide-react";
import { Reveal } from "../components/ui/Reveal";
import { openEarlyAccess } from "../components/early-access/EarlyAccessModal";
import type { ActiveEarlyAccessSource } from "../../shared/earlyAccessSources";

export function CoreIdea() {
  return <section className="v3-thesis"><Reveal className="section v3-thesis__inner"><p><span>Training teaches.</span> <span>Performance proves.</span></p><strong>MIRA shows what landed.</strong></Reveal></section>;
}

const evidence = [
  { value: "$430B+", amount: 430, prefix: "$", suffix: "B+", label: "Global corporate training market.", source: "Global market estimates" },
  { value: "33%", amount: 33, prefix: "", suffix: "%", label: "Organizations explicitly measuring training’s financial impact.", source: "Training Industry / D2L" },
  { value: "90%", amount: 90, prefix: "", suffix: "%", label: "Organizations that find isolating training’s impact challenging.", source: "ATD research" },
];

function AnimatedMetric({ amount, prefix, suffix, label }: { amount: number; prefix: string; suffix: string; label: string }) {
  const ref = useRef<HTMLElement>(null);
  const [value, setValue] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) { setValue(amount); return; }
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const startedAt = performance.now();
      const tick = (now: number) => {
        const progress = Math.min((now - startedAt) / 950, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        setValue(Math.round(amount * eased));
        if (progress < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, { threshold: 0.35 });
    observer.observe(element);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [amount]);
  return <strong ref={ref} aria-label={label}>{prefix}{value}{suffix}</strong>;
}

export function EvidenceGap() {
  return <section className="section v3-evidence" id="evidence"><Reveal className="v3-section-heading"><p className="eyebrow">The Evidence Gap</p><h2>Investment is visible.<br/>Impact is not.</h2><p>Enterprise learning generates activity data. Leaders need evidence that capability changed and performance followed.</p></Reveal><div className="v3-kpis">{evidence.map((item,index)=><Reveal className="v3-kpi" key={item.value} delay={index*100}><AnimatedMetric amount={item.amount} prefix={item.prefix} suffix={item.suffix} label={item.value}/><p>{item.label}</p><span>{item.source}</span></Reveal>)}</div></section>;
}

const chain = [
  [GraduationCap,"Training","Programs delivered"],
  [Users,"Knowledge","What people understand"],
  [Target,"Skill execution","What people do differently"],
  [ChartNoAxesCombined,"Business performance","What improves as a result"],
] as const;

export function PerformanceGap() {
  return <section className="v3-performance" id="platform"><div className="section"><Reveal className="v3-section-heading v3-section-heading--light"><p className="eyebrow">The performance gap</p><h2>The missing link between learning and results.</h2><p>Most systems stop when training ends. MIRA begins where learning platforms stop.</p></Reveal><div className="v3-chain">{chain.map(([Icon,title,text],index)=><Reveal className={`v3-chain__step ${index>1?"is-highlighted":""}`} key={title} delay={index*60}><span><Icon size={19}/></span><div><b>{title}</b><small>{text}</small></div>{index<chain.length-1&&<ArrowDown className="v3-chain__arrow" size={16}/>}</Reveal>)}</div><Reveal className="v3-performance__statement"><span>Most companies measure</span><b>Training</b><i/><span>MIRA starts with</span><b>What landed</b><span>Next, in development:</span><b>Business performance</b></Reveal></div></section>;
}

const audiences = [
  [GraduationCap,"Learning & Development","Prove whether learning transfers into work."],
  [Presentation,"Sales Enablement","See which trained skills appear in customer conversations."],
  [ChartNoAxesCombined,"Revenue Teams","See which trained topics still need reinforcement. Links to deal outcomes are in development."],
  [Users,"HR & People","Understand capability beyond completion data."],
  [Headphones,"Customer Success","See what onboarding and enablement sessions actually landed."],
  [BriefcaseBusiness,"Leadership","Make workforce investments with evidence."],
] as const;

export function Audiences() {
  return <section className="section v3-audiences" id="teams"><Reveal className="v3-section-heading"><p className="eyebrow">Built for performance leaders</p><h2>One evidence layer across the enterprise.</h2><p>For every team accountable for turning human capability into business results.</p></Reveal><div className="v3-audience-grid">{audiences.map(([Icon,title,text],index)=><Reveal className="v3-audience-card" key={title} delay={index*45}><Icon size={18}/><h3>{title}</h3><p>{text}</p></Reveal>)}</div></section>;
}

export function OrganizationCTA() {
  return <Reveal className="section organization-cta"><div><p className="eyebrow">Across your organization</p><strong>See what MIRA could reveal across your organization.</strong></div><div><a className="button button--primary" href="#early-access" onClick={(event)=>{event.preventDefault();openEarlyAccess("organization_cta_design_partner",event.currentTarget)}}>Request a design-partner conversation <ArrowRight size={14}/></a></div></Reveal>;
}

export function EnterpriseUseCases() {
  const sales = ["Which sales skills are actually used?","Which coaching improves execution?","Which behaviours correlate with higher win rates?","Which objections are still missed?"];
  return <section className="v3-use-cases" id="use-cases"><div className="section v3-use-grid"><Reveal className="v3-use-card v3-use-card--sales"><p className="eyebrow">Sales performance intelligence</p><h2>Know what changes in the field.</h2><div>{sales.map(item=><p key={item}><ArrowRight size={14}/>{item}</p>)}</div><span>Training data + real execution + business outcomes</span></Reveal><Reveal className="v3-use-card v3-use-card--learning" delay={80}><p className="eyebrow">Learning performance intelligence</p><h2>Completion is the beginning, not the result.</h2><div className="v3-learning-chain">{["Understanding","Retention","Skill application","Business performance"].map((item,index)=><span key={item}><b>{item}</b>{index<3&&<ArrowRight size={13}/>}</span>)}</div><p>Measure whether knowledge survives, appears in work, and changes outcomes.</p></Reveal></div></section>;
}

export function PersonalIntelligence() {
  return <section className="section v3-personal"><Reveal className="v3-personal__card"><div><p className="eyebrow">Future direction</p><h2>Personal Intelligence</h2><p>A private AI workspace for people who want to understand how they learn, communicate and perform.</p><span className="v3-coming"><Sparkles size={13}/> In development</span></div><div className="v3-personal__uses">{["Personal learning","Interview preparation","Leadership development","Communication improvement","Negotiation practice","Public speaking","Career growth"].map(item=><span key={item}>{item}</span>)}</div></Reveal></section>;
}

// Temporary P8.1 compatibility seam: these CTA-specific source variants preserve
// Design Partner intent until the CRM has a dedicated `lead_type` field.
export function DesignPartnerCTA({ source }: { source: Extract<ActiveEarlyAccessSource, "organization_cta_design_partner" | "final_cta_design_partner"> }) {
  return <a className="button button--secondary" href="#early-access" onClick={(event)=>{event.preventDefault();openEarlyAccess(source,event.currentTarget)}}>Become a Design Partner <Handshake size={14}/></a>;
}
