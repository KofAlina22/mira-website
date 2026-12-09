import { isAcceptedEarlyAccessSource } from "../../src/shared/earlyAccessSources.ts";

import { sendNotifications } from "./_notifications.ts";
import { attribution } from "../../src/shared/growth.ts";
import { businessTraffic, productionTraffic, growthContext, geo } from "./_growth.ts";

import { APPLICATION_FIELDS, EMAIL_PATTERN, validateApplication, validateRequestEnvelope } from "../../src/shared/leadApplication.ts";
import type { Application } from "../../src/shared/leadApplication.ts";

interface Env {
  GROWTH_CRM_ENABLED?: string;
  GROWTH_ANALYTICS_ENABLED?: string;
  CF_PAGES_BRANCH?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  EARLY_ACCESS_ALLOWED_ORIGIN?: string;
  RESEND_API_KEY?: string;
  LEAD_NOTIFICATION_EMAIL?: string;
  LEAD_NOTIFICATION_FROM?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
  waitUntil?: (promise: Promise<unknown>) => void;
}

type RequestBody = Record<string, unknown> & {
  email?: unknown;
  early_access_consent?: unknown;
  source?: unknown;
  created_at?: unknown;
  locale?: unknown;
  utm_source?: unknown;
  utm_medium?: unknown;
  utm_campaign?: unknown;
  referrer?: unknown;
  company_website?: unknown;
  analytics?: unknown;
  synthetic?: unknown;
};

type LeadRpcRecord = {
  inserted: boolean; lead_id: string; email: string; created_at: string;
  country: string | null; device: string; utm_source: string | null;
  utm_medium: string | null; utm_campaign: string | null; referrer: string | null;
  company?: string | null; role?: string | null; team_size?: string | null; name?: string | null; crm?: string | null; call_recording?: string | null; goal?: string | null; last_contact_at?: string | null;
};

