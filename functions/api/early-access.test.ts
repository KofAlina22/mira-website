import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import test from "node:test";

import {
  ACTIVE_EARLY_ACCESS_SOURCES,
  DEPRECATED_EARLY_ACCESS_SOURCES,
} from "../../src/shared/earlyAccessSources.ts";
import { onRequest } from "./early-access.ts";

type StoredLead = Record<string, unknown> & {
  id: string; email: string; normalized_email: string; created_at: string;
  updated_at: string; status: string; notes: string;
};

const origin = "https://ai-mira.tech";
const baseEnv = {
  SUPABASE_URL: "https://project.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
  EARLY_ACCESS_ALLOWED_ORIGIN: origin,
};

function collectFrontendSources(directory = join(process.cwd(), "src", "app")): string[] {
  const sources = new Set<string>();
  const patterns = [
    /openEarlyAccess\(\s*["']([a-z0-9_]+)["']/g,
    /<DesignPartnerCTA\s+source=["']([a-z0-9_]+)["']/g,
  ];
  const visit = (current: string) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (extname(entry.name) === ".tsx") {
        const source = readFileSync(path, "utf8");
        for (const pattern of patterns) {
          for (const match of source.matchAll(pattern)) sources.add(match[1]);
        }
      }
    }
  };
  visit(directory);
  return [...sources].sort();
}

function request(body: Record<string, unknown>, requestOrigin = origin): Request {
  return new Request(`${origin}/api/early-access`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json", Origin: requestOrigin,
      "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148",
      "CF-IPCountry": "DE",
    },
    body: JSON.stringify(body),
  });
}

function createBackend(options: { providerFails?: boolean } = {}) {
  const rows = new Map<string, StoredLead>();
  const notifications = { resend: 0, telegram: 0 };
  let clock = 0;
  const fetchMock: typeof fetch = async (input, init = {}) => {
    const url = String(input);
    if (url === "https://api.resend.com/emails") {
      notifications.resend += 1;
      return new Response(options.providerFails ? "provider unavailable" : "{}", { status: options.providerFails ? 503 : 200 });
    }
    if (url.includes("api.telegram.org/")) {
      notifications.telegram += 1;
      return new Response(options.providerFails ? "provider unavailable" : "{}", { status: options.providerFails ? 503 : 200 });
    }
    assert.equal(url, "https://project.supabase.co/rest/v1/rpc/submit_early_access_lead");
    assert.equal(new Headers(init.headers).get("Content-Profile"), "api");
    assert.equal(new Headers(init.headers).get("Accept-Profile"), "api");
    const payload = JSON.parse(String(init.body)) as Record<string, unknown>;
    assert.equal(init.method, "POST");
    const normalized = String(payload.p_email);
    const existing = rows.get(normalized);
    if (!existing) {
      const timestamp = `2026-08-10T12:00:0${clock++}.000Z`;
      const row = {
        id: `lead-${clock}`, email: normalized, normalized_email: normalized,
        early_access_consent: true, source: payload.p_source, locale: payload.p_locale,
        utm_source: payload.p_utm_source, utm_medium: payload.p_utm_medium,
        utm_campaign: payload.p_utm_campaign, referrer: payload.p_referrer,
        country: payload.p_country, device: payload.p_device,
        status: "new", notes: "", created_at: timestamp, updated_at: timestamp,
      } as StoredLead;
      rows.set(normalized, row);
      return Response.json([{ inserted: true, lead_id: row.id, email: row.email, created_at: row.created_at, country: row.country, device: row.device, utm_source: row.utm_source, utm_medium: row.utm_medium, utm_campaign: row.utm_campaign, referrer: row.referrer }]);
    }
    existing.email = normalized;
    existing.early_access_consent = true;
    if (payload.p_source !== "unknown") existing.source = payload.p_source;
    for (const key of ["locale", "utm_source", "utm_medium", "utm_campaign", "referrer", "country"] as const) {
      const value = payload[`p_${key}`]; if (value) existing[key] = value;
    }
    if (payload.p_device !== "Unknown") existing.device = payload.p_device;
    existing.updated_at = `2026-08-10T12:01:0${clock++}.000Z`;
    return Response.json([{ inserted: false, lead_id: existing.id, email: existing.email, created_at: existing.created_at, country: existing.country, device: existing.device, utm_source: existing.utm_source, utm_medium: existing.utm_medium, utm_campaign: existing.utm_campaign, referrer: existing.referrer }]);
  };
  return { rows, notifications, fetchMock };
}

