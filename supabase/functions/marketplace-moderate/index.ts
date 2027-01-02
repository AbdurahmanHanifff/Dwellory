import { createClient } from "npm:@supabase/supabase-js@2";

const appOrigin = Deno.env.get("APP_ORIGIN")?.trim() || "https://dwellory.vercel.app";
const extraOrigins = (Deno.env.get("APP_ALLOWED_ORIGINS") ?? "")
  .split(",").map((value) => value.trim()).filter(Boolean);
const allowedOrigins = new Set([appOrigin, ...extraOrigins].filter(Boolean));
const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": allowedOrigins.size === 0 ? "*" : (origin && allowedOrigins.has(origin) ? origin : "null"),
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const cors = corsHeaders(origin);
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
  if (origin && allowedOrigins.size > 0 && !allowedOrigins.has(origin)) return new Response("Forbidden", { status: 403, headers: { Vary: "Origin" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405);
  if (!req.headers.get("content-type")?.toLowerCase().includes("application/json")) return reply({ error: "JSON is required." }, 415);

  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceKey) return reply({ error: "Marketplace moderation is not configured." }, 503);

  const authorization = req.headers.get("Authorization") ?? "";
  if (!authorization.startsWith("Bearer ")) return reply({ error: "Sign in as an administrator." }, 401);
  const caller = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const accessToken = authorization.slice("Bearer ".length);
  const { data: { user }, error: authError } = await caller.auth.getUser(accessToken);
  if (authError || !user) return reply({ error: "Your session is invalid or expired." }, 401);
  if (!user.email_confirmed_at || user.app_metadata?.role !== "admin") {
    return reply({ error: "Marketplace administrator access is required." }, 403);
  }

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > 8192) return reply({ error: "Request is too large." }, 413);
    body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid");
  } catch {
    return reply({ error: "A valid JSON request is required." }, 400);
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const action = body.action;
  try {
    if (action === "list_queue") {
      const [{ data: listings, error: listingError }, { data: media, error: mediaError }, { data: reports, error: reportError }] = await Promise.all([
        admin.from("marketplace_listings").select("id,seller_id,country_code,region,locality,title,description,purpose,property_type,price_amount,currency_code,created_at")
          .eq("status", "pending_review").order("created_at", { ascending: true }).limit(50),
        admin.from("marketplace_listing_media").select("id,listing_id,seller_id,object_path,media_type,alt_text,display_order,created_at")
          .eq("moderation_status", "pending").order("created_at", { ascending: true }).limit(200),
        admin.from("marketplace_reports").select("id,listing_id,reporter_id,reason,details,created_at")
          .eq("status", "open").order("created_at", { ascending: true }).limit(100),
      ]);
      if (listingError || mediaError || reportError) return reply({ error: "Could not load the moderation queue." }, 500);
      const mediaWithUrls = await Promise.all((media ?? []).map(async (item) => {
        const { data } = await admin.storage.from("dwellory-listing-media").createSignedUrl(item.object_path, 600);
        return { ...item, signed_url: data?.signedUrl ?? null };
      }));
      return reply({ listings: listings ?? [], media: mediaWithUrls, reports: reports ?? [] });
    }

    const listingId = typeof body.listingId === "string" ? body.listingId : "";
    const mediaId = typeof body.mediaId === "string" ? body.mediaId : "";
    if (action === "approve_listing" || action === "reject_listing") {
      if (!UUID.test(listingId)) return reply({ error: "A valid listing ID is required." }, 400);
      const update = action === "approve_listing"
        ? { status: "published", published_at: new Date().toISOString(), expires_at: new Date(Date.now() + 90 * 86400000).toISOString() }
        : { status: "rejected" };
      const { data, error } = await admin.from("marketplace_listings").update(update)
        .eq("id", listingId).eq("status", "pending_review").select("id").maybeSingle();
      if (error) return reply({ error: "Could not update the listing." }, 500);
      if (!data) return reply({ error: "Listing is no longer awaiting review." }, 409);
      return reply({ success: true });
    }

    if (action === "approve_media" || action === "reject_media") {
      if (!UUID.test(mediaId)) return reply({ error: "A valid media ID is required." }, 400);
      const { data, error } = await admin.from("marketplace_listing_media")
        .update({ moderation_status: action === "approve_media" ? "approved" : "rejected" })
        .eq("id", mediaId).eq("moderation_status", "pending").select("id").maybeSingle();
      if (error) return reply({ error: "Could not update listing media." }, 500);
      if (!data) return reply({ error: "Media is no longer awaiting review." }, 409);
      return reply({ success: true });
    }


    if (action === "resolve_report" || action === "dismiss_report") {
      const reportId = typeof body.reportId === "string" ? body.reportId : "";
      if (!UUID.test(reportId)) return reply({ error: "A valid report ID is required." }, 400);
      const { data, error } = await admin.from("marketplace_reports")
        .update({ status: action === "resolve_report" ? "resolved" : "dismissed" })
        .eq("id", reportId).eq("status", "open").select("id").maybeSingle();
      if (error) return reply({ error: "Could not update the report." }, 500);
      if (!data) return reply({ error: "Report is no longer open." }, 409);
      return reply({ success: true });
    }

    return reply({ error: "Unsupported moderation action." }, 400);
  } catch {
    return reply({ error: "Moderation request could not be completed." }, 500);
  }
});
