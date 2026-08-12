import { ArrowRight } from "lucide-react";
import executiveOverview from "../../assets/mira-executive-overview-approved.png";
import sessionIntelligence from "../../assets/mira-session-intelligence-approved.png";
import { openDashboardLightbox } from "../components/dashboard/DashboardLightbox";
import { openEarlyAccess } from "../components/early-access/EarlyAccessModal";
import { Reveal } from "../components/ui/Reveal";

const annotations = [
  ["01", "Signal", "MIRA identifies what changed."],
  ["02", "Evidence", "Conclusions stay connected to supporting evidence."],
  ["03", "Decision", "See what appears ready for action — and what still needs validation."],
];

const journey = [
  {
    number: "01",
    label: "Input",
    title: "Start with the source.",
    copy: "Upload an approved recording and preserve the path back to the original evidence.",
    image: sessionIntelligence,
    alt: "MIRA Session Intelligence preview workspace with evidence linked to a recorded session",
    focus: "input",
  },
  {
    number: "02",
    label: "Intelligence",
    title: "Build the evidence layer.",
    copy: "MIRA is being built to connect signals, validation and supporting evidence instead of reducing a session to a summary.",
    image: executiveOverview,
    alt: "MIRA Executive Overview preview showing business signals, validation and evidence coverage",
    focus: "intelligence",
  },
  {
    number: "03",
    label: "Decision",
    title: "See what is ready for review.",
    copy: "Leaders can see what is validated, what still needs review, and where attention may be required.",
    image: executiveOverview,
    alt: "MIRA Executive Overview preview showing decision readiness, risks and milestones",
    focus: "decision",
  },
];

export function ProductPreview() {
  const executiveAlt = "MIRA Executive Overview preview workspace with illustrative business signals and validation data";

  return (
    <section className="report-wrap v3-product" id="product">
      <div className="section product-preview">
        <Reveal className="product-preview__intro">
          <div>
            <p className="eyebrow">Product preview</p>
            <h2>See what MIRA is being built to deliver.</h2>
            <p>From recorded sessions to evidence-linked signals, validation and decision-ready views.</p>
          </div>
          <span className="product-preview__stage">Private MVP · Preview workspace</span>
        </Reveal>

        <Reveal className="product-preview__primary" delay={80}>
          <div className="product-preview__disclosure">
            <span>Executive overview</span>
            <strong>Preview workspace · Illustrative data</strong>
          </div>
          <button
            className="dashboard-zoom-trigger product-preview__zoom"
            type="button"
            aria-label="Open MIRA Executive Overview product preview"
            onClick={(event) => openDashboardLightbox(executiveOverview, executiveAlt, event.currentTarget, "Preview workspace · Illustrative data")}
          >
            <picture>
              <img src={executiveOverview} alt={executiveAlt} loading="lazy" decoding="async" draggable={false} />
            </picture>
          </button>
        </Reveal>

        <div className="product-preview__annotations" aria-label="What the product preview represents">
          {annotations.map(([number, title, copy], index) => (
            <Reveal className="product-preview__annotation" key={title} delay={index * 50}>
              <span>{number}</span>
              <div><strong>{title}</strong><p>{copy}</p></div>
            </Reveal>
          ))}
        </div>

        <Reveal className="product-preview__journey-heading">
          <span>Input</span><i>→</i><span>Intelligence</span><i>→</i><span>Decision</span>
        </Reveal>

        <div className="product-preview__journey">
          {journey.map((step, index) => (
            <Reveal className="product-preview__step" key={step.label} delay={index * 60}>
              <div className={`product-preview__crop product-preview__crop--${step.focus}`}>
                <img src={step.image} alt={step.alt} loading="lazy" decoding="async" draggable={false} />
                <span>Preview workspace · Illustrative data</span>
              </div>
              <div className="product-preview__step-copy">
                <span>{step.number}</span>
                <div><small>{step.label}</small><h3>{step.title}</h3><p>{step.copy}</p></div>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal className="product-preview__mvp">
          <div>
            <p className="eyebrow">Private MVP</p>
            <strong>MIRA is currently in private MVP development.</strong>
            <span>We’re working toward end-to-end validation of the intelligence layer on real learning and business workflows.</span>
          </div>
          <a className="button button--primary" href="#early-access" onClick={(event) => { event.preventDefault(); openEarlyAccess("product_preview", event.currentTarget); }}>
            Join early access <ArrowRight size={14} />
          </a>
        </Reveal>
      </div>
    </section>
  );
}
