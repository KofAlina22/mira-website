import logo from "../../../assets/mira-logo-icon.png";
import wordmark from "../../../assets/mira-wordmark-header.png";

export function SiteFooter() {
  return <footer className="site-footer"><a href="/" className="brand footer-brand" aria-label="MIRA home"><img className="footer-brand-icon" src={logo} alt="" width="38" height="38"/><span><img className="footer-brand-wordmark" src={wordmark} alt="" width="96"/></span></a><nav aria-label="Footer navigation"><a href="/#platform">Platform</a><a href="/#evidence">Evidence</a><a href="/#product">Product</a><a href="/#teams">Teams</a><a href="/security">Security</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="mailto:hello@ai-mira.tech">Contact</a><a href="/#start">Login</a></nav><span>© 2026 MIRA Inc.</span></footer>;
}