async function submit(body: Record<string, unknown>, env = baseEnv, requestOrigin = origin) {
  const response = await onRequest({ request: request(body, requestOrigin), env });
  return { response, body: await response.json() as Record<string, unknown> };
}

test("early-access backend hardening", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalConsoleError = console.error;
  t.after(() => { globalThis.fetch = originalFetch; console.error = originalConsoleError; });

  await t.test("stores a normalized new lead without raw user-agent", async () => {
    const backend = createBackend(); globalThis.fetch = backend.fetchMock;
    const result = await submit({ email: "  Test@Company.com ", early_access_consent: true, source: "hero" });
    assert.equal(result.response.status, 200); assert.deepEqual(result.body, { ok: true }); assert.equal(backend.rows.size, 1);
    const lead = backend.rows.get("test@company.com")!;
    assert.equal(lead.email, "test@company.com"); assert.equal(lead.device, "Mobile"); assert.equal(lead.user_agent, undefined);
  });

  await t.test("rejects invalid email, consent, and origin", async () => {
    const backend = createBackend(); globalThis.fetch = backend.fetchMock;
    assert.equal((await submit({ email: "bad", early_access_consent: true })).body.code, "INVALID_EMAIL");
    assert.equal((await submit({ email: "a@b.com", early_access_consent: false })).body.code, "CONSENT_REQUIRED");
    assert.equal((await submit({ email: "a@b.com", early_access_consent: true }, baseEnv, "https://evil.example")).body.code, "ORIGIN_NOT_ALLOWED");
    assert.equal(backend.rows.size, 0);
  });

  await t.test("keeps the real frontend vocabulary synchronized with the shared active contract", () => {
    const expected = [
      "header", "mobile_header", "hero", "product_preview", "comparison",
      "organization_cta", "organization_cta_design_partner", "final_cta",
      "final_cta_design_partner", "faq", "mobile_sticky",
    ];
    assert.deepEqual([...ACTIVE_EARLY_ACCESS_SOURCES], expected);
    assert.deepEqual(collectFrontendSources(), [...expected].sort());
  });

  await t.test("accepts every active CTA source", async () => {
    const backend = createBackend(); globalThis.fetch = backend.fetchMock;
    for (const [index, source] of ACTIVE_EARLY_ACCESS_SOURCES.entries()) {
      await submit({ email: `source${index}@company.com`, early_access_consent: true, source });
      assert.equal(backend.rows.get(`source${index}@company.com`)!.source, source);
    }
  });

  await t.test("stores Product Preview as product_preview instead of unknown", async () => {
    const backend = createBackend(); globalThis.fetch = backend.fetchMock;
    await submit({ email: "product-preview@company.com", early_access_consent: true, source: "product_preview" });
    assert.equal(backend.rows.get("product-preview@company.com")!.source, "product_preview");
  });

  await t.test("continues accepting deprecated sources for deployed-client compatibility", async () => {
    const backend = createBackend(); globalThis.fetch = backend.fetchMock;
    for (const [index, source] of DEPRECATED_EARLY_ACCESS_SOURCES.entries()) {
      await submit({ email: `deprecated${index}@company.com`, early_access_consent: true, source });
      assert.equal(backend.rows.get(`deprecated${index}@company.com`)!.source, source);
    }
  });

  await t.test("normalizes an invalid arbitrary source to unknown", async () => {
    const backend = createBackend(); globalThis.fetch = backend.fetchMock;
    await submit({ email: "unknown@company.com", early_access_consent: true, source: "invented_source" });
    assert.equal(backend.rows.get("unknown@company.com")!.source, "unknown");
  });

  await t.test("deduplicates casing and preserves CRM plus non-empty attribution", async () => {
    const backend = createBackend(); globalThis.fetch = backend.fetchMock;
    await submit({ email: "Test@Company.com", early_access_consent: true, source: "hero", utm_source: "linkedin", utm_campaign: "launch" });
    const lead = backend.rows.get("test@company.com")!; lead.status = "contacted"; lead.notes = "Call on Monday";
    const createdAt = lead.created_at;
    await submit({ email: " test@company.com ", early_access_consent: true, source: "faq", utm_source: "", utm_medium: "paid" });
    assert.equal(backend.rows.size, 1); assert.equal(lead.created_at, createdAt); assert.equal(lead.status, "contacted"); assert.equal(lead.notes, "Call on Monday");
    assert.equal(lead.utm_source, "linkedin"); assert.equal(lead.utm_campaign, "launch"); assert.equal(lead.utm_medium, "paid"); assert.equal(lead.source, "faq"); assert.notEqual(lead.updated_at, createdAt);
  });

  await t.test("notifies only for the new row", async () => {
    const backend = createBackend(); globalThis.fetch = backend.fetchMock;
    const env = { ...baseEnv, RESEND_API_KEY: "test", LEAD_NOTIFICATION_EMAIL: "leads@example.com", TELEGRAM_BOT_TOKEN: "test", TELEGRAM_CHAT_ID: "1" };
    await submit({ email: "notify@company.com", early_access_consent: true }, env);
    await submit({ email: "NOTIFY@company.com", early_access_consent: true }, env);
    assert.deepEqual(backend.notifications, { resend: 1, telegram: 1 });
  });

  await t.test("provider failures do not fail a stored lead", async () => {
    const backend = createBackend({ providerFails: true }); globalThis.fetch = backend.fetchMock; console.error = () => {};
    const env = { ...baseEnv, RESEND_API_KEY: "test", LEAD_NOTIFICATION_EMAIL: "leads@example.com", TELEGRAM_BOT_TOKEN: "test", TELEGRAM_CHAT_ID: "1" };
    const result = await submit({ email: "provider-failure@company.com", early_access_consent: true }, env);
    assert.equal(result.response.status, 200); assert.deepEqual(result.body, { ok: true }); assert.equal(backend.rows.size, 1);
  });

  await t.test("aborts stalled notification providers within the configured window", async () => {
    const backend = createBackend();
    globalThis.fetch = async (input, init = {}) => {
      if (String(input) === "https://api.resend.com/emails") {
        return await new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
        });
      }
      return backend.fetchMock(input, init);
    };
    console.error = () => {};
    const startedAt = Date.now();
    const result = await submit(
      { email: "provider-timeout@company.com", early_access_consent: true },
      { ...baseEnv, RESEND_API_KEY: "test", LEAD_NOTIFICATION_EMAIL: "leads@example.com" },
    );
    const elapsed = Date.now() - startedAt;
    assert.equal(result.response.status, 200);
    assert.equal(backend.rows.size, 1);
    assert.ok(elapsed >= 6_000 && elapsed < 8_000, `notification timeout elapsed ${elapsed}ms`);
  });

  await t.test("honeypot returns benign success without storage", async () => {
    const backend = createBackend(); globalThis.fetch = backend.fetchMock;
    const result = await submit({ email: "bot@company.com", early_access_consent: true, company_website: "spam.example" });
    assert.deepEqual(result.body, { ok: true }); assert.equal(backend.rows.size, 0);
  });

  await t.test("production failures expose no sensitive detail", async () => {
    globalThis.fetch = async () => new Response("database says secret details", { status: 500 }); console.error = () => {};
    const result = await submit({ email: "failure@company.com", early_access_consent: true });
    assert.equal(result.response.status, 502);
    assert.deepEqual(result.body, { ok: false, code: "STORAGE_ERROR", message: "We couldn’t save your request. Please try again." });
    assert.equal(JSON.stringify(result.body).includes("secret"), false);
  });
});
