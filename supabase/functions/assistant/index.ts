// Optional portfolio assistant. Off until both secrets are set:
//   ANTHROPIC_API_KEY   a paid API key, billed to you
//   ASSISTANT_EMAILS    comma-separated accounts allowed to spend it
// Portfolio records are reduced to totals. The user's question is forwarded as typed; avoid personal data.
import { createClient } from "npm:@supabase/supabase-js@2";

const appOrigin = Deno.env.get("APP_ORIGIN")?.trim();
const configuredOrigins = (Deno.env.get("APP_ALLOWED_ORIGINS") ?? "")
  .split(",").map((origin) => origin.trim()).filter(Boolean);
// Capacitor 7's default Android WebView origin is https://localhost.
// Keep the hosted web origin exact and allow only explicitly configured extras.
const allowedOrigins = new Set<string>([appOrigin, "https://localhost", ...configuredOrigins]
  .filter((origin): origin is string => !!origin));
const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : appOrigin ?? "null",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

Deno.serve(async (req) => {
  const requestOrigin = req.headers.get("origin");
  const cors = corsHeaders(requestOrigin);
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
  if (requestOrigin && !allowedOrigins.has(requestOrigin)) {
    return new Response("Forbidden", { status: 403, headers: { Vary: "Origin" } });
  }
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  if (!req.headers.get("content-type")?.toLowerCase().includes("application/json")) return reply({ error: "JSON is required." }, 415);
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  const model = Deno.env.get("ASSISTANT_MODEL");
  const allowed = (Deno.env.get("ASSISTANT_EMAILS") ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  if (!appOrigin || !key || !model || !allowed.length) return reply({ error: "The assistant is not fully configured yet." }, 503);

  // The caller's own session, so row-level security applies to every read.
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });
  const { data: { user } } = await db.auth.getUser((req.headers.get("Authorization") ?? "").replace("Bearer ", ""));
  if (!user) return reply({ error: "Sign in first." }, 401);
  if (!user.email_confirmed_at) return reply({ error: "Confirm your email before using the assistant." }, 403);
  if (!allowed.includes((user.email ?? "").toLowerCase())) return reply({ error: "This account is not allowed to use the assistant." }, 403);

  // Bound request bytes before JSON parsing. A character limit on the question
  // alone does not prevent an oversized JSON body from consuming memory.
  const MAX_BODY_BYTES = 16 * 1024;
  const declaredLength = Number(req.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) return reply({ error: "Request is too large." }, 413);
  let body: any = null;
  try {
    const reader = req.body?.getReader();
    if (!reader) return reply({ error: "A valid JSON request is required." }, 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return reply({ error: "Request is too large." }, 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return reply({ error: "A valid JSON request is required." }, 400);
  }
  const { question, workspace, month } = body ?? {};
  if (!body || typeof question !== "string" || !question.trim() || question.length > 1000
    || typeof workspace !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspace)
    || typeof month !== "string" || !/^\d{4}-(0[1-9]|1[0-2])-01$/.test(month)) {
    return reply({ error: "Ask a question of up to 1000 characters." }, 400);
  }

  // Check workspace membership before making a billable third-party request.
  const { data: canRead, error: accessError } = await db.rpc("has_access", {
    workspace,
    need_write: false,
  });
  if (accessError) return reply({ error: "Could not verify workspace access." }, 403);
  if (canRead !== true) return reply({ error: "You do not have access to this workspace." }, 403);

  // Enforce the request cap before loading portfolio data or calling the paid model.
  const { data: claimed, error: quotaError } = await db.rpc("claim_assistant_request", { workspace });
  if (quotaError) return reply({ error: "Could not verify the assistant usage limit." }, 503);
  if (claimed !== true) return reply({ error: "You have reached the daily assistant limit or no longer have workspace access." }, 429);

  // Supabase/PostgREST caps a response page. Read every page so portfolio
  // totals do not silently ignore records after the first 1,000.
  const read = async (table: string, columns: string) => {
    const rows: Record<string, any>[] = [];
    const pageSize = 1000;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await db.from(table).select(columns)
        .eq("owner_id", workspace)
        .order("id", { ascending: true })
        .range(offset, offset + pageSize - 1);
      if (error) throw error;
      const page = (data ?? []) as unknown as Record<string, any>[];
      rows.push(...page);
      if (page.length < pageSize) return rows;
    }
  };
  try {
    // Use the browser's local calendar month; UTC may already be on the next month.
    const reportMonth = month;
    const [properties, tenants, payments, jobs, expenses] = await Promise.all([
      read("properties", "unit_count,occupied_units"),
      read("tenants", "monthly_rent,tenancy_status"),
      read("rent_payments", "period_month,amount_due,amount_paid"),
      read("maintenance_requests", "status,priority"),
      read("expenses", "category,amount,expense_date"),
    ]);
    const add = (rows: Record<string, any>[], column: string) => rows.reduce((s, r) => s + Number(r[column]), 0);
    const thisMonth = payments.filter((p) => p.period_month === reportMonth);
    const byCategory: Record<string, number> = {};
    for (const e of expenses) byCategory[e.category] = (byCategory[e.category] ?? 0) + Number(e.amount);
    const totals = {
      currency: "GYD", month: reportMonth,
      properties: properties.length, units: add(properties, "unit_count"), occupied: add(properties, "occupied_units"),
      activeTenants: tenants.filter((t) => t.tenancy_status !== "ended").length,
      monthlyRentRoll: add(tenants.filter((t) => t.tenancy_status !== "ended"), "monthly_rent"),
      recordedPaidThisMonth: add(thisMonth, "amount_paid"),
      openMaintenance: jobs.filter((j) => !["completed", "cancelled"].includes(j.status)).length,
      urgentMaintenance: jobs.filter((j) => j.priority === "urgent" && !["completed", "cancelled"].includes(j.status)).length,
      expensesAllTimeByCategory: byCategory,
    };


    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        model,
        max_tokens: 700,
        system: "You help a landlord understand their portfolio. Use only the totals given and say when they are not enough. Do not give legal or tax advice. Answer briefly in plain text.",
        messages: [{ role: "user", content: `Portfolio totals: ${JSON.stringify(totals)}\n\nQuestion: ${question}` }],
      }),
    });
    if (!res.ok) return reply({ error: "The assistant could not answer just now." }, 502);
    const out = await res.json();
    return reply({ answer: out.content.filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n") });
  } catch {
    return reply({ error: "The assistant could not complete the request. Try again later." }, 500);
  }
});
