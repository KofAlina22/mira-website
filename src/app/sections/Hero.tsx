import { ArrowRight } from "lucide-react";
import executiveOverview from "../../assets/mira-executive-overview-approved.png";
import { openEarlyAccess } from "../components/early-access/EarlyAccessModal";
import { openDashboardLightbox } from "../components/dashboard/DashboardLightbox";

export function Hero() {
  const alt = "MIRA Executive Overview dashboard";
  return <section className="hero section v3-hero"><div className="hero-copy"><p className="eyebrow">Understanding Intelligence</p><h1>Know what actually landed.</h1><p className="v3-hero__lead">MIRA analyses a recorded session and shows what was understood, what stayed unclear, and what needs attention — with every finding linked to the moment it came from.</p><div className="hero-actions"><a className="button button--primary" href="#early-access" onClick={(event)=>{event.preventDefault();openEarlyAccess("hero",event.currentTarget)}}>Analyse your first session <ArrowRight size={15}/></a><a className="button button--secondary" href="#product">See how it works</a></div><div className="hero-notes"><span>Evidence-linked</span><span>Human-validated</span><span>Session-level, not people-scoring</span></div></div><div className="hero-dashboard"><span className="product-concept-label">Product concept</span><div className="product-stage"><div className="hero-product-image-scroll"><button className="dashboard-zoom-trigger" type="button" aria-label="Open MIRA Executive Overview product concept" onClick={(event)=>openDashboardLightbox(executiveOverview,alt,event.currentTarget,"Product concept")}><img className="hero-product-image" src={executiveOverview} alt={alt} draggable={false}/></button></div></div></div></section>;
}
