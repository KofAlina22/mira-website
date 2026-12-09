import { ROLES, TEAM_SIZES, CRMS, CALL_RECORDINGS } from "../../shared/leadApplication.ts";
import { useEffect, useState } from 'react';
import { CHANNELS, UUID, companyDomain } from '../../shared/growth.ts';

type Api = (path: string, init?: RequestInit) => Promise<Response>;
type Report = {
  quality?: {visits_missing_page_view:number;attempts_missing_form_open:number;visit_rate_available:boolean;attempt_rate_available:boolean};
  coverage_from:string; funnel: Record<string, number | null>;
  segments: {dimension:string;label:string;visits:number;converted_visits:number;conversion:number|null}[];
  ctas: {cta:string;opens:number;converted:number;conversion:number|null}[];
  trends: {day:string;visits:number;converted_visits:number;conversion:number|null}[];
  companies: {company:string|null;roles:string[];team_sizes:string[];domain:string;contacts:number;country:string|null;channel:string;campaign:string|null;meeting:boolean;design_partner:boolean;pilot:boolean}[];
  company_summary: Record<string, number | null>; company_page:number;company_pages:number;
};
const percent = (n: number | null | undefined) => n == null ? 'N/A' : `${(n*100).toFixed(1)}%`;
const metrics = {visits:'Measured visits',page_views:'Page views',cta_clicks:'CTA clicks',form_opens:'Form opens',form_starts:'Form starts',consent_steps:'Consent step views',submissions:'Submission attempts',new_leads:'New leads (server)',repeat_submissions:'Repeat submissions (server)',form_errors:'Form errors',form_closes:'Form closes',consent_declined:'Consent declined',abandoned_attempts:'Abandoned attempts (30m)'};

