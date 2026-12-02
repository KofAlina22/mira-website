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
import { TrustPage } from "./pages/TrustPage";
import { FAQ, TrustAndSecurity } from "./sections/TrustAndFAQ";

export default function App() {
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  const isAdmin = path === "/admin/leads";
  const trustRoute = (["/security", "/privacy", "/terms"] as const).find((route) => route === path)?.slice(1) as "security" | "privacy" | "terms" | undefined;
  useOverflowAudit(isAdmin);
  useEffect(() => {
    if (!isAdmin) return;
    document.title = "Leads — MIRA";
    document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.setAttribute("content", "noindex, nofollow, noarchive");
  }, [isAdmin]);

  if (isAdmin) return <LeadsDashboard />;
  if (trustRoute) return <TrustPage route={trustRoute}/>;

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
        <TrustAndSecurity />
        <FAQ />
        <FinalCTA />
      </main>
      <SiteFooter />
      <a className="mobile-sticky-cta" href="#early-access" onClick={(event) => { event.preventDefault(); openEarlyAccess("mobile_sticky", event.currentTarget); }}>Become a design partner</a>
      <EarlyAccessModal />
      <DashboardLightbox />
    </div>
  );
}
