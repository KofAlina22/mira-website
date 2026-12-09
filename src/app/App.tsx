import { CrmCallbackGate } from "./admin/CrmAuth";
import { useEffect, useState } from "react";
import { SiteHeader } from "./components/layout/SiteHeader";
import { SiteFooter } from "./components/layout/SiteFooter";
import { BuyerContext } from "./sections/BuyerContext";
import { EarlyAccessModal, openEarlyAccess } from "./components/early-access/EarlyAccessModal";
import { LeadsDashboard } from "./admin/LeadsDashboard";
import { useOverflowAudit } from "./hooks/useOverflowAudit";
import { DashboardLightbox } from "./components/dashboard/DashboardLightbox";
import { CoreHero, CoreProblem, DesignPartner, HowItWorks, SampleReport, TeamCTA } from "./sections/CoreSections";
import { TrustPage } from "./pages/TrustPage";
import { FAQ, TrustAndSecurity } from "./sections/TrustAndFAQ";

export default function App() {
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  const isAdmin = path === "/admin/leads";
  const trustRoute = (["/security", "/privacy", "/terms"] as const).find((route) => route === path)?.slice(1) as "security" | "privacy" | "terms" | undefined;
  useOverflowAudit(isAdmin);
  const [ctaInView, setCtaInView] = useState(true);
  useEffect(() => {
    if (isAdmin || trustRoute || !("IntersectionObserver" in window)) return;
    // Hide the mobile sticky CTA while the hero or final CTA is on screen, so two identical buttons never stack.
    const targets = [".c-hero .c-actions", ".c-final", ".site-footer"].map((selector) => document.querySelector(selector)).filter((el): el is Element => Boolean(el));
    const visible = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) visible.add(entry.target); else visible.delete(entry.target); });
      setCtaInView(visible.size > 0);
    });
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [isAdmin, trustRoute]);
  useEffect(() => {
    if (!isAdmin) return;
    document.title = "Leads — MIRA";
    document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.setAttribute("content", "noindex, nofollow, noarchive");
  }, [isAdmin]);

  if (isAdmin) return <CrmCallbackGate><LeadsDashboard /></CrmCallbackGate>;
  if (trustRoute) return <TrustPage route={trustRoute}/>;

  return (
    <div className="site-shell core-ui">
      <a className="skip-link" href="#content">Skip to content</a>
      <SiteHeader />
      <main id="content">
        <CoreHero />
        <CoreProblem />
        <HowItWorks />
        <SampleReport />
        <BuyerContext />
        <DesignPartner />
        <TrustAndSecurity />
        <FAQ />
        <TeamCTA />
      </main>
      <SiteFooter />
      <a className={`mobile-sticky-cta${ctaInView ? " is-hidden" : ""}`} aria-hidden={ctaInView || undefined} tabIndex={ctaInView ? -1 : undefined} href="#early-access" onClick={(event) => { event.preventDefault(); openEarlyAccess("mobile_sticky", event.currentTarget); }}>Become a design partner</a>
      <EarlyAccessModal />
      <DashboardLightbox />
    </div>
  );
}
