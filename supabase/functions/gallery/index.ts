// Supabase Edge Function: gallery
// Owner-checked edits to a person's own pictures: title, tags, category, favourite, archive / restore.
// Writes go through here (service role) because the generations table has no client write policy.
// Actions: update, archive, restore. Every action needs a signed-in person who owns the row.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

const CATEGORIES = ["fae", "fantasy", "scifi", "anime", "gothic", "mythology", "realism"];
const FIELDS = "id,title,tags,category,favorite,archived_at";

function cleanTags(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out: string[] = [];
  for (const raw of input) {
    const t = String(raw ?? "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N} _-]/gu, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 24);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= 12) break;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Bad request." }, 400); }

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Please sign in." }, 401);
  const { data: auth } = await admin.auth.getUser(token);
  const userId = auth?.user?.id;
  if (!userId) return json({ error: "Please sign in." }, 401);
  const { data: prof } = await admin.from("profiles").select("locked,is_owner").eq("id", userId).maybeSingle();
  if (prof?.locked && prof?.is_owner !== true) return json({ error: "This account is locked." }, 403);

  const action = String(body.action ?? "");
  const id = String(body.id ?? "");
  if (!/^\d+$/.test(id)) return json({ error: "Missing id." }, 400);

  const { data: row } = await admin.from("generations").select("id")
    .eq("id", id).eq("user_id", userId).eq("kind", "image").maybeSingle();
  if (!row) return json({ error: "Picture not found." }, 404);

  const patch: Record<string, unknown> = {};

  if (action === "update") {
    if ("title" in body) {
      const t = String(body.title ?? "").trim().slice(0, 80);
      patch.title = t || null;
    }
    if ("tags" in body) patch.tags = cleanTags(body.tags);
    if ("category" in body) {
      const c = body.category === null || body.category === "" ? null : String(body.category);
      if (c !== null && !CATEGORIES.includes(c)) return json({ error: "Unknown category." }, 400);
      patch.category = c;
    }
    if ("favorite" in body) patch.favorite = body.favorite === true;
    if (Object.keys(patch).length === 0) return json({ error: "Nothing to change." }, 400);
  } else if (action === "archive") {
    patch.archived_at = new Date().toISOString();
    patch.shared = false; // an archived piece should not stay public
  } else if (action === "restore") {
    patch.archived_at = null;
  } else {
    return json({ error: "Unknown action." }, 400);
  }

  const { data: updated, error } = await admin.from("generations").update(patch)
    .eq("id", id).eq("user_id", userId).select(FIELDS).maybeSingle();
  if (error || !updated) return json({ error: "Could not save that change." }, 500);
  return json({ ok: true, item: updated });
});
