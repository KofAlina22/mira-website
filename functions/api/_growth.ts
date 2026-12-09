import { growthContext } from '../../src/shared/growth.ts';
export interface GrowthEnv { SUPABASE_URL?: string; SUPABASE_SERVICE_ROLE_KEY?: string; GROWTH_ANALYTICS_ENABLED?: string; CF_PAGES_BRANCH?: string; }
export function productionTraffic(request: Request, env: GrowthEnv, body: Record<string, unknown>) {
  const u = new URL(request.url);
  return u.origin === 'https://ai-mira.tech' && request.headers.get('Origin') === u.origin
    && (!env.CF_PAGES_BRANCH || env.CF_PAGES_BRANCH === 'main') && body.synthetic !== true && !u.searchParams.has('mira_test') && !u.searchParams.has('synthetic') && request.headers.get('X-Mira-Synthetic') !== '1';
}
export function businessTraffic(request: Request, env: GrowthEnv, body: Record<string, unknown>) { return env.GROWTH_ANALYTICS_ENABLED === 'true' && productionTraffic(request, env, body); }
export function geo(request: Request) {
  const country = request.headers.get('CF-IPCountry');
  const ua = request.headers.get('User-Agent') ?? '';
  return { country: country && /^[A-Z]{2}$/.test(country) && country !== 'XX' ? country : null, device: /ipad|tablet|playbook|silk/i.test(ua) ? 'Tablet' : /mobile|iphone|ipod|android/i.test(ua) ? 'Mobile' : ua ? 'Desktop' : 'Unknown' };
}
export async function growthRpc(env: GrowthEnv, name: string, body: unknown) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('GROWTH_UNAVAILABLE');
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 2500);
  try {
    return await fetch(`${env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/${name}`, { method: 'POST', signal: controller.signal, headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`, 'Content-Type': 'application/json', 'Content-Profile': 'api', 'Accept-Profile': 'api' }, body: JSON.stringify(body) });
  } finally { clearTimeout(timer); }
}
export { growthContext };