export function GrowthPanels({tab,api}:{tab:'funnel'|'companies';api:Api}) {
  const [from,setFrom]=useState(()=>new Date(Date.now()-29*86400000).toISOString().slice(0,10));
  const [to,setTo]=useState(()=>new Date().toISOString().slice(0,10));
  const [channel,setChannel]=useState(''); const [report,setReport]=useState<Report|null>(null);
  const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  async function load(page=1) {
    setBusy(true); setError('');
    try { const r=await api(`/api/admin/growth?${new URLSearchParams({from,to,channel,company_page:String(page)})}`);setReport(await r.json()); }
    catch(e) {setReport(null);setError(e instanceof Error?e.message:'Reporting unavailable.');} finally {setBusy(false);}
  }
  useEffect(()=>{void load();},[]);
  const f=report?.funnel, s=report?.company_summary;
  return <section className="admin-growth" aria-label={tab==='funnel'?'Conversion funnel':'Identified companies'}>
    <form className="admin-growth-filters" onSubmit={e=>{e.preventDefault();void load();}}>
      <label>From (UTC)<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
      <label>To (UTC)<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
      <label>Acquisition channel<select value={channel} onChange={e=>setChannel(e.target.value)}><option value="">All channels</option>{CHANNELS.map(c=><option key={c}>{c}</option>)}</select></label>
      <button disabled={busy}>Apply dates / channel</button>
    </form>
    {error&&<p className="admin-error" role="alert">{error} Metrics are N/A, not zero.</p>}
    {busy&&<p role="status">Loading report…</p>}
    {report&&<p className="admin-explainer">Anonymous measurement coverage starts {new Date(report.coverage_from).toLocaleString()}. Counts before coverage are unavailable; selected cohorts overlapping coverage are partial.</p>}
    {tab==='funnel'&&report?.quality&&(!report.quality.visit_rate_available||!report.quality.attempt_rate_available)&&<p className="admin-error" role="status">Incomplete event delivery: {report.quality.visits_missing_page_view} visits missing page views; {report.quality.attempts_missing_form_open} attempts missing form opens. Affected conversion rates are N/A until the missing events arrive. Counts show only received, measured events.</p>}
    {tab==='funnel'?<>
      <p className="admin-explainer">First-party measured visits, separate from Cloudflare Web Analytics. A visit is one in-memory page load, observed for at most 30 minutes; reloading starts another visit. Actions after the window expires are not correlated. No historical funnel is inferred. All outcomes use the selected first-server-receipt visit cohort and its first-touch channel/campaign.</p>
      <div className="admin-cards">{Object.entries(metrics).map(([key,label])=><article key={key}><span>{label}</span><strong>{f?.[key]??'N/A'}</strong></article>)}</div>
      <div className="admin-cards admin-ratios"><article><span>Visit → new lead</span><strong>{percent(f?.visit_to_lead)}</strong><small>Distinct converted visits / measured visits</small></article><article><span>Form open → new lead</span><strong>{percent(f?.form_open_to_lead)}</strong><small>Opened attempts with a new lead / opened attempts</small></article></div>
      <p className="admin-explainer">Abandonment: opened attempts without a successful new or repeat submission after 30 minutes. Errors and retries remain separate actions. Cohorts younger than 30 minutes are still incomplete. Zero or unavailable denominators produce N/A.</p>
      <section className="admin-list"><h2>Conversion by acquisition channel and campaign</h2><div className="admin-table-wrap"><table><thead><tr><th>Dimension</th><th>Channel / campaign</th><th>Visits</th><th>Converted visits</th><th>Conversion</th></tr></thead><tbody>{report?.segments.map(row=><tr key={row.dimension+row.label}><td data-label="Dimension">{row.dimension}</td><td data-label="Segment">{row.label}</td><td data-label="Visits">{row.visits}</td><td data-label="Converted">{row.converted_visits}</td><td data-label="Conversion">{percent(row.conversion)}</td></tr>)}</tbody></table></div></section>
      <section className="admin-list"><h2>Conversion by CTA placement</h2><div className="admin-table-wrap"><table><thead><tr><th>CTA</th><th>Opened attempts</th><th>Converted attempts</th><th>Open → lead</th></tr></thead><tbody>{report?.ctas.map(row=><tr key={row.cta}><td data-label="CTA">{row.cta??'Unknown'}</td><td data-label="Opens">{row.opens}</td><td data-label="Converted">{row.converted}</td><td data-label="Conversion">{percent(row.conversion)}</td></tr>)}</tbody></table></div></section>
      <section className="admin-list"><h2>Conversion trend · UTC visit-start date</h2><div className="admin-table-wrap"><table><thead><tr><th>Date</th><th>Visits</th><th>Converted visits</th><th>Conversion</th></tr></thead><tbody>{report?.trends.map(row=><tr key={row.day}><td data-label="Date">{row.day}</td><td data-label="Visits">{row.visits}</td><td data-label="Converted">{row.converted_visits}</td><td data-label="Conversion">{percent(row.conversion)}</td></tr>)}</tbody></table></div></section>
    </>:<>
      <p className="admin-explainer">Identified companies are corporate domains voluntarily submitted in work emails. Company names, roles and team sizes below are submitted application fields; missing historical values remain Unknown. Public-provider and unknown emails are separate. This is a contact cohort, not anonymous company identification or company-level website conversion.</p>
      <div className="admin-cards">{[['identified_companies','Identified companies'],['meetings','Companies with scheduled meetings'],['design_partners','Design partners'],['pilots','Pilots'],['public_or_unknown_contacts','Public-provider / unknown contacts']].map(([k,l])=><article key={k}><span>{l}</span><strong>{s?.[k]??'N/A'}</strong></article>)}</div>
      <div className="admin-cards admin-ratios">{[['company_to_meeting','Company → scheduled meeting'],['company_to_design_partner','Company → design partner'],['company_to_pilot','Company → pilot']].map(([k,l])=><article key={k}><span>{l}</span><strong>{percent(s?.[k])}</strong></article>)}</div>
      <p className="admin-explainer">Denominator: identified domains whose first business contact was created in the selected date range and channel. Numerators: companies in that same cohort that have reached each stage, as of now. Historical stage progression is not inferred. The same company may have reached several stages.</p>
      <section className="admin-list"><div className="admin-table-wrap"><table><thead><tr><th>Company domain</th><th>Contacts</th><th>Country</th><th>Acquisition / campaign</th><th>Reached stages</th></tr></thead><tbody>{report?.companies.map(c=><tr key={c.domain}><td data-label="Domain"><strong>{c.company??"Unknown company name"}</strong><span>{c.domain}</span><span>Roles: {c.roles?.map(r=>ROLES[r as keyof typeof ROLES]??r).join(", ")||"Unknown"}</span><span>Team sizes: {c.team_sizes?.map(t=>TEAM_SIZES[t as keyof typeof TEAM_SIZES]??t).join(", ")||"Unknown"}</span></td><td data-label="Contacts">{c.contacts}</td><td data-label="Country">{c.country??'Unknown'}</td><td data-label="Source">{c.channel}<span>{c.campaign??'Untagged'}</span></td><td data-label="Stages">{[c.meeting&&'Meeting scheduled',c.design_partner&&'Design partner',c.pilot&&'Pilot'].filter(Boolean).join(' · ')||'Lead'}</td></tr>)}</tbody></table></div><footer className="admin-pagination"><span>Page {report?.company_page??1} of {report?.company_pages??1}</span><div><button disabled={busy||!report||report.company_page<=1} onClick={()=>void load((report?.company_page??1)-1)}>Previous</button><button disabled={busy||!report||report.company_page>=report.company_pages} onClick={()=>void load((report?.company_page??1)+1)}>Next</button></div></footer></section>
    </>}
    {report&&!(tab==='funnel'?report.trends.length:report.companies.length)&&<p>No measured records in this cohort.</p>}
  </section>;
}

