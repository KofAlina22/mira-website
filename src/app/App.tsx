import { useEffect } from "react";
import { SiteHeader } from "./components/layout/SiteHeader";
import { SiteFooter } from "./components/layout/SiteFooter";
import { Hero } from "./sections/Hero";
import { Problem } from "./sections/Problem";
import { BuyerContext } from "./sections/BuyerContext";
import { ProductPreview } from "./sections/ProductPreview";
import { FinalCTA } from "./sections/FinalCTA";
import { EarlyAccessModal, openEarlyAccess } from "./components/early-access/EarlyAccessModal";
import { LeadsDashboard } from "./admin/LeadsDashboard";
import { useOverflowAudit } from "./hooks/useOverflowAudit";
import { DashboardLightbox } from "./components/dashboard/DashboardLightbox";
import { Audiences, CoreIdea, EvidenceGap, OrganizationCTA, PerformanceGap, PersonalIntelligence } from "./sections/PositioningSections";

export default function App() {
  const isAdmin = window.location.pathname.replace(/\/$/, "") === "/admin/leads";
  useOverflowAudit(isAdmin);
  useEffect(() => {
    document.title = isAdmin ? "Leads — MIRA" : "MIRA — Know what actually landed";
    document.documentElement.lang = "en";
  }, [isAdmin]);

  if (isAdmin) return <LeadsDashboard />;

  return (
    <div className="site-shell">
      <a className="skip-link" href="#content">Skip to content</a>
      <SiteHeader />
      <main id="content">
        <Hero />
        <Problem />
        <EvidenceGap />
        <CoreIdea />
        <PerformanceGap />
        <ProductPreview />
        <BuyerContext />
        <Audiences />
        <OrganizationCTA />
        <PersonalIntelligence />
        <FinalCTA />
      </main>
      <SiteFooter />
      <a className="mobile-sticky-cta" href="#early-access" onClick={(event) => { event.preventDefault(); openEarlyAccess("mobile_sticky", event.currentTarget); }}>Try MIRA</a>
      <EarlyAccessModal />
      <DashboardLightbox />
    </div>
  );
}