const MAX_BODY_BYTES = 8192;
const PRODUCTION_ORIGIN = "https://ai-mira.tech";
function json(body: Record<string, unknown>, status = 200, origin?: string): Response {
  const headers = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function clean(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const result = value.trim();
  return result ? result.slice(0, max) : null;
}

function isLocalOrigin(origin?: string): boolean {
  if (!origin) return false;
  try {
    return ["localhost", "127.0.0.1", "::1"].includes(new URL(origin).hostname);
  } catch {
    return false;
  }
}

function getAttribution(body: RequestBody, request: Request) {
  return {
    locale: clean(body.locale, 35) ?? clean(request.headers.get("Accept-Language")?.split(",")[0], 35),
    ...attribution(body as Record<string, unknown>),
  };
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const configuredOrigin = env.EARLY_ACCESS_ALLOWED_ORIGIN?.replace(/\/$/, "");
  const requestOrigin = request.headers.get("Origin")?.replace(/\/$/, "");
  const allowedOrigins = new Set([PRODUCTION_ORIGIN, configuredOrigin].filter((origin): origin is string => Boolean(origin)));
  const allowedOrigin = requestOrigin && allowedOrigins.has(requestOrigin) ? requestOrigin : configuredOrigin ?? PRODUCTION_ORIGIN;
  const development = isLocalOrigin(requestOrigin) && isLocalOrigin(configuredOrigin);

  if (request.method !== "POST") {
    return json({ ok: false, code: "METHOD_NOT_ALLOWED", message: "Method not allowed." }, 405, allowedOrigin);
  }
  if (!requestOrigin || !allowedOrigins.has(requestOrigin)) {
    return json({ ok: false, code: "ORIGIN_NOT_ALLOWED", message: "Request origin is not allowed." }, 403, allowedOrigin);
  }
  if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) {
    return json({ ok: false, code: "INVALID_CONTENT_TYPE", message: "Content-Type must be application/json." }, 415, allowedOrigin);
  }

  const declaredLength = Number(request.headers.get("Content-Length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return json({ ok: false, code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." }, 413, allowedOrigin);
  }

  let raw = "";
  let body: RequestBody;
  try {
    raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
      return json({ ok: false, code: "PAYLOAD_TOO_LARGE", message: "Request body is too large." }, 413, allowedOrigin);
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ ok: false, code: "INVALID_JSON", message: "Request body must be a JSON object." }, 400, allowedOrigin);
    }
    body = parsed as RequestBody;
  } catch {
    return json({ ok: false, code: "INVALID_JSON", message: "Request body must be valid JSON." }, 400, allowedOrigin);
  }

  const envelope = validateRequestEnvelope(body);
  if (Object.keys(envelope.errors).length) return json({ ok:false, code:'VALIDATION_ERROR', message:'Check the highlighted fields.', fields:envelope.errors },400,allowedOrigin);
  body = envelope.values as RequestBody;

  // Reserved honeypot seam for basic automated-abuse filtering and future Turnstile integration.
  if (clean(body.company_website, 200)) {
    return json({ ok: true }, 200, allowedOrigin);
  }

  const submittedEmail = typeof body.email === "string" ? body.email.trim() : "";
  const normalizedEmail = submittedEmail.toLowerCase();
  if (!submittedEmail || submittedEmail.length > 254 || !EMAIL_PATTERN.test(normalizedEmail)) {
    return json({ ok: false, code: "INVALID_EMAIL", message: "Please enter a valid work email." }, 400, allowedOrigin);
  }
  if (body.early_access_consent !== true) {
    return json({ ok: false, code: "CONSENT_REQUIRED", message: "Early-access consent is required." }, 400, allowedOrigin);
  }

  const expanded = env.GROWTH_CRM_ENABLED === 'true' || APPLICATION_FIELDS.some(field => Object.hasOwn(body,field));
  let application: Application | null = null;
  if (expanded) {
    const checked = validateApplication(body);
    if (Object.keys(checked.errors).length) return json({ok:false,code:'VALIDATION_ERROR',message:'Check the highlighted fields.',fields:checked.errors},400,allowedOrigin);
    application = checked.values;
    if (env.GROWTH_CRM_ENABLED !== 'true') return json({ok:false,code:'APPLICATION_STORAGE_UNAVAILABLE',message:'Applications are temporarily unavailable. Please try again later.'},503,allowedOrigin);
  }

  const supabaseUrl = env.SUPABASE_URL?.replace(/\/$/, "");
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    const missing = [!supabaseUrl && "SUPABASE_URL", !serviceRoleKey && "SUPABASE_SERVICE_ROLE_KEY"].filter(Boolean);
    console.error("[MIRA] Early-access storage is not configured.", development ? { missingEnvironmentVariables: missing } : undefined);
    return json({ ok: false, code: "STORAGE_ERROR", message: "We couldn’t save your request. Please try again.", ...(development ? { debug: { reason: "MISSING_ENVIRONMENT_VARIABLES", missing } } : {}) }, 503, allowedOrigin);
  }

  const requestedSource = clean(body.source, 80)?.replace(/-/g, "_") ?? "unknown";
  const source = isAcceptedEarlyAccessSource(requestedSource) ? requestedSource : "unknown";
  const leadAttribution = getAttribution(body, request);
  const {country, device} = geo(request);
  const rpcPayload: Record<string, string | boolean | null> = {
    p_email: normalizedEmail,
    p_early_access_consent: true,
    p_source: source,
    p_locale: leadAttribution.locale,
    p_utm_source: leadAttribution.utm_source,
    p_utm_medium: leadAttribution.utm_medium,
    p_utm_campaign: leadAttribution.utm_campaign,
    p_referrer: leadAttribution.referrer,
    p_country: country,
    p_device: device,
  };

  try {
    const growth = env.GROWTH_CRM_ENABLED === 'true';
    const measured = businessTraffic(request, env, body as Record<string, unknown>);
    const analytics = measured ? growthContext(body.analytics) : null;
    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${growth ? 'submit_early_access_growth_v1' : 'submit_early_access_lead'}`, {
      method: "POST",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
        "Content-Profile": "api",
        "Accept-Profile": "api",
      },
      body: JSON.stringify(growth ? { p_lead: { ...rpcPayload, ...application, channel: leadAttribution.channel }, p_context: analytics, p_excluded: !productionTraffic(request, env, body as Record<string, unknown>) } : rpcPayload),
    });

    if (!response.ok) {
      console.error("[MIRA] Early-access storage request failed.", { status: response.status });
      return json({ ok: false, code: "STORAGE_ERROR", message: "We couldn’t save your request. Please try again.", ...(development ? { debug: { reason: "SUPABASE_ERROR", status: response.status } } : {}) }, 502, allowedOrigin);
    }
    const records = await response.json() as LeadRpcRecord[];
    const result = records[0];
    if (!result) {
      console.error("[MIRA] Early-access RPC returned no result.");
      return json({ ok: false, code: "STORAGE_ERROR", message: "We couldn’t save your request. Please try again." }, 502, allowedOrigin);
    }
    if (result.inserted) {
      const notification = sendNotifications(env, {
        id: result.lead_id,
        source,
        company: result.company, role: result.role, team_size: result.team_size, name: result.name, crm: result.crm, call_recording: result.call_recording, goal: result.goal, last_contact_at: result.last_contact_at,
        email: result.email,
        created_at: result.created_at,
        country: result.country,
        device: result.device,
        utm_source: result.utm_source,
        utm_medium: result.utm_medium,
        utm_campaign: result.utm_campaign,
        referrer: result.referrer,
      });
      if (context.waitUntil) context.waitUntil(notification);
      else await notification;
    }
    return json({ ok: true }, 200, allowedOrigin);
  } catch (error) {
    console.error("[MIRA] Early-access storage request could not be completed.");
    return json({ ok: false, code: "STORAGE_ERROR", message: "We couldn’t save your request. Please try again.", ...(development ? { debug: { reason: "SUPABASE_NETWORK_ERROR" } } : {}) }, 502, allowedOrigin);
  }
}
