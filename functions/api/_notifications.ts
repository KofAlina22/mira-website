import { companyDomain, tag } from '../../src/shared/growth.ts';
import { growthRpc } from './_growth.ts';
import type { GrowthEnv } from './_growth.ts';

export interface NotificationEnv extends GrowthEnv { GROWTH_CRM_ENABLED?: string; RESEND_API_KEY?: string; LEAD_NOTIFICATION_EMAIL?: string; LEAD_NOTIFICATION_FROM?: string; TELEGRAM_BOT_TOKEN?: string; TELEGRAM_CHAT_ID?: string; }
export type ApprovedLead = { id: string; email: string; created_at: string; country: string | null; device: string; source?: string; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; referrer: string | null; company_name?: string; role?: string; team_size?: string };
export function recipients(value?: string): string[] {
  if (!value) return [];
  const entries = value.split(',').map(v => v.trim().toLowerCase());
  // Fail closed on any invalid address; never silently notify only one founder.
  if (entries.length > 10 || entries.some(v => {
    const [local, domain, extra] = v.split('@');
    return extra !== undefined || !local || local.length > 64 || v.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(local) || local.startsWith('.') || local.endsWith('.') || local.includes('..')
      || !domain || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain);
  })) return [];
  return [...new Set(entries)];
}
const escape = (value: string) => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
type Outcome = 'not_configured' | 'invalid_configuration' | 'attempted' | 'provider_accepted' | 'provider_failed';

export async function sendNotifications(env: NotificationEnv, lead: ApprovedLead) {
  async function record(provider: string, outcome: Outcome, status: number | null = null) {
    // No recipient, provider body, URL/token, or raw error object is ever logged.
    console.info('[MIRA] Notification outcome', { provider, outcome, status });
    if (env.GROWTH_CRM_ENABLED === 'true') {
      try { const result = await growthRpc(env, 'record_lead_notification_v1', { p_lead_id: lead.id, p_provider: provider, p_outcome: outcome, p_http_status: status }); if (!result.ok) console.warn('[MIRA] Notification status persistence unavailable'); } catch { console.warn('[MIRA] Notification status persistence unavailable'); }
    }
  }
  async function deliver(provider: string, url: string, init: RequestInit) {
    await record(provider, 'attempted');
    const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      let accepted = response.ok;
      if (provider === 'telegram' && accepted) { const result = await response.json().catch(() => null); accepted = result?.ok === true; }
      await record(provider, accepted ? 'provider_accepted' : 'provider_failed', response.status);
    } catch { await record(provider, 'provider_failed'); }
    finally { clearTimeout(timer); }
  }
  const to = recipients(env.LEAD_NOTIFICATION_EMAIL);
  const crm = `https://ai-mira.tech/admin/leads?lead=${encodeURIComponent(lead.id)}`;
  const company = tag(lead.company_name) ?? companyDomain(lead.email) ?? 'Unknown';
  const source = tag(lead.utm_source) ?? tag(lead.source) ?? 'Unknown';
  const business = [['Company', company], ['Role', tag(lead.role) ?? 'Unknown'], ['Team size', tag(lead.team_size) ?? 'Unknown'], ['Source', source]];
  const emailFields = [...business, ['Email', lead.email], ['Time', lead.created_at], ['Country', lead.country ?? 'Unknown'], ['Device', lead.device], ['CTA', lead.source ?? 'Unknown'], ['Medium', lead.utm_medium ?? 'Unknown'], ['Campaign', lead.utm_campaign ?? 'Unknown'], ['Referrer origin', lead.referrer ?? 'Direct']];
  const emailJob = env.RESEND_API_KEY && to.length
    ? deliver('email', 'https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `mira-lead-${lead.id}` }, body: JSON.stringify({ from: env.LEAD_NOTIFICATION_FROM ?? 'MIRA Leads <leads@ai-mira.tech>', to, subject: 'New Design Partner Lead — MIRA', html: `<h1>New Design Partner Lead</h1><table>${emailFields.map(([k,v]) => `<tr><th>${escape(k)}</th><td>${escape(v)}</td></tr>`).join('')}</table><a href="${crm}">Open lead in CRM</a>` }) })
    : record('email', env.LEAD_NOTIFICATION_EMAIL && !to.length ? 'invalid_configuration' : 'not_configured');
  const telegramJob = env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID
    ? deliver('telegram', `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: business.map(([k,v]) => `<b>${k}:</b> ${escape(v)}`).join('\n'), parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: { inline_keyboard: [[{ text: 'Open lead in CRM', url: crm }]] } }) })
    : record('telegram', 'not_configured');
  await Promise.allSettled([emailJob, telegramJob]);
}
