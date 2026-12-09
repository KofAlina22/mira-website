import { APPLICATION_FIELDS, ROLES, TEAM_SIZES, CRMS, CALL_RECORDINGS, EMAIL_PATTERN, cleanText, validateApplication } from "../../../shared/leadApplication.ts";
import type { Application, FieldErrors } from "../../../shared/leadApplication.ts";
import { funnel } from "../../growth.ts";
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import type { ActiveEarlyAccessSource } from "../../../shared/earlyAccessSources";

type ModalStep = "email" | "consent" | "success" | "declined";
type OpenDetail = { source: ActiveEarlyAccessSource; trigger?: HTMLElement | null; email?: string };
type EarlyAccessLead = Application & { email: string; early_access_consent: true; source: ActiveEarlyAccessSource | "unknown"; created_at: string; company_website: string };

const OPEN_EVENT = "mira:open-early-access";

export function openEarlyAccess(source: ActiveEarlyAccessSource, trigger?: HTMLElement | null, email = "") {
  funnel.open(source);
  window.dispatchEvent(new CustomEvent<OpenDetail>(OPEN_EVENT, { detail: { source, trigger, email } }));
}

async function saveEarlyAccessLead(lead: EarlyAccessLead): Promise<{ ok: boolean; message?: string; fields?: FieldErrors }> {
  const params = new URLSearchParams(window.location.search);
  const isLocalDevelopment = ["localhost", "127.0.0.1", "::1"].includes(window.location.hostname);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch("/api/early-access", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        ...lead,
        analytics: funnel.context(),
        synthetic: params.has("mira_test") || params.has("synthetic"),
        locale: navigator.language,
        utm_source: params.get("utm_source"),
        utm_medium: params.get("utm_medium"),
        utm_campaign: params.get("utm_campaign"),
        referrer: (() => { try { return new URL(document.referrer).origin; } catch { return null; } })(),
      }),
    });
    const responseBody = await response.text();
    let result: { ok?: boolean; message?: string; debug?: unknown; fields?: FieldErrors } | null = null;
    try { result = JSON.parse(responseBody) as { ok?: boolean; message?: string; debug?: unknown; fields?: FieldErrors }; } catch { result = null; }
    if (response.ok && result?.ok === true) return { ok: true };
    if (isLocalDevelopment) {
      console.error("[MIRA] Early-access request failed.", { httpStatus: response.status });
    }
    return { ok: false, message: result?.message || "We couldn’t save your request. Please try again.", fields: result?.fields };
  } catch (error) {
    if (isLocalDevelopment) {
      if (error instanceof DOMException && error.name === "AbortError") {
        console.error("[MIRA] Early-access request timed out after 8000ms.", error);
      } else {
        console.error("[MIRA] Early-access network error.", error);
      }
    }
    return { ok: false, message: "We couldn’t save your request. Please try again." };
  } finally {
    window.clearTimeout(timeout);
  }
}

const emptyApplication = () => Object.fromEntries(APPLICATION_FIELDS.map(field=>[field,""])) as Record<typeof APPLICATION_FIELDS[number],string>;

