import { useState, type ReactNode } from "react";
import { ArrowRight, Database, Eye, LockKeyhole, ShieldCheck } from "lucide-react";
import { Reveal } from "../components/ui/Reveal";
import { openEarlyAccess } from "../components/early-access/EarlyAccessModal";

const trustItems = [
  [ShieldCheck, "Consent first", "Recordings must be shared only with participants’ consent. Recording inside MIRA requires consent before capture."],
  [LockKeyhole, "Controlled access", "Administrative and privileged operations are designed around authenticated, server-side access controls."],
  [Database, "Data minimisation", "We limit early-access data to a work email, consent and basic attribution, and design product data collection around each pilot’s stated purpose."],
  [Eye, "Honest claims", "Public claims stay within the product’s actual capabilities and security posture."],
] as const;

const faqItems: { question: string; answer: ReactNode }[] = [
  { question: "How does MIRA connect learning to business outcomes?", answer: "MIRA is designed to analyse consented session recordings and show which trained skills were applied, which were not, and where the data is insufficient to say. Linking findings to business outcomes is in development; in a first pilot, outcome data such as deal stages can be shared by the client as an export. MIRA does not treat correlation as causality." },
  { question: "How is MIRA different from an LMS or conversation-intelligence tool?", answer: "MIRA is not intended to replace your learning or business stack. It adds an intelligence and evidence layer that connects what happened during learning with what happened afterwards." },
  { question: "What evidence does MIRA actually provide?", answer: "Findings are linked to source quotes and, where available, timestamps, so teams can inspect the basis for them. MIRA is designed to report insufficient evidence instead of guessing." },
  { question: "Can MIRA show whether training changed performance?", answer: "Not end to end yet. The private MVP is designed to show what landed in a session. Comparing later sessions and business signals is in development, and MIRA will not claim automatic causation." },
  { question: "Does MIRA evaluate individual employees?", answer: "Managers can see which participants may need support on a specific skill, with the evidence behind it, so they can offer coaching. MIRA does not score or rank people. Findings are suggestions for a manager to review, not decisions, and are not intended for hiring, pay, promotion, discipline or termination decisions. MIRA does not infer emotions, intent or attitudes. [ПОДТВЕРДИТЬ: Алина и Product — интерфейс не ранжирует людей и не сводит выводы в число на человека]" },
  { question: "Does MIRA use video signals such as gaze?", answer: "Yes, as one input among several. Alongside what participants say, MIRA is designed to use observable signals from video and voice — such as gaze direction, facial and head movement, gestures, pauses and talk time — to inform its findings on skill application. These signals are never standalone evidence: every finding still links to what was said in the recording. MIRA is designed to keep these signals as numerical features, not as stored images. Every participant must consent before analysis. MIRA does not infer emotions, intent or attitudes." },
  { question: "How does MIRA fit into our existing stack?", answer: "The current early-access workflow starts with direct upload. Connectors to meeting, learning and business platforms are part of the product direction, allowing MIRA to complement the systems teams already use." },
  { question: "How is our data protected?", answer: <>MIRA is designed around consent, data minimisation and controlled server-side privileged access. Read the <a href="/security">Security overview</a> and <a href="/privacy">Privacy notice</a>.</> },
  { question: "How can my team work with MIRA?", answer: <>MIRA is in private MVP, and we are looking for 3–5 design partners. <button className="v3-faq__action" type="button" onClick={(event)=>openEarlyAccess("faq",event.currentTarget)}>Request a design-partner conversation</button> and we will reply by email.</> },
];

export function TrustAndSecurity() {
  return <section className="v3-trust" id="trust"><div className="section"><Reveal className="v3-section-heading"><p className="eyebrow">Trust &amp; Security</p><h2>Built for evidence. Designed for trust.</h2><p>MIRA is designed around explicit consent, controlled access and evidence-linked analysis. We minimise the data used for early access and keep privileged credentials server-side.</p></Reveal><div className="v3-trust__grid">{trustItems.map(([Icon,title,text],index)=><Reveal className="v3-trust__item" key={title} delay={index*45}><span><Icon size={18}/></span><div><h3>{title}</h3><p>{text}</p></div></Reveal>)}</div><Reveal className="v3-trust__link"><a href="/security">Read about security <ArrowRight size={14}/></a></Reveal></div></section>;
}

export function FAQ() {
  const [openIndex,setOpenIndex] = useState<number|null>(null);
  return <section className="v3-faq" id="faq"><div className="section v3-faq__layout"><Reveal className="v3-faq__intro"><p className="eyebrow">Frequently asked questions</p><h2>Questions enterprise teams ask.</h2><p>How MIRA fits your stack, connects learning to outcomes, and handles evidence responsibly.</p></Reveal><div className="v3-faq__list">{faqItems.map(({question,answer},index)=>{const open=openIndex===index;const triggerId=`faq-trigger-${index}`;const panelId=`faq-panel-${index}`;return <Reveal className={`v3-faq__item${open?" is-open":""}`} key={question} delay={index*30}><h3><button id={triggerId} type="button" aria-expanded={open} aria-controls={panelId} onClick={()=>setOpenIndex(open?null:index)}><span>{question}</span><span className="v3-faq__icon" aria-hidden="true">{open?"−":"+"}</span></button></h3><div id={panelId} role="region" aria-labelledby={triggerId} hidden={!open} className="v3-faq__answer"><p>{answer}</p></div></Reveal>})}</div></div></section>;
}
