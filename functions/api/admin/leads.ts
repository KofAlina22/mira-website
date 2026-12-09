import { config, reply, requireAdmin, rpcHeaders } from "./_shared.ts";
import { UUID } from "../../../src/shared/growth.ts";
import type { AdminContext } from "./_shared.ts";

const STATUSES = new Set(["new", "contacted", "interview_scheduled", "design_partner", "pilot", "rejected"]);
type LeadRow = Record<string, unknown> & { total_count?: number };
const EXPORT_PAGE_SIZE = 1000;
const MAX_EXPORT_ROWS = 25000;

function safe(value: string | null, max = 200) { return value?.trim().slice(0, max) ?? ""; }
function csvCell(value: unknown) { const text=String(value ?? ''); const safe=/^[=+\-@\t\r]/.test(text) ? "'"+text : text; return `"${safe.replace(/"/g,'""')}"`; }
async function rpc(cfg: { url: string; key: string }, name: string, body: Record<string, unknown>) {
  return fetch(`${cfg.url}/rest/v1/rpc/${name}`, { method: "POST", headers: rpcHeaders(cfg.key), body: JSON.stringify(body) });
}

export async function onRequest({ request, env }: AdminContext): Promise<Response> {
  const denied = await requireAdmin(request, env); if (denied) return denied;
  const growth = env.GROWTH_CRM_ENABLED === "true";
  const cfg = config(env)!; const url = new URL(request.url);
  if (request.method === 'POST') {
    if (!growth) return reply({error:'Application storage is not activated.'},503);
    const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
    if (!body || Object.keys(body).some(k=>!['id','action'].includes(k)) || body.action!=='record_contact' || typeof body.id!=='string' || !UUID.test(body.id)) return reply({error:'Invalid contact action.'},400);
    const result=await rpc(cfg,'record_lead_contact_v1',{p_id:body.id});
    if (!result.ok) return reply({error:'Could not record contact.'},502);
    const lead=await result.json(); return lead ? reply({lead}) : reply({error:'Lead not found.'},404);
  }
  if (request.method === "PATCH") {
    const body = await request.json().catch(() => null) as { id?: string; status?: string; notes?: string } | null;
    if (!body?.id || (body.status && !STATUSES.has(body.status)) || (!body.status && typeof body.notes !== "string")) return reply({ error: "Invalid update." }, 400);
    const response = await rpc(cfg, growth ? "update_growth_lead_v1" : "update_early_access_lead", { p_id: body.id, p_status: body.status ?? null, p_notes: typeof body.notes === "string" ? body.notes.slice(0, 5000) : null });
    if (!response.ok) return reply({ error: "Could not update lead." }, 502);
    const lead = (await response.json() as LeadRow[])[0];
    return lead ? reply({ lead }) : reply({ error: "Lead not found." }, 404);
  }
  if (request.method !== "GET") return reply({ error: "Method not allowed." }, 405);
  const page = Math.max(1, Number(url.searchParams.get("page")) || 1); const pageSize = 20;
  const email = safe(url.searchParams.get("email"), 254).replace(/[%_,()]/g, "").toLowerCase() || null;
  const requestedStatus = safe(url.searchParams.get("status")); const status = STATUSES.has(requestedStatus) ? requestedStatus : null;
  const rawFrom = safe(url.searchParams.get("from"), 10); const rawTo = safe(url.searchParams.get("to"), 10);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(rawFrom) ? rawFrom : null; const to = /^\d{4}-\d{2}-\d{2}$/.test(rawTo) ? rawTo : null;
  const isExport = url.searchParams.get("export") === "csv";
  const parameters = { p_email: email, p_status: status, p_from: from, p_to: to };
  if (isExport) {
    const leads: Record<string, unknown>[] = [];
    const seenIds = new Set<string>();
    let expectedTotal: number | null = null;
    let exportPage = 1;
    while (true) {
      const response = await rpc(cfg, growth ? "list_growth_leads_v1" : "list_early_access_leads", { p_page: exportPage, p_page_size: EXPORT_PAGE_SIZE, ...parameters });
      if (!response.ok) return reply({ error: "Could not complete lead export." }, 502);
      const rows = await response.json() as LeadRow[];
      const pageTotal = rows.length ? Number(rows[0].total_count) : 0;
      if (!Number.isSafeInteger(pageTotal) || pageTotal < 0 || rows.some(row => Number(row.total_count) !== pageTotal)) {
        return reply({ error: "Lead export returned an inconsistent count. Please retry." }, 409);
      }
      if (expectedTotal === null) {
        expectedTotal = pageTotal;
        if (expectedTotal > MAX_EXPORT_ROWS) return reply({ error: `Lead export exceeds the ${MAX_EXPORT_ROWS}-row safety limit.` }, 413);
      } else if (pageTotal !== expectedTotal) {
        return reply({ error: "Lead data changed during export. Please retry." }, 409);
      }
      for (const { total_count: _totalCount, ...lead } of rows) {
        const id = typeof lead.id === "string" ? lead.id : "";
        if (!id || seenIds.has(id)) return reply({ error: "Lead export pagination was inconsistent. Please retry." }, 409);
        seenIds.add(id); leads.push(lead);
      }
      if (leads.length === expectedTotal) break;
      if (rows.length === 0 || rows.length < EXPORT_PAGE_SIZE || leads.length > expectedTotal) {
        return reply({ error: "Lead export was incomplete. Please retry." }, 409);
      }
      exportPage += 1;
      if (exportPage > Math.ceil(expectedTotal / EXPORT_PAGE_SIZE)) {
        return reply({ error: "Lead export pagination exceeded its expected bounds." }, 409);
      }
    }
    const columns = ["email","created_at","country","device","source","status","utm_source","utm_medium","utm_campaign","referrer","notes", ...(growth ? ["company","role","team_size","name","crm","call_recording","goal","last_contact_at"] : [])];
    const csv = [columns.join(","), ...leads.map(row => columns.map(c => csvCell(row[c])).join(","))].join("\r\n");
    return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="mira-leads-${new Date().toISOString().slice(0,10)}.csv"`, "Cache-Control": "no-store" } });
  }
  const response = await rpc(cfg, growth ? "list_growth_leads_v1" : "list_early_access_leads", { p_page: page, p_page_size: pageSize, ...parameters });
  if (!response.ok) return reply({ error: "Could not load leads." }, 502);
  const rpcRows = await response.json() as LeadRow[]; const total = Number(rpcRows[0]?.total_count) || 0;
  const leads = rpcRows.map(({ total_count: _totalCount, ...lead }) => lead);
  return reply({ leads, total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)), ...(growth ? { growthEnabled: true } : {}) });
}
