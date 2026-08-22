import assert from "node:assert/strict";
import test from "node:test";

import { onRequest as leadsRequest } from "./leads.ts";
import { onRequest as statsRequest } from "./stats.ts";

const env = {
  SUPABASE_URL: "https://project.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
  ADMIN_EMAILS: "admin@example.com",
};

function adminRequest(path: string, init: RequestInit = {}) {
  return new Request(`https://ai-mira.tech${path}`, {
    ...init,
    headers: { Authorization: "Bearer user-session", "Content-Type": "application/json", ...init.headers },
  });
}

function assertRpc(init: RequestInit | undefined) {
  assert.equal(init?.method, "POST");
  const headers = new Headers(init?.headers);
  assert.equal(headers.get("Content-Profile"), "api");
  assert.equal(headers.get("Accept-Profile"), "api");
  assert.equal(headers.get("Authorization"), "Bearer test-service-role");
}

test("admin lead data uses only allowlisted api RPCs while auth remains server-side", async (t) => {
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });

  await t.test("lists filtered leads and derives pagination from the bounded RPC contract", async () => {
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user")) return Response.json({ email: "admin@example.com" });
      assert.equal(url, "https://project.supabase.co/rest/v1/rpc/list_early_access_leads");
      assertRpc(init);
      assert.deepEqual(JSON.parse(String(init?.body)), { p_page: 2, p_page_size: 20, p_email: "test@company.com", p_status: "contacted", p_from: "2026-08-01", p_to: "2026-08-21" });
      return Response.json([{ id: "lead-1", email: "test@company.com", status: "contacted", total_count: 21 }]);
    };
    const response = await leadsRequest({ request: adminRequest("/api/admin/leads?page=2&email=Test%40Company.com&status=contacted&from=2026-08-01&to=2026-08-21"), env });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { leads: [{ id: "lead-1", email: "test@company.com", status: "contacted" }], total: 21, page: 2, pageSize: 20, pages: 2 });
  });

  await t.test("updates only status and notes through the update RPC", async () => {
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user")) return Response.json({ email: "admin@example.com" });
      assert.equal(url, "https://project.supabase.co/rest/v1/rpc/update_early_access_lead");
      assertRpc(init);
      assert.deepEqual(JSON.parse(String(init?.body)), { p_id: "4e78b7bd-76c7-46b0-89b1-46bd5d42148b", p_status: "design_partner", p_notes: "Qualified" });
      return Response.json([{ id: "4e78b7bd-76c7-46b0-89b1-46bd5d42148b", status: "design_partner", notes: "Qualified" }]);
    };
    const response = await leadsRequest({ request: adminRequest("/api/admin/leads", { method: "PATCH", body: JSON.stringify({ id: "4e78b7bd-76c7-46b0-89b1-46bd5d42148b", status: "design_partner", notes: "Qualified" }) }), env });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).lead.status, "design_partner");
  });

  await t.test("exports 0, 1, exact-boundary, boundary-plus-one, and more than 10,000 leads", async () => {
    for (const [total, expectedPages] of [[0, 1], [1, 1], [1000, 1], [1001, 2], [10001, 11]] as const) {
      let rpcPages = 0;
      globalThis.fetch = async (input, init) => {
        const url = String(input);
        if (url.endsWith("/auth/v1/user")) return Response.json({ email: "admin@example.com" });
        assert.equal(url, "https://project.supabase.co/rest/v1/rpc/list_early_access_leads");
        assertRpc(init); rpcPages += 1;
        const body = JSON.parse(String(init?.body));
        assert.equal(body.p_page_size, 1000);
        assert.equal(body.p_page, rpcPages);
        const start = (body.p_page - 1) * body.p_page_size;
        const count = Math.max(0, Math.min(body.p_page_size, total - start));
        return Response.json(Array.from({ length: count }, (_, offset) => ({
          id: `lead-${start + offset}`,
          email: start + offset === 0 ? "csv@example.com" : `lead-${start + offset}@example.com`,
          notes: start + offset === 0 ? "Hello, \"MIRA\"" : "",
          total_count: total,
        })));
      };
      const response = await leadsRequest({ request: adminRequest("/api/admin/leads?export=csv"), env });
      assert.equal(response.status, 200);
      assert.match(response.headers.get("Content-Type") ?? "", /^text\/csv/);
      const csv = await response.text();
      assert.equal(csv.split("\r\n").length, total + 1);
      if (total > 0) assert.match(csv, /"Hello, ""MIRA"""/);
      assert.equal(rpcPages, expectedPages);
    }
  });

  await t.test("fails explicitly when total_count changes during export", async () => {
    let rpcPages = 0;
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user")) return Response.json({ email: "admin@example.com" });
      assertRpc(init); rpcPages += 1;
      const total = rpcPages === 1 ? 1001 : 1002;
      const count = rpcPages === 1 ? 1000 : 2;
      return Response.json(Array.from({ length: count }, (_, offset) => ({ id: `lead-${(rpcPages - 1) * 1000 + offset}`, total_count: total })));
    };
    const response = await leadsRequest({ request: adminRequest("/api/admin/leads?export=csv"), env });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: "Lead data changed during export. Please retry." });
  });

  await t.test("returns an explicit error rather than partial CSV when a later RPC page fails", async () => {
    let rpcPages = 0;
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user")) return Response.json({ email: "admin@example.com" });
      assertRpc(init); rpcPages += 1;
      if (rpcPages === 2) return new Response("provider failure", { status: 503 });
      return Response.json(Array.from({ length: 1000 }, (_, offset) => ({ id: `lead-${offset}`, total_count: 1001 })));
    };
    const response = await leadsRequest({ request: adminRequest("/api/admin/leads?export=csv"), env });
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { error: "Could not complete lead export." });
  });

  await t.test("rejects an export above the bounded in-memory safety limit", async () => {
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user")) return Response.json({ email: "admin@example.com" });
      assertRpc(init);
      return Response.json(Array.from({ length: 1000 }, (_, offset) => ({ id: `lead-${offset}`, total_count: 25001 })));
    };
    const response = await leadsRequest({ request: adminRequest("/api/admin/leads?export=csv"), env });
    assert.equal(response.status, 413);
    assert.deepEqual(await response.json(), { error: "Lead export exceeds the 25000-row safety limit." });
  });

  await t.test("rejects duplicate page identities instead of producing duplicate CSV rows", async () => {
    let rpcPages = 0;
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user")) return Response.json({ email: "admin@example.com" });
      assertRpc(init); rpcPages += 1;
      if (rpcPages === 1) return Response.json(Array.from({ length: 1000 }, (_, offset) => ({ id: `lead-${offset}`, total_count: 1001 })));
      return Response.json([{ id: "lead-999", total_count: 1001 }]);
    };
    const response = await leadsRequest({ request: adminRequest("/api/admin/leads?export=csv"), env });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: "Lead export pagination was inconsistent. Please retry." });
  });

  await t.test("loads pre-aggregated statistics through the statistics RPC", async () => {
    globalThis.fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith("/auth/v1/user")) return Response.json({ email: "admin@example.com" });
      assert.equal(url, "https://project.supabase.co/rest/v1/rpc/lead_statistics");
      assertRpc(init);
      return Response.json([
        { metric: "summary", label: "total", value: 12 }, { metric: "summary", label: "today", value: 2 },
        { metric: "summary", label: "week", value: 5 }, { metric: "summary", label: "month", value: 9 },
        { metric: "source", label: "linkedin", value: 7 }, { metric: "country", label: "DE", value: 4 },
        { metric: "campaign", label: "pilot", value: 3 },
      ]);
    };
    const response = await statsRequest({ request: adminRequest("/api/admin/stats"), env });
    assert.deepEqual(await response.json(), { total: 12, today: 2, week: 5, month: 9, sources: [{ label: "linkedin", value: 7 }], countries: [{ label: "DE", value: 4 }], campaigns: [{ label: "pilot", value: 3 }] });
  });

  await t.test("rejects a non-admin before any data RPC", async () => {
    let calls = 0;
    globalThis.fetch = async (input) => { calls += 1; assert.match(String(input), /\/auth\/v1\/user$/); return Response.json({ email: "other@example.com" }); };
    const response = await leadsRequest({ request: adminRequest("/api/admin/leads"), env });
    assert.equal(response.status, 403); assert.equal(calls, 1);
  });
});
