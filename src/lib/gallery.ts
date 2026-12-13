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
}

export interface GalleryFilters {
  search: string;
  quality: '' | 'standard' | 'high';
  category: string; // '' = any, 'none' = uncategorized, otherwise a category id
  tag: string;
  shared: '' | 'shared' | 'private';
  favorites: boolean;
  archived: boolean;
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
  from: '',
  to: '',
  sort: 'newest',
  page: 1,
};

const COLUMNS =
  'id,prompt,result_url,quality,created_at,shared,share_title,title,category,tags,favorite,archived_at,source_kind,width,height,settings,removed_by_admin';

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
  };
}

// Keeps the search text safe inside a PostgREST "or" filter.
function cleanSearch(s: string): string {
  return s.replace(/[%,()*"\\{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

export async function fetchCreations(f: GalleryFilters): Promise<{ items: Creation[]; total: number }> {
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
  if (f.from) q = q.gte('created_at', `${f.from}T00:00:00`);
  if (f.to) q = q.lte('created_at', `${f.to}T23:59:59`);

  const s = cleanSearch(f.search);
  if (s) {
    const parts = [`title.ilike.%${s}%`, `prompt.ilike.%${s}%`];
    if (/^[\p{L}\p{N}_-]+$/u.test(s)) parts.push(`tags.cs.{"${s.toLowerCase()}"}`);
    q = q.or(parts.join(','));
  }

  if (f.sort === 'oldest') q = q.order('created_at', { ascending: true }).order('id', { ascending: true });
  else if (f.sort === 'title') q = q.order('title', { ascending: true, nullsFirst: false }).order('id', { ascending: false });
  else q = q.order('created_at', { ascending: false }).order('id', { ascending: false });

  const from = (Math.max(1, f.page) - 1) * PAGE_SIZE;
  q = q.range(from, from + PAGE_SIZE - 1);

  const { data, error, count } = await q;
  if (error) throw new Error(error.message);
  return { items: (data ?? []).map((r) => toCreation(r as Row)), total: count ?? 0 };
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
