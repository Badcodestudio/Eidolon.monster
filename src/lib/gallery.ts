import { supabase } from '@/lib/supabase';
import { invokeFunction } from '@/lib/api';

export const PAGE_SIZE = 24;

export const CATEGORIES: { id: string; label: string }[] = [
  { id: 'fae', label: 'Fae & Unseelie' },
  { id: 'fantasy', label: 'Fantasy & Myth' },
  { id: 'scifi', label: 'Cyber & Sci-Fi' },
  { id: 'anime', label: 'Anime & Manga' },
  { id: 'gothic', label: 'Gothic & Occult' },
  { id: 'mythology', label: 'Mythology & History' },
  { id: 'realism', label: 'Realism' },
];

export function categoryLabel(id: string | null | undefined): string {
  if (!id) return 'Uncategorized';
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export interface Creation {
  id: number;
  title: string;
  prompt: string;
  imageUrl: string;
  createdAt: string;
  quality: string;
  shared: boolean;
  favorite: boolean;
  category: string | null;
  tags: string[];
  archived: boolean;
  sourceKind: string;
  width: number | null;
  height: number | null;
  settings: Record<string, unknown> | null;
  removedByAdmin: boolean;
  collectionId: number | null;
  batchId: string | null;
  variantIndex: number | null;
  variantCount: number; // 1 unless grouped by batch
}

export interface GalleryFilters {
  search: string;
  quality: '' | 'standard' | 'high';
  category: string; // '' = any, 'none' = uncategorized, otherwise a category id
  tag: string;
  shared: '' | 'shared' | 'private';
  favorites: boolean;
  archived: boolean;
  collection: string; // '' = any, 'none' = not in a collection, otherwise a collection id
  source: '' | 'generated' | 'uploaded';
  has3d: '' | 'yes' | 'no';
  group: boolean; // collapse variants made from the same prompt into one card
  from: string; // yyyy-mm-dd
  to: string; // yyyy-mm-dd
  sort: 'newest' | 'oldest' | 'title';
  page: number; // 1-based
}

export const EMPTY_FILTERS: GalleryFilters = {
  search: '',
  quality: '',
  category: '',
  tag: '',
  shared: '',
  favorites: false,
  archived: false,
  collection: '',
  source: '',
  has3d: '',
  group: false,
  from: '',
  to: '',
  sort: 'newest',
  page: 1,
};

const COLUMNS =
  'id,prompt,result_url,quality,created_at,shared,share_title,title,category,tags,favorite,archived_at,source_kind,width,height,settings,removed_by_admin,collection_id,batch_id,variant_index';

type Row = Record<string, unknown>;

function toCreation(r: Row): Creation {
  const prompt = String(r.prompt ?? '');
  const title = String(r.title ?? r.share_title ?? '').trim() || prompt.slice(0, 48) || 'Untitled';
  return {
    id: Number(r.id),
    title,
    prompt,
    imageUrl: String(r.result_url ?? ''),
    createdAt: String(r.created_at ?? ''),
    quality: String(r.quality ?? 'standard'),
    shared: r.shared === true,
    favorite: r.favorite === true,
    category: r.category ? String(r.category) : null,
    tags: Array.isArray(r.tags) ? (r.tags as unknown[]).map((t) => String(t)) : [],
    archived: !!r.archived_at,
    sourceKind: String(r.source_kind ?? 'generated'),
    width: typeof r.width === 'number' ? r.width : null,
    height: typeof r.height === 'number' ? r.height : null,
    settings: r.settings && typeof r.settings === 'object' ? (r.settings as Record<string, unknown>) : null,
    removedByAdmin: r.removed_by_admin === true,
    collectionId: r.collection_id != null ? Number(r.collection_id) : null,
    batchId: r.batch_id ? String(r.batch_id) : null,
    variantIndex: typeof r.variant_index === 'number' ? r.variant_index : null,
    variantCount: 1,
  };
}

// Keeps the search text safe inside a PostgREST "or" filter.
function cleanSearch(s: string): string {
  return s.replace(/[%,()*"\\{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

// Ids of this person's pictures that have at least one 3D model made from them.
async function idsWith3d(): Promise<number[]> {
  const { data, error } = await supabase
    .from('generations')
    .select('source_generation_id')
    .eq('kind', '3d')
    .eq('blocked', false)
    .neq('status', 'failed')
    .not('source_generation_id', 'is', null)
    .limit(1000);
  if (error) throw new Error(error.message);
  const ids = new Set<number>();
  for (const r of data ?? []) ids.add(Number((r as Row).source_generation_id));
  return Array.from(ids);
}

const GROUP_FETCH_LIMIT = 1000;

export async function fetchCreations(f: GalleryFilters): Promise<{ items: Creation[]; total: number; capped?: boolean }> {
  let q = supabase
    .from('generations')
    .select(COLUMNS, { count: 'exact' })
    .eq('kind', 'image')
    .eq('blocked', false)
    .not('result_url', 'is', null);

  q = f.archived ? q.not('archived_at', 'is', null) : q.is('archived_at', null);
  if (f.quality) q = q.eq('quality', f.quality);
  if (f.category === 'none') q = q.is('category', null);
  else if (f.category) q = q.eq('category', f.category);
  if (f.tag.trim()) q = q.contains('tags', [f.tag.trim().toLowerCase()]);
  if (f.shared === 'shared') q = q.eq('shared', true);
  if (f.shared === 'private') q = q.eq('shared', false);
  if (f.favorites) q = q.eq('favorite', true);
  if (f.collection === 'none') q = q.is('collection_id', null);
  else if (/^\d+$/.test(f.collection)) q = q.eq('collection_id', Number(f.collection));
  if (f.source) q = q.eq('source_kind', f.source);
  if (f.from) q = q.gte('created_at', `${f.from}T00:00:00`);
  if (f.to) q = q.lte('created_at', `${f.to}T23:59:59`);

  if (f.has3d) {
    const ids = await idsWith3d();
    if (f.has3d === 'yes') {
      if (ids.length === 0) return { items: [], total: 0 };
      q = q.in('id', ids);
    } else if (ids.length > 0) {
      q = q.not('id', 'in', `(${ids.join(',')})`);
    }
  }

  const s = cleanSearch(f.search);
  if (s) {
    const parts = [`title.ilike.%${s}%`, `prompt.ilike.%${s}%`];
    if (/^[\p{L}\p{N}_-]+$/u.test(s)) parts.push(`tags.cs.{"${s.toLowerCase()}"}`);
    q = q.or(parts.join(','));
  }

  if (f.sort === 'oldest') q = q.order('created_at', { ascending: true }).order('id', { ascending: true });
  else if (f.sort === 'title') q = q.order('title', { ascending: true, nullsFirst: false }).order('id', { ascending: false });
  else q = q.order('created_at', { ascending: false }).order('id', { ascending: false });

  if (!f.group) {
    const from = (Math.max(1, f.page) - 1) * PAGE_SIZE;
    q = q.range(from, from + PAGE_SIZE - 1);
    const { data, error, count } = await q;
    if (error) throw new Error(error.message);
    return { items: (data ?? []).map((r) => toCreation(r as Row)), total: count ?? 0 };
  }

  // Grouped view: fetch the matching pictures (newest GROUP_FETCH_LIMIT), fold each batch into one card, then page in memory.
  q = q.range(0, GROUP_FETCH_LIMIT - 1);
  const { data, error, count } = await q;
  if (error) throw new Error(error.message);
  const seen = new Map<string, Creation>();
  const folded: Creation[] = [];
  for (const r of data ?? []) {
    const c = toCreation(r as Row);
    if (!c.batchId) {
      folded.push(c);
      continue;
    }
    const first = seen.get(c.batchId);
    if (first) first.variantCount += 1;
    else {
      seen.set(c.batchId, c);
      folded.push(c);
    }
  }
  const start = (Math.max(1, f.page) - 1) * PAGE_SIZE;
  return { items: folded.slice(start, start + PAGE_SIZE), total: folded.length, capped: (count ?? 0) > GROUP_FETCH_LIMIT };
}

export async function fetchCreation(id: number): Promise<Creation | null> {
  const { data, error } = await supabase
    .from('generations')
    .select(COLUMNS)
    .eq('id', id)
    .eq('kind', 'image')
    .eq('blocked', false)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toCreation(data as Row) : null;
}

export interface CreationPatch {
  title?: string;
  tags?: string[];
  category?: string | null;
  favorite?: boolean;
}

export async function updateCreation(id: number, patch: CreationPatch): Promise<void> {
  await invokeFunction('gallery', { action: 'update', id: String(id), ...patch });
}

export async function setArchived(id: number, archived: boolean): Promise<void> {
  await invokeFunction('gallery', { action: archived ? 'archive' : 'restore', id: String(id) });
}

export async function shareCreation(c: Creation): Promise<void> {
  await invokeFunction('community', { action: 'share', original_url: c.imageUrl, title: c.title });
}

export async function unshareCreation(id: number): Promise<void> {
  await invokeFunction('community', { action: 'unshare', id: String(id) });
}

export function parseTags(text: string): string[] {
  return text
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
}

export function make3dUrl(imageUrl: string, prompt: string, title: string): string {
  return `/3d-models?imageUrl=${encodeURIComponent(imageUrl)}&prompt=${encodeURIComponent(prompt)}&title=${encodeURIComponent(title)}`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

// Cross-origin images ignore the plain "download" attribute, so fetch the file and save the blob.
export async function downloadImage(url: string, title: string): Promise<void> {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'eidolon';
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('download failed');
    const blob = await res.blob();
    const ext = blob.type.includes('webp') ? 'webp' : blob.type.includes('jpeg') ? 'jpg' : 'png';
    const a = document.createElement('a');
    const href = URL.createObjectURL(blob);
    a.href = href;
    a.download = `eidolon-${base}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10000);
  } catch {
    window.open(url, '_blank');
  }
}

// ---------------------------------------------------------------- collections

export interface Collection {
  id: number;
  name: string;
  coverGenerationId: number | null;
}

export async function fetchCollections(): Promise<Collection[]> {
  const { data, error } = await supabase
    .from('collections')
    .select('id,name,cover_generation_id')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: Number((r as Row).id),
    name: String((r as Row).name ?? ''),
    coverGenerationId: (r as Row).cover_generation_id != null ? Number((r as Row).cover_generation_id) : null,
  }));
}

export async function createCollection(name: string): Promise<Collection> {
  const res = await invokeFunction<{ collection?: Row }>('gallery', { action: 'create_collection', name });
  const c = res.collection;
  if (!c) throw new Error('Could not create the collection.');
  return { id: Number(c.id), name: String(c.name ?? name), coverGenerationId: null };
}

export async function renameCollection(id: number, name: string): Promise<void> {
  await invokeFunction('gallery', { action: 'rename_collection', collection_id: String(id), name });
}

export async function deleteCollection(id: number): Promise<void> {
  await invokeFunction('gallery', { action: 'delete_collection', collection_id: String(id) });
}

export async function setCover(collectionId: number, pictureId: number): Promise<void> {
  await invokeFunction('gallery', { action: 'set_cover', collection_id: String(collectionId), id: String(pictureId) });
}

export async function setCollection(pictureId: number, collectionId: number | null): Promise<void> {
  await invokeFunction('gallery', {
    action: 'set_collection',
    id: String(pictureId),
    collection_id: collectionId === null ? null : String(collectionId),
  });
}

// ---------------------------------------------------------------- batches and 3D links

/** The other pictures made from the same prompt (same batch), oldest first. */
export async function fetchVariants(batchId: string): Promise<Creation[]> {
  const { data, error } = await supabase
    .from('generations')
    .select(COLUMNS)
    .eq('batch_id', batchId)
    .eq('kind', 'image')
    .eq('blocked', false)
    .is('archived_at', null)
    .not('result_url', 'is', null)
    .order('variant_index', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: true })
    .limit(60);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => toCreation(r as Row));
}

export interface LinkedModel {
  id: number;
  createdAt: string;
  status: string;
  quality: string;
  previewUrl: string | null;
}

/** 3D models made from this picture. */
export async function fetchLinkedModels(pictureId: number): Promise<LinkedModel[]> {
  const { data, error } = await supabase
    .from('generations')
    .select('id,created_at,status,quality,preview_url')
    .eq('kind', '3d')
    .eq('blocked', false)
    .eq('source_generation_id', pictureId)
    .neq('status', 'failed')
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: Number((r as Row).id),
    createdAt: String((r as Row).created_at ?? ''),
    status: String((r as Row).status ?? ''),
    quality: String((r as Row).quality ?? 'standard'),
    previewUrl: (r as Row).preview_url ? String((r as Row).preview_url) : null,
  }));
}

// ---------------------------------------------------------------- upload

export const UPLOAD_MAX_SIDE = 2048;

export interface UploadMeta {
  title: string;
  prompt: string;
  tags: string[];
  category: string | null;
}

function loadBitmap(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file is not a picture this browser can open.'));
    };
    img.src = url;
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result).split(',')[1] || '');
    fr.onerror = () => reject(new Error('Could not read the file.'));
    fr.readAsDataURL(blob);
  });
}

/**
 * Adds a picture from the phone/computer to My Gallery. Large pictures are scaled to 2048 px on the long side and
 * re-saved as JPEG, which also drops hidden camera data such as location. Small PNGs are sent as they are.
 */
export async function uploadPicture(file: File, meta: UploadMeta): Promise<{ id: number }> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Only PNG, JPEG or WebP pictures can be added.');
  const img = await loadBitmap(file);
  const w0 = img.naturalWidth;
  const h0 = img.naturalHeight;
  let blob: Blob = file;
  let w = w0;
  let h = h0;
  const keepAsIs = file.type === 'image/png' && file.size <= 4 * 1024 * 1024 && Math.max(w0, h0) <= UPLOAD_MAX_SIDE;
  if (!keepAsIs) {
    const scale = Math.min(1, UPLOAD_MAX_SIDE / Math.max(w0, h0));
    w = Math.max(1, Math.round(w0 * scale));
    h = Math.max(1, Math.round(h0 * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser could not prepare the picture.');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.92));
    if (!out) throw new Error('Could not prepare the picture.');
    blob = out;
  }
  const image_base64 = await blobToBase64(blob);
  const res = await invokeFunction<{ id?: number | string }>('gallery-upload', {
    image_base64,
    title: meta.title,
    prompt: meta.prompt,
    tags: meta.tags,
    category: meta.category,
    width: w,
    height: h,
  });
  if (res.id == null) throw new Error('The picture was not saved.');
  return { id: Number(res.id) };
}
