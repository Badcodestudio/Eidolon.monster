// Supabase Edge Function: gallery-upload
// Adds a picture the person already has (PNG / JPEG / WebP) to their own gallery.
// - Needs a signed-in, unlocked account.
// - Checks the file really is an image (first bytes), caps size and a daily count.
// - Stores it in the "creations" bucket under the person's own folder and records a gallery row.
// - The row is marked quality = 'upload' and source_kind = 'uploaded', so it never counts against the monthly
//   Standard / High image allowance. Uploaded pictures can't be shared to Community (the community function checks).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

const MAX_BYTES = 8 * 1024 * 1024;
const DAILY_UPLOADS = 20;
const CATEGORIES = ["fae", "fantasy", "scifi", "anime", "gothic", "mythology", "realism"];

function sniff(b: Uint8Array): { type: string; ext: string } | null {
  if (b.length > 12 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { type: "image/png", ext: "png" };
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { type: "image/jpeg", ext: "jpg" };
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return { type: "image/webp", ext: "webp" };
  return null;
}
function cleanTags(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out: string[] = [];
  for (const raw of input) {
    const t = String(raw ?? "").toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 24);
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= 12) break;
  }
  return out;
}
function dim(v: unknown): number | null {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 && n <= 12000 ? n : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Please sign in." }, 401);
  const { data: auth } = await admin.auth.getUser(token);
  const userId = auth?.user?.id;
  if (!userId) return json({ error: "Please sign in." }, 401);
  const { data: prof } = await admin.from("profiles").select("locked,is_owner").eq("id", userId).maybeSingle();
  const isOwner = prof?.is_owner === true;
  if (prof?.locked && !isOwner) return json({ error: "This account is locked." }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Bad request." }, 400); }

  const b64 = String(body.image_base64 ?? "").replace(/^data:[^,]*,/, "");
  if (!b64) return json({ error: "No image received." }, 400);
  if (b64.length > Math.ceil(MAX_BYTES * 4 / 3) + 16) return json({ error: "That picture is too big. The limit is 8 MB." }, 413);
  let bytes: Uint8Array;
  try {
    const bin = atob(b64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } catch { return json({ error: "That file could not be read." }, 400); }
  if (bytes.length > MAX_BYTES) return json({ error: "That picture is too big. The limit is 8 MB." }, 413);
  const kind = sniff(bytes);
  if (!kind) return json({ error: "Only PNG, JPEG or WebP pictures can be added." }, 400);

  if (!isOwner) {
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { count } = await admin.from("generations").select("id", { count: "exact", head: true })
      .eq("user_id", userId).eq("source_kind", "uploaded").gte("created_at", since);
    if ((count ?? 0) >= DAILY_UPLOADS) return json({ error: `You can add up to ${DAILY_UPLOADS} pictures a day. Try again tomorrow.` }, 429);
  }

  const path = `${userId}/${crypto.randomUUID()}.${kind.ext}`;
  const up = await admin.storage.from("creations").upload(path, bytes, { contentType: kind.type, upsert: false });
  if (up.error) return json({ error: "Could not store the picture. Please try again." }, 500);
  const url = admin.storage.from("creations").getPublicUrl(path).data.publicUrl;

  const title = String(body.title ?? "").trim().slice(0, 80) || "Uploaded picture";
  const prompt = String(body.prompt ?? "").trim().slice(0, 2000);
  const catRaw = String(body.category ?? "");
  const category = CATEGORIES.includes(catRaw) ? catRaw : null;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

  const { data: row, error } = await admin.from("generations").insert({
    user_id: userId, kind: "image", prompt, result_url: url, ip,
    quality: "upload", source_kind: "uploaded", title, category, tags: cleanTags(body.tags),
    width: dim(body.width), height: dim(body.height),
  }).select("id").maybeSingle();
  if (error || !row) {
    await admin.storage.from("creations").remove([path]);
    return json({ error: "Could not save the picture." }, 500);
  }
  return json({ ok: true, id: row.id, url });
});
