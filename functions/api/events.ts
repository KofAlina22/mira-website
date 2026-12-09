import { CLIENT_EVENTS, UUID } from '../../src/shared/growth.ts';
import { businessTraffic, geo, growthContext, growthRpc } from './_growth.ts';
import type { GrowthEnv } from './_growth.ts';

export async function onRequest({ request, env }: { request: Request; env: GrowthEnv }) {
  const response = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });
  if (request.method !== 'POST') return response(405);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) return response(415);
  if (Number(request.headers.get('Content-Length')) > 2048) return response(413);
  try {
    const reader = request.body?.getReader(); let size = 0; const chunks: Uint8Array[] = [];
    if (reader) { while (true) { const {done,value} = await reader.read(); if (done) break; size += value.byteLength; if (size > 2048) { await reader.cancel(); return response(413); } chunks.push(value); } }
    const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.length; }
    let body: any; try { body = JSON.parse(new TextDecoder().decode(bytes)); } catch { return response(400); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return response(400);
    if (!businessTraffic(request, env, body)) return response(204);
    const {name: _name,event_id: _eventId,...contextFields} = body;
    const context = growthContext(contextFields);
    if (!context || !UUID.test(String(body.event_id)) || !CLIENT_EVENTS.includes(body.name) || (body.name !== 'page_view' && !context.attempt_id)) return response(400);
    const result = await growthRpc(env, 'record_growth_event_v1', { p_event: { ...context, ...geo(request), name: body.name, event_id: body.event_id } });
    return response(result.ok ? 204 : 503);
  } catch { return response(503); }
}
