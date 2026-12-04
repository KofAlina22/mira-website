import logo from "../../../assets/mira-logo-icon.png";
import wordmark from "../../../assets/mira-wordmark-header.png";

export function SiteFooter() {
  return <footer className="site-footer"><a href="/" className="brand footer-brand" aria-label="MIRA home"><img className="footer-brand-icon" src={logo} alt="" width="38" height="38"/><span><img className="footer-brand-wordmark" src={wordmark} alt="" width="96"/></span></a><nav aria-label="Footer navigation"><a href="/#how">How it works</a><a href="/#report">Sample report</a><a href="/#pilot">Pilot</a><a href="/security">Security</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="mailto:hello@ai-mira.tech">Contact</a></nav><span>© 2026 MIRA Capability Intelligence, Inc.</span></footer>;
}