export function LeadSelection({id,api}:{id:string;api:Api}) {
  const [lead,setLead]=useState<Record<string,any>|null>(null),[error,setError]=useState('');
  useEffect(()=>{let active=true;setLead(null);setError('');if(!UUID.test(id)){setError('Invalid lead identifier.');return;}
    void api(`/api/admin/growth?lead=${encodeURIComponent(id)}`).then(r=>r.json()).then(d=>{if(active)setLead(d);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[id,api]);
  const [recording,setRecording]=useState(false);
  async function recordContact() { setRecording(true); setError(''); try { const r=await api('/api/admin/leads',{method:'POST',body:JSON.stringify({id,action:'record_contact'})}); const d=await r.json();setLead(previous=>({...previous,...d.lead})); } catch(e){setError(e instanceof Error?e.message:'Could not record contact.');}finally{setRecording(false);} }
  return <section className="admin-list admin-selected" aria-label="Selected lead"><h2>Selected lead</h2>{error&&<p className="admin-error" role="alert">{error}</p>}{lead?<><strong>{lead.email}</strong><p>{lead.company_domain??companyDomain(lead.email)??'Public-provider / unknown company'} · {lead.status}</p><dl className="admin-application">{[['Company',lead.company],['Role',ROLES[lead.role as keyof typeof ROLES]],['Team size',TEAM_SIZES[lead.team_size as keyof typeof TEAM_SIZES]],['Name',lead.name],['CRM',CRMS[lead.crm as keyof typeof CRMS]],['Call recording',CALL_RECORDINGS[lead.call_recording as keyof typeof CALL_RECORDINGS]],['Goal',lead.goal],['Last contact',lead.last_contact_at?new Date(lead.last_contact_at).toLocaleString():'Unknown — no verified contact timestamp']].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value??'Unknown'}</dd></div>)}</dl><p>Record contact only after a real conversation or correspondence. Notes and status edits do not change this date.</p><button disabled={recording} onClick={()=>void recordContact()}>{recording?'Recording…':'Record contact now'}</button><p>Current attribution: {lead.utm_source??lead.source??'Unknown'} · {lead.utm_campaign??'Untagged'}</p><p>First recorded attribution: {lead.first_touch?JSON.stringify(lead.first_touch):'Unavailable for historical record'}</p>{['email','telegram'].map(p=><p key={p}>{p}: {lead.notifications?.[p]?.outcome??'Unknown / not recorded'}{lead.notifications?.[p]?.attempted_at?' · attempted':''} · recipient delivery unconfirmed</p>)}<p>{lead.notes}</p></>:!error&&<p>Loading selected lead…</p>}</section>;
}
