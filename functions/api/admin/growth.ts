import { config, reply, requireAdmin, rpcHeaders } from './_shared.ts';
import type { AdminContext } from './_shared.ts';
import { CHANNELS, UUID } from '../../../src/shared/growth.ts';

export async function onRequest({ request, env }: AdminContext) {
  const denied = await requireAdmin(request, env); if (denied) return denied;
  const cfg = config(env)!;
  const url = new URL(request.url);
  if (request.method !== 'GET') return reply({ error: 'Method not allowed.' }, 405);
  const id = url.searchParams.get('lead');
  if (id && !UUID.test(id)) return reply({ error: 'Invalid lead identifier.' }, 400);
  const today = new Date().toISOString().slice(0,10);
  const from = url.searchParams.get('from') || new Date(Date.now()-29*86400000).toISOString().slice(0,10);
  const to = url.searchParams.get('to') || today;
  if (![from,to].every(d => /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0,10) === d) || from > to || to > today || Date.parse(to)-Date.parse(from) > 30*86400000) return reply({ error: 'Choose a valid date range of at most 31 days ending today or earlier.' }, 400);
  const channel = url.searchParams.get('channel') || null;
  if (channel && !(CHANNELS as readonly string[]).includes(channel)) return reply({ error: 'Invalid channel.' }, 400);
  const page = Math.max(1, Math.min(10000, Number(url.searchParams.get('company_page')) || 1));
  try {
    const r = await fetch(`${cfg.url}/rest/v1/rpc/${id ? 'growth_lead_detail_v1' : 'growth_report_v1'}`, {
      method: 'POST', headers: rpcHeaders(cfg.key), body: JSON.stringify(id ? { p_id: id } : { p_from: from, p_to: to, p_channel: channel, p_company_page: Math.floor(page) }),
    });
    if (!r.ok) return reply({ error: 'Growth reporting unavailable. The reviewed migration must be activated first.' }, 503);
    const data = await r.json();
    return id && !data ? reply({ error: 'Lead not found.' }, 404) : reply(data);
  } catch { return reply({ error: 'Growth reporting temporarily unavailable.' }, 503); }
}
