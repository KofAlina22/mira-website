import logo from "../../../assets/mira-logo-icon.png";
import wordmark from "../../../assets/mira-wordmark-header.png";

export function SiteFooter() {
  return (
    <footer className="c-footer">
      <div className="c-footer__top">
        <div className="c-footer__about">
          <a href="/" className="brand footer-brand" aria-label="MIRA home"><img className="footer-brand-icon" src={logo} alt="" width="38" height="38" /><span><img className="footer-brand-wordmark" src={wordmark} alt="" width="96" /></span></a>
          <p>MIRA helps companies turn training into skills used on the job.</p>
          <span className="c-footer__status">Private MVP</span>
        </div>
        <nav className="c-footer__cols" aria-label="Footer navigation">
          <div><h2>Product</h2><a href="/#how">How it works</a><a href="/#report">Sample report</a><a href="/#pilot">Pilot</a><a href="/#faq">FAQ</a></div>
          <div><h2>Trust</h2><a href="/security">Security</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></div>
          <div><h2>Contact</h2><a href="mailto:hello@ai-mira.tech">hello@ai-mira.tech</a><span>We reply by email.</span></div>
        </nav>
      </div>
      <p className="c-footer__legal">© 2026 MIRA Capability Intelligence, Inc.</p>
    </footer>
  );
}