export function EarlyAccessModal() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<ModalStep>("email");
  const [email, setEmail] = useState("");
  const [application,setApplication] = useState(emptyApplication);
  const [serverFields,setServerFields] = useState<FieldErrors>({});
  const checked = validateApplication(application);
  const [source, setSource] = useState<ActiveEarlyAccessSource | "unknown">("unknown");
  const [touched, setTouched] = useState(false);
  const [emailTouched,setEmailTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [companyWebsite, setCompanyWebsite] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const normalizedEmail = cleanText(email);
  const emailValid = EMAIL_PATTERN.test(normalizedEmail) && normalizedEmail.length <= 254;

  const close = () => {
    funnel.track("form_close", true);
    setOpen(false);
    window.setTimeout(() => restoreFocusRef.current?.focus(), 0);
  };

  useEffect(() => {
    const handleOpen = (event: Event) => {
      const detail = (event as CustomEvent<OpenDetail>).detail;
      restoreFocusRef.current = detail.trigger ?? (document.activeElement as HTMLElement | null);
      setSource(detail.source || "unknown");
      setEmail(detail.email ?? "");
      setTouched(false);
      setEmailTouched(false);
      setApplication(emptyApplication());
      setServerFields({});
      setSaving(false);
      setStorageError("");
      setCompanyWebsite("");
      setStep("email");
      setOpen(true);
    };
    window.addEventListener(OPEN_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_EVENT, handleOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => {
      const target = step === "email" ? inputRef.current : dialogRef.current?.querySelector<HTMLElement>("button:not([disabled])");
      target?.focus();
    }, 0);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, step]);

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, a[href], [tabindex]:not([tabindex='-1'])"));
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const submitEmail = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!emailValid || Object.keys(checked.errors).length) return;
    setEmail(normalizedEmail);
    funnel.track("consent_step_view", true);
    setStep("consent");
  };

  const confirmConsent = async () => {
    if (saving) return;
    funnel.track("form_submit");
    setSaving(true);
    setStorageError("");
    const result = await saveEarlyAccessLead({
      ...checked.values,
      email: normalizedEmail,
      early_access_consent: true,
      source,
      created_at: new Date().toISOString(),
      company_website: companyWebsite,
    });
    setSaving(false);
    if (result.ok) setStep("success");
    else { funnel.track("form_error"); setServerFields(result.fields ?? {}); setStorageError(result.message || "We couldn’t save your request. Please try again."); }
  };

  if (!open) return null;

  const setField = (field: typeof APPLICATION_FIELDS[number],value: string) => {
    funnel.track("form_start",true); setApplication(previous=>({...previous,[field]:value}));
  };
  const fieldError = (field: string) => touched ? checked.errors[field] : undefined;
  const selectField = (field: "role"|"team_size"|"crm"|"call_recording",label: string,options: Record<string,string>,required=false) => <div className="application-field"><label htmlFor={`application-${field}`}>{label}{required ? " *" : " (optional)"}</label><select id={`application-${field}`} value={application[field]} required={required} aria-invalid={Boolean(fieldError(field))} aria-describedby={fieldError(field)?`application-${field}-error`:undefined} onChange={e=>setField(field,e.target.value)}><option value="">Choose…</option>{Object.entries(options).map(([value,title])=><option key={value} value={value}>{title}</option>)}</select>{fieldError(field)&&<span id={`application-${field}-error`} className="early-access-error" role="alert">{fieldError(field)}</span>}</div>;

  const content = step === "email" ? (
    <>
      <p className="early-access-eyebrow">Design partners</p>
      <h2 id="early-access-title">Request a design-partner conversation.</h2>
      <p id="early-access-description">MIRA is in private MVP. We are looking for 3–5 design partners. Tell us about your team and we will reply to arrange a conversation.</p>
      <form onSubmit={submitEmail} noValidate>
        <p className="application-required-note">* Required fields</p>
        <input className="early-access-honeypot" type="text" name="company_website" value={companyWebsite} onChange={(event)=>setCompanyWebsite(event.target.value)} tabIndex={-1} aria-hidden="true" autoComplete="off"/>
        <label htmlFor="early-access-email">Work email</label>
        <input ref={inputRef} id="early-access-email" type="email" inputMode="email" autoComplete="email" placeholder="name@company.com" value={email} aria-invalid={(touched||emailTouched) && !emailValid} aria-describedby={(touched||emailTouched) && !emailValid ? "early-access-error" : undefined} onBlur={event => { if (!(event.relatedTarget instanceof HTMLButtonElement)) setEmailTouched(true); }} onChange={(event) => { funnel.track("form_start", true); setEmail(event.target.value); }} required/>
        {(touched||emailTouched) && !emailValid && <span className="early-access-error" id="early-access-error" role="alert">Enter a valid work email.</span>}
        <div className="application-field"><label htmlFor="application-company">Company *</label><input id="application-company" value={application.company} maxLength={120} required autoComplete="organization" aria-invalid={Boolean(fieldError("company"))} aria-describedby={fieldError("company")?"application-company-error":undefined} onChange={e=>setField("company",e.target.value)}/>{fieldError("company")&&<span id="application-company-error" className="early-access-error" role="alert">{fieldError("company")}</span>}</div>
        <div className="application-grid">{selectField("role","Role",ROLES,true)}{selectField("team_size","Team size",TEAM_SIZES,true)}</div>
        <details className="application-optional" open={Boolean(fieldError("name")||fieldError("goal"))||undefined}><summary>Optional details</summary>
          <div className="application-field"><label htmlFor="application-name">Name (optional)</label><input id="application-name" autoComplete="name" value={application.name} maxLength={100} onChange={e=>setField("name",e.target.value)}/>{fieldError("name")&&<span className="early-access-error" role="alert">{fieldError("name")}</span>}</div>
          <div className="application-grid">{selectField("crm","CRM",CRMS)}{selectField("call_recording","Call recording",CALL_RECORDINGS)}</div>
          <div className="application-field"><label htmlFor="application-goal">Goal (optional)</label><textarea id="application-goal" maxLength={500} value={application.goal} onChange={e=>setField("goal",e.target.value)} placeholder="What would you like to explore?"/>{fieldError("goal")&&<span className="early-access-error" role="alert">{fieldError("goal")}</span>}</div>
        </details>
        <div className="early-access-actions"><button className="button button--primary" type="submit" disabled={!emailValid}>Continue</button><button className="button button--secondary" type="button" onClick={close}>Cancel</button></div>
      </form>
    </>
  ) : step === "consent" ? (
    <>
      <p className="early-access-eyebrow">Design-partner conversation</p>
      <h2 id="early-access-title">May we contact you by email?</h2>
      <p id="early-access-description">We will use your application details and work email to arrange this conversation, as described in our <a href="/privacy">Privacy notice</a>.</p>
      {storageError && <div className="early-access-error" role="alert">{storageError}{Object.entries(serverFields).map(([field,message])=><p key={field}>{field}: {message}</p>)}<button className="button button--secondary" type="button" onClick={()=>{setStep("email");setStorageError("");setTouched(true);}}>Edit application</button></div>}
      <div className="early-access-actions"><button className="button button--primary" type="button" disabled={saving} onClick={confirmConsent}>{saving ? "Connecting…" : "Yes, contact me"}</button><button className="button button--secondary" type="button" disabled={saving} onClick={() => { funnel.track("consent_declined", true); setStep("declined"); }}>Not now</button></div>
    </>
  ) : step === "success" ? (
    <><span className="early-access-state-icon"><Check size={20}/></span><h2 id="early-access-title">We received your request.</h2><p id="early-access-description">We will reply by email to arrange a time.</p><div className="early-access-actions"><button className="button button--primary" type="button" onClick={close}>Done</button></div></>
  ) : (
    <><h2 id="early-access-title">No problem.</h2><p id="early-access-description">You can request a conversation at any time.</p><div className="early-access-actions"><button className="button button--primary" type="button" onClick={close}>Close</button></div></>
  );

  return <div className="early-access-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}><div ref={dialogRef} className="early-access-dialog" role="dialog" aria-modal="true" aria-labelledby="early-access-title" aria-describedby="early-access-description" onKeyDown={handleDialogKeyDown}><button className="early-access-close" type="button" aria-label="Close dialog" onClick={close}><X size={18}/></button>{content}</div></div>;
}
