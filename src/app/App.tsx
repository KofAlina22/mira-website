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
    const titles = { security: "Security — MIRA", privacy: "Privacy — MIRA", terms: "Terms — MIRA" };
    const descriptions = {
      security: "How MIRA approaches security, access control, infrastructure, consent, and early-access data.",
      privacy: "How the MIRA public website handles early-access contact, technical, and attribution information.",
      terms: "Interim terms for the MIRA public website and early-access or design-partner interest.",
    };
    document.title = isAdmin ? "Leads — MIRA" : trustRoute ? titles[trustRoute] : "MIRA — Evidence-Based Learning Intelligence";
    document.documentElement.lang = "en";
    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (isAdmin) robots?.setAttribute("content", "noindex, nofollow, noarchive");
    if (trustRoute) {
      document.querySelector<HTMLMetaElement>('meta[name="description"]')?.setAttribute("content", descriptions[trustRoute]);
      document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.setAttribute("href", `https://ai-mira.tech/${trustRoute}/`);
      document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.setAttribute("content", `https://ai-mira.tech/${trustRoute}/`);
    }
  }, [isAdmin, trustRoute]);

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
      <a className="mobile-sticky-cta" href="#early-access" onClick={(event) => { event.preventDefault(); openEarlyAccess("mobile_sticky", event.currentTarget); }}>Try MIRA</a>
      <EarlyAccessModal />
      <DashboardLightbox />
    </div>
  );
}
