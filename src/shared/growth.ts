import { isAcceptedEarlyAccessSource } from './earlyAccessSources.ts';

export const CLIENT_EVENTS = ['page_view', 'design_partner_click', 'form_open', 'form_start', 'consent_step_view', 'form_submit', 'consent_declined', 'form_close', 'form_error'] as const;
export type ClientEvent = typeof CLIENT_EVENTS[number];
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const CHANNELS = ['Direct', 'LinkedIn', 'Google', 'Referral', 'Campaign', 'Other'] as const;
export function tag(value: unknown, max = 120): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  return v && v.length <= max && /^[a-z0-9 _.-]+$/i.test(v) ? v : null;
}
export function referrerOrigin(value: unknown): string | null {
  try { const u = new URL(String(value)); return /^https?:$/.test(u.protocol) && !u.username && !u.password ? u.origin : null; } catch { return null; }
}
export function attribution(input: Record<string, unknown>, siteOrigin = 'https://ai-mira.tech') {
  const utm_source = tag(input.utm_source), utm_medium = tag(input.utm_medium), utm_campaign = tag(input.utm_campaign, 160);
  const referrer = referrerOrigin(input.referrer);
  const host = referrer && referrer !== siteOrigin ? new URL(referrer).hostname : '';
  const source = utm_source?.toLowerCase();
  const channel = source ? (/^(linkedin|lnkd.in)$/.test(source) ? 'LinkedIn' : /^(google|googleads|adwords)$/.test(source) ? 'Google' : 'Campaign')
    : utm_medium || utm_campaign ? 'Campaign' : /(^|\.)(linkedin.com|lnkd.in)$/.test(host) ? 'LinkedIn'
    : /(^|\.)google\.[a-z.]+$/.test(host) ? 'Google' : host ? 'Referral' : 'Direct';
  return { channel, utm_source, utm_medium, utm_campaign, referrer: referrer === siteOrigin ? null : referrer };
}
export function cta(value: unknown) { return typeof value === 'string' && isAcceptedEarlyAccessSource(value) ? value : 'unknown'; }
export const PUBLIC_EMAIL_DOMAINS = ['gmail.com','googlemail.com','outlook.com','hotmail.com','live.com','msn.com','yahoo.com','yahoo.co.uk','ymail.com','icloud.com','me.com','mac.com','aol.com','proton.me','protonmail.com','pm.me','mail.com','gmx.com','gmx.de','web.de','yandex.ru','yandex.com','ya.ru','mail.ru','bk.ru','inbox.ru','list.ru','qq.com','163.com','126.com','fastmail.com','tuta.com','tutanota.com','hey.com'];
export function companyDomain(email: unknown): string | null {
  if (typeof email !== 'string') return null;
  const domain = email.trim().toLowerCase().split('@');
  if (domain.length !== 2 || !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain[1]) || PUBLIC_EMAIL_DOMAINS.includes(domain[1])) return null;
  return domain[1];
}
export function ratio(numerator: number, denominator: number | null | undefined) { return denominator && denominator > 0 ? numerator / denominator : null; }
export type GrowthContext = { visit_id: string; page_id: string; attempt_id: string | null; channel: string; source: string; path: string; utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; referrer: string | null };
export function growthContext(value: unknown): GrowthContext | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(key=>!['visit_id','page_id','attempt_id','source','channel','path','utm_source','utm_medium','utm_campaign','referrer'].includes(key))) return null;
  if (!UUID.test(String(v.visit_id)) || !UUID.test(String(v.page_id)) || (v.attempt_id !== null && !UUID.test(String(v.attempt_id)))) return null;
  if (!['/', '/security', '/privacy', '/terms'].includes(String(v.path))) return null;
  return { visit_id: String(v.visit_id), page_id: String(v.page_id), attempt_id: v.attempt_id as string | null, source: cta(v.source), path: String(v.path), ...attribution(v) };
}
