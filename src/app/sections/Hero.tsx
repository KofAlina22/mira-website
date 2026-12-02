import { ArrowRight } from "lucide-react";
import { openEarlyAccess } from "../components/early-access/EarlyAccessModal";
import { IntelligenceArchitecture } from "../components/hero/IntelligenceArchitecture";

export function Hero() {
  return <section className="hero section v3-hero"><div className="hero-copy"><p className="eyebrow">Understanding Intelligence</p><h1>Know what actually landed.</h1><p className="v3-hero__lead">MIRA analyses a recorded session and shows what was understood, what stayed unclear, and what needs attention — with findings linked to source quotes and, where available, timestamps.</p><div className="hero-actions"><a className="button button--primary" href="#early-access" onClick={(event)=>{event.preventDefault();openEarlyAccess("hero",event.currentTarget)}}>Request a design-partner conversation <ArrowRight size={15}/></a><a className="button button--secondary" href="#product">See how it works</a></div><div className="hero-notes"><span>Evidence-linked</span><span>Private MVP</span><span>No ratings or HR decisions</span></div></div><div className="hero-dashboard"><IntelligenceArchitecture /></div></section>;
}
