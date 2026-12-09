import { createFunnelTracker } from '../shared/funnelTracker.ts';

export const funnel = createFunnelTracker({
  url: window.location.href, referrer: document.referrer,
  enabled: import.meta.env.VITE_GROWTH_ANALYTICS_ENABLED === 'true',
  id: () => crypto.randomUUID(), now: () => Date.now(),
  send: event => { void fetch('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(event), keepalive: true }).catch(() => {}); },
});
