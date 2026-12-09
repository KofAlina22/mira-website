import type { ReactNode } from "react";
import { SiteHeader } from "../components/layout/SiteHeader";
import { SiteFooter } from "../components/layout/SiteFooter";
import { EarlyAccessModal } from "../components/early-access/EarlyAccessModal";

type TrustRoute = "security" | "privacy" | "terms";
type Page = { eyebrow: string; title: string; intro: string; sections: { title: string; body: ReactNode }[] };
const contact = <a href="mailto:hello@ai-mira.tech">hello@ai-mira.tech</a>;

const pages: Record<TrustRoute, Page> = {
  security: { eyebrow: "Trust centre", title: "Security at MIRA", intro: "MIRA is being designed with enterprise privacy and security requirements in mind. This page describes the current website and early-access architecture without claiming certifications that have not been obtained.", sections: [
    { title: "Data protection approach", body: <p>The design-partner form collects work email, company, role and team size with consent; name, tools and goal are optional. Product data handling and retention controls will be documented before broader product access.</p> },
    { title: "Access control", body: <p>The internal lead dashboard requires authentication. Administrative requests are checked server-side, and privileged Supabase credentials are kept in server-side environment variables rather than exposed to the browser.</p> },
    { title: "Infrastructure and secrets", body: <p>The public site is deployed on Cloudflare and early-access lead records are stored in Supabase. Deployment secrets are supplied through the hosting environment. Registration notifications may be delivered through Resend and, when configured, Telegram.</p> },
    { title: "Data ownership and consent", body: <p>Submitting the form does not transfer ownership of your information to MIRA. Early-access contact data is collected only after explicit consent. MIRA’s product concept is designed around consent before recorded-session analysis begins.</p> },
    { title: "Deletion and retention", body: <p>Early-access records are retained while MIRA evaluates and communicates about access. You may request deletion or ask a security question at {contact}. Formal product retention schedules are still being developed.</p> },
  ] },
  privacy: { eyebrow: "Interim notice", title: "Privacy notice", intro: "This interim notice explains how the MIRA public website handles information during the early-access stage. It is intended to be clear and practical while the product and its final legal framework are still being developed.", sections: [
    { title: "Information you provide", body: <p>When you submit a design-partner application with consent, we collect your work email, company, role and team-size bucket. You may optionally provide your name, CRM, call-recording tool and goal. If you contact us by email, we receive the information you choose to include in that message.</p> },
    { title: "Basic technical and attribution information", body: <p>A registration may include browser locale, device category, country code supplied by Cloudflare, referrer origin (without its path or query), and campaign parameters such as UTM source, medium, and campaign. These fields may be absent.</p> },
    { title: "Website conversion measurement", body: <p>When enabled, first-party website measurement records page views, design-partner button clicks and form steps without recording field contents. Random identifiers live only in page memory for up to 30 minutes; we do not use persistent analytics identifiers, fingerprinting or session replay. Anonymous measurement records expire within 30 days. We keep notification outcome diagnostics for up to 90 days. Telegram lead alerts contain limited business information and a protected CRM link, not your email or other personal form contents.</p> },
    { title: "How we use information", body: <p>We use this information to record and respond to early-access interest, understand where enquiries came from, prevent duplicate registrations, operate the internal lead workflow, and protect the form from misuse.</p> },
    { title: "Service providers", body: <p>The current website architecture uses Cloudflare for hosting and request handling and Supabase for lead storage and authentication. Resend may send registration notifications, and Telegram notifications may be enabled for the MIRA team. Email communication is handled by the providers serving the ai-mira.tech mailbox.</p> },
    { title: "Retention, deletion, and your choices", body: <p>We keep early-access information for up to 24 months after our last contact, unless you ask us to delete it earlier. We handle verified deletion requests within 30 days. You may ask to access, correct, or delete your information, or withdraw future contact consent, by emailing {contact}. Applicable rights vary by location.</p> },
    { title: "Pilot and product data", body: <p>This notice covers the public website and early-access enquiries only. Recordings and other data processed in a pilot are covered by the pilot agreement, the data processing agreement and the notice given to each participant.</p> },
    { title: "Updates and contact", body: <p>We may update this notice as the product and its data practices develop. Material changes will be reflected on this page. Questions and privacy requests can be sent to {contact}.</p> },
  ] },
  terms: { eyebrow: "Website terms", title: "Terms of use", intro: "These terms are between you and MIRA Capability Intelligence, Inc. (“MIRA”). These interim terms cover use of the MIRA public website and expressions of interest in early access. MIRA does not currently offer a paid self-service product through this website.", sections: [
    { title: "Website use", body: <p>You may use this website to learn about MIRA and contact the team. You must not interfere with the site, attempt unauthorised access, submit malicious material, or use automated activity that disrupts the service.</p> },
    { title: "Product-concept information", body: <p>Descriptions, interface previews, metrics, integrations, and future capabilities may represent product concepts or plans. They are provided for information and may change before general availability.</p> },
    { title: "Early access and design-partner interest", body: <p>Submitting an enquiry records your interest; it does not guarantee access, establish a customer relationship, or create a paid subscription. Any later pilot or design-partner arrangement may require separate written terms.</p> },
    { title: "Intellectual property", body: <p>The MIRA name, branding, website design, text, and product concepts are owned by MIRA or used with permission. These terms do not grant rights to copy or commercially exploit them.</p> },
    { title: "Availability and warranties", body: <p>The website and preview material are provided on an “as available” basis. During this early stage, we do not promise uninterrupted availability, that every described capability will launch, or that preview material is suitable for a particular purpose.</p> },
    { title: "Responsibility and contact", body: <p>To the extent permitted by applicable law, MIRA is not responsible for indirect losses arising solely from reliance on public preview material. Nothing here excludes rights or responsibilities that cannot legally be excluded. Questions can be sent to {contact}. These terms are governed by the laws of the State of Delaware, without regard to conflict-of-law rules.</p> },
  ] },
};

// Founder/legal review is required before large-scale launch, including jurisdiction,
// controller identity/address, retention periods, and final limitation language.
export function TrustPage({ route }: { route: TrustRoute }) {
  const page = pages[route];
  return <div className="site-shell trust-shell core-ui"><a className="skip-link" href="#content">Skip to content</a><SiteHeader/><main id="content" className="trust-page"><header><p className="eyebrow">{page.eyebrow}</p><h1>{page.title}</h1><p>{page.intro}</p></header><div className="trust-page__sections">{page.sections.map((section)=><section key={section.title}><h2>{section.title}</h2>{section.body}</section>)}</div><aside><strong>Early-stage notice</strong><p>This page reflects MIRA’s current public-site and early-access setup. It is not a claim of certification and remains subject to founder and legal review before large-scale launch.</p></aside></main><SiteFooter/><EarlyAccessModal/></div>;
}
