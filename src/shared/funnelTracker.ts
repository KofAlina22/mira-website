import { attribution, cta } from './growth.ts';
import type { ClientEvent, GrowthContext } from './growth.ts';

// No storage APIs: a reload creates a new measured visit. Maximum lifetime 30 minutes.
export function createFunnelTracker(options: { url: string; referrer: string; enabled: boolean; id: () => string; now: () => number; send: (event: GrowthContext & { event_id: string; name: ClientEvent }) => void }) {
  const url = new URL(options.url);
  const eligible = options.enabled && url.origin === 'https://ai-mira.tech' && ['/', '/security', '/privacy', '/terms'].includes(url.pathname) && !url.searchParams.has('mira_test') && !url.searchParams.has('synthetic');
  const first = attribution({ utm_source: url.searchParams.get('utm_source'), utm_medium: url.searchParams.get('utm_medium'), utm_campaign: url.searchParams.get('utm_campaign'), referrer: options.referrer });
  let visit = options.id(), page = options.id(); const since = options.now(); let attempt: string | null = null, source = 'unknown';
  const once = new Set<string>();
  function context(): GrowthContext | null {
    if (!eligible) return null;
    if (options.now() - since >= 30 * 60 * 1000) { visit = ''; page = ''; attempt = null; once.clear(); return null; }
    return { visit_id: visit, page_id: page, attempt_id: attempt, source, path: url.pathname, ...first };
  }
  function track(name: ClientEvent, dedupe = false) {
    const value = context(); if (!value) return;
    const key = `${name}:${attempt ?? page}`;
    if (dedupe && once.has(key)) return;
    once.add(key);
    try { options.send({ ...value, event_id: options.id(), name }); } catch { /* Analytics must never block the form. */ }
  }
  return { context, track, open(value: string) { context(); source = cta(value); attempt = options.id(); track('design_partner_click', true); track('form_open', true); }, page() { track('page_view', true); } };
}
