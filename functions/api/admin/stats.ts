import { config, reply, requireAdmin, rpcHeaders } from "./_shared.ts";
import type { AdminContext } from "./_shared.ts";

type StatisticRow = { metric: "summary" | "source" | "country" | "campaign"; label: string; value: number };

export async function onRequest({ request, env }: AdminContext): Promise<Response> {
  const denied = await requireAdmin(request, env); if (denied) return denied; if (request.method !== "GET") return reply({ error: "Method not allowed." }, 405);
  const cfg = config(env)!;
  const response = await fetch(`${cfg.url}/rest/v1/rpc/lead_statistics`, { method: "POST", headers: rpcHeaders(cfg.key), body: "{}" });
  if (!response.ok) return reply({ error: "Could not load statistics." }, 502);
  const rows = await response.json() as StatisticRow[];
  const summary = Object.fromEntries(rows.filter(row => row.metric === "summary").map(row => [row.label, Number(row.value)]));
  const ranked = (metric: StatisticRow["metric"]) => rows.filter(row => row.metric === metric).map(row => ({ label: row.label, value: Number(row.value) }));
  return reply({ total: summary.total ?? 0, today: summary.today ?? 0, week: summary.week ?? 0, month: summary.month ?? 0, sources: ranked("source"), countries: ranked("country"), campaigns: ranked("campaign") });
}
