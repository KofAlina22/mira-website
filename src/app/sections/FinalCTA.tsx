import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Reveal } from "../components/ui/Reveal";
import { openEarlyAccess } from "../components/early-access/EarlyAccessModal";
import { DesignPartnerCTA } from "./PositioningSections";

export function FinalCTA() {
  return <section className="signup-wrap v3-final" id="start"><div className="section"><Reveal className="v3-final__question"><p className="eyebrow">The executive question</p><h2>If your CEO asked today…<br/><span>Could you prove your training works?</span></h2><p>Not with completed courses, certificates or learning hours.</p></Reveal><Reveal className="v3-final__proof" delay={70}><span>Can you prove:</span><div>{["Behaviour changed","Sales improved","Execution became better","Business performance increased"].map(item=><p key={item}><CheckCircle2 size={15}/>{item}</p>)}</div></Reveal><Reveal className="v3-final__close" delay={120}><h3>Companies don’t need more training.</h3><p>They need evidence that learning improves performance.</p><div><a className="button button--primary" href="#early-access" onClick={(event)=>{event.preventDefault();openEarlyAccess("final_cta",event.currentTarget)}}>Try MIRA <ArrowRight size={14}/></a><DesignPartnerCTA source="final_cta_design_partner"/></div></Reveal></div></section>;
}
