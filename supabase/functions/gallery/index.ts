// Supabase Edge Function: gallery
// Owner-checked edits to a person's own pictures: title, tags, category, favourite, archive / restore.
// Writes go through here (service role) because the generations table has no client write policy.
// Actions: update, archive, restore, set_collection, and collection management
// (create_collection, rename_collection, delete_collection, set_cover). Every action needs a signed-in person who owns the row.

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
const FIELDS = "id,title,tags,category,favorite,archived_at,collection_id";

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

  // ---- Collections (a named group of the person's own pictures) ----
  if (action === "create_collection") {
    const name = String(body.name ?? "").trim().slice(0, 60);
    if (!name) return json({ error: "Please give the collection a name." }, 400);
    const { count } = await admin.from("collections").select("id", { count: "exact", head: true }).eq("user_id", userId);
    if ((count ?? 0) >= 100) return json({ error: "You have reached 100 collections." }, 400);
    const { data: made, error } = await admin.from("collections").insert({ user_id: userId, name }).select("id,name,cover_generation_id").maybeSingle();
    if (error || !made) return json({ error: "Could not create the collection." }, 500);
    return json({ ok: true, collection: made });
  }
  if (action === "rename_collection" || action === "delete_collection" || action === "set_cover") {
    const cid = String(body.collection_id ?? "");
    if (!/^\d+$/.test(cid)) return json({ error: "Missing collection." }, 400);
    const { data: col } = await admin.from("collections").select("id").eq("id", cid).eq("user_id", userId).maybeSingle();
    if (!col) return json({ error: "Collection not found." }, 404);
    if (action === "rename_collection") {
      const name = String(body.name ?? "").trim().slice(0, 60);
      if (!name) return json({ error: "Please give the collection a name." }, 400);
      const { error } = await admin.from("collections").update({ name }).eq("id", cid).eq("user_id", userId);
      return error ? json({ error: "Could not rename." }, 500) : json({ ok: true });
    }
    if (action === "delete_collection") {
      // Pictures stay in the gallery; the link is cleared by the database (on delete set null).
      const { error } = await admin.from("collections").delete().eq("id", cid).eq("user_id", userId);
      return error ? json({ error: "Could not delete the collection." }, 500) : json({ ok: true });
    }
    const gid = String(body.id ?? "");
    if (!/^\d+$/.test(gid)) return json({ error: "Missing id." }, 400);
    const { data: pic } = await admin.from("generations").select("id").eq("id", gid).eq("user_id", userId).eq("kind", "image").maybeSingle();
    if (!pic) return json({ error: "Picture not found." }, 404);
    const { error } = await admin.from("collections").update({ cover_generation_id: gid }).eq("id", cid).eq("user_id", userId);
    return error ? json({ error: "Could not set the cover." }, 500) : json({ ok: true });
  }

  // ---- Link written by the app right after a 3D model is started. It never touches the paid function. ----
  if (action === "link_model") {
    // A 3D model remembers which picture it was made from.
    const taskId = String(body.task_id ?? "");
    const imgUrl = String(body.image_url ?? "");
    if (!taskId || !/^https:\/\//i.test(imgUrl)) return json({ error: "Bad request." }, 400);
    const { data: model } = await admin.from("generations").select("id").eq("user_id", userId).eq("kind", "3d").eq("task_id", taskId).maybeSingle();
    const { data: pic } = await admin.from("generations").select("id").eq("user_id", userId).eq("kind", "image")
      .eq("result_url", imgUrl).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!model || !pic) return json({ ok: true, linked: false });
    const { error } = await admin.from("generations").update({ source_generation_id: pic.id }).eq("id", model.id).eq("user_id", userId);
    return error ? json({ error: "Could not link." }, 500) : json({ ok: true, linked: true });
  }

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
  } else if (action === "set_collection") {
    if (body.collection_id === null || body.collection_id === "" || body.collection_id === undefined) {
      patch.collection_id = null;
    } else {
      const cid = String(body.collection_id);
      if (!/^\d+$/.test(cid)) return json({ error: "Missing collection." }, 400);
      const { data: col } = await admin.from("collections").select("id").eq("id", cid).eq("user_id", userId).maybeSingle();
      if (!col) return json({ error: "Collection not found." }, 404);
      patch.collection_id = cid;
    }
  } else {
    return json({ error: "Unknown action." }, 400);
  }

  const { data: updated, error } = await admin.from("generations").update(patch)
    .eq("id", id).eq("user_id", userId).select(FIELDS).maybeSingle();
  if (error || !updated) return json({ error: "Could not save that change." }, 500);
  return json({ ok: true, item: updated });
});
