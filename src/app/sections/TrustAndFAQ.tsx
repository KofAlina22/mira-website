import { useState, type ReactNode } from "react";
import { ArrowRight, Database, Eye, LockKeyhole, ShieldCheck } from "lucide-react";
import { Reveal } from "../components/ui/Reveal";
import { openEarlyAccess } from "../components/early-access/EarlyAccessModal";

const trustItems = [
  [ShieldCheck, "Consent first", "Analysis starts only after required participant consent is confirmed."],
  [LockKeyhole, "Controlled access", "Administrative and privileged operations use authenticated, server-side access controls."],
  [Database, "Data minimisation", "MIRA collects only the information needed for the current early-access and product workflow."],
  [Eye, "Transparent architecture", "Current providers are disclosed, and public claims stay within the product’s actual security posture."],
] as const;

const faqItems: { question: string; answer: ReactNode }[] = [
  { question: "How does MIRA connect learning to business outcomes?", answer: "MIRA links evidence from learning sessions with subsequent execution and business signals, helping teams see what appears to transfer into real work and where gaps remain — without treating correlation as guaranteed causality." },
  { question: "How is MIRA different from an LMS or conversation-intelligence tool?", answer: "MIRA is not intended to replace your learning or business stack. It adds an intelligence and evidence layer that connects what happened during learning with what happened afterwards." },
  { question: "What evidence does MIRA actually provide?", answer: "MIRA works at session, topic and group level. Findings are linked back to evidence in the source material where available, so teams can inspect the basis for an insight." },
  { question: "Can MIRA show whether training changed performance?", answer: "MIRA is designed to connect learning evidence with later execution and business signals, helping teams evaluate whether expected changes appear in practice rather than claiming automatic or definitive causation." },
  { question: "Does MIRA evaluate individual employees?", answer: "MIRA’s public product direction is not individual employee scoring or psychological profiling. The focus is session-, topic- and group-level evidence." },
  { question: "How does MIRA fit into our existing stack?", answer: "The current early-access workflow starts with direct upload. Connectors to meeting, learning and business platforms are part of the product direction, allowing MIRA to complement the systems teams already use." },
  { question: "How is our data protected?", answer: <>MIRA is designed around consent, data minimisation, controlled server-side privileged access and transparent architecture. Read the <a href="/security">Security overview</a> and <a href="/privacy">Privacy notice</a>.</> },
  { question: "How can my team get early access?", answer: <>MIRA is being prepared for early access. Teams can submit the shared <button className="v3-faq__action" type="button" onClick={(event)=>openEarlyAccess("faq",event.currentTarget)}>Try MIRA</button> form and the team will follow up when access is available.</> },
];

export function TrustAndSecurity() {
  return <section className="v3-trust" id="trust"><div className="section"><Reveal className="v3-section-heading"><p className="eyebrow">Trust &amp; Security</p><h2>Built for evidence. Designed for trust.</h2><p>MIRA is designed around explicit consent, controlled access and evidence-linked analysis. We minimise the data used for early access and keep privileged credentials server-side.</p></Reveal><div className="v3-trust__grid">{trustItems.map(([Icon,title,text],index)=><Reveal className="v3-trust__item" key={title} delay={index*45}><span><Icon size={18}/></span><div><h3>{title}</h3><p>{text}</p></div></Reveal>)}</div><Reveal className="v3-trust__link"><a href="/security">Read about security <ArrowRight size={14}/></a></Reveal></div></section>;
}

export function FAQ() {
  const [openIndex,setOpenIndex] = useState<number|null>(null);
  return <section className="v3-faq" id="faq"><div className="section v3-faq__layout"><Reveal className="v3-faq__intro"><p className="eyebrow">Frequently asked questions</p><h2>Questions enterprise teams ask.</h2><p>How MIRA fits your stack, connects learning to outcomes, and handles evidence responsibly.</p></Reveal><div className="v3-faq__list">{faqItems.map(({question,answer},index)=>{const open=openIndex===index;const triggerId=`faq-trigger-${index}`;const panelId=`faq-panel-${index}`;return <Reveal className={`v3-faq__item${open?" is-open":""}`} key={question} delay={index*30}><h3><button id={triggerId} type="button" aria-expanded={open} aria-controls={panelId} onClick={()=>setOpenIndex(open?null:index)}><span>{question}</span><span className="v3-faq__icon" aria-hidden="true">{open?"−":"+"}</span></button></h3><div id={panelId} role="region" aria-labelledby={triggerId} hidden={!open} className="v3-faq__answer"><p>{answer}</p></div></Reveal>})}</div></div></section>;
}
