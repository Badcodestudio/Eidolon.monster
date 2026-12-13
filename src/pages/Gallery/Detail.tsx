import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { GeneratorModal } from '@/components/GeneratorModal';
import { supabase } from '@/lib/supabase';
import {
  CATEGORIES,
  Collection,
  Creation,
  LinkedModel,
  categoryLabel,
  downloadImage,
  fetchCollections,
  fetchCreation,
  fetchLinkedModels,
  fetchVariants,
  formatDate,
  make3dUrl,
  parseTags,
  setArchived,
  setCollection,
  shareCreation,
  unshareCreation,
  updateCreation,
} from '@/lib/gallery';

const FIELD =
  'w-full h-12 rounded-xl bg-[#10131B] border border-white/10 px-3 text-base text-white focus:outline-none focus:border-emerald-400';
const BTN = 'min-h-[48px] px-5 rounded-xl text-base font-bold transition';

type LoadState = 'loading' | 'signin' | 'missing' | 'error' | 'ready';

function friendlyError(e: unknown, fallback: string): string {
  const m = e instanceof Error ? e.message : '';
  if (/does not exist|schema cache/i.test(m)) {
    return 'The gallery database update (010_gallery.sql) has not been applied yet.';
  }
  return m || fallback;
}

export default function GalleryDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [errorText, setErrorText] = useState('');
  const [c, setC] = useState<Creation | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [generatorPrompt, setGeneratorPrompt] = useState('');
  const [variants, setVariants] = useState<Creation[]>([]);
  const [models, setModels] = useState<LinkedModel[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session));
    return () => sub.subscription.unsubscribe();
  }, []);

  const apply = (item: Creation) => {
    setC(item);
    setTitle(item.title);
    setCategory(item.category ?? '');
    setTagsText(item.tags.join(', '));
  };

  useEffect(() => {
    if (signedIn === null) return;
    if (!signedIn) {
      setState('signin');
      return;
    }
    const num = Number(id);
    if (!Number.isInteger(num) || num <= 0) {
      setState('missing');
      return;
    }
    let cancelled = false;
    setState('loading');
    fetchCreation(num)
      .then((item) => {
        if (cancelled) return;
        if (!item) {
          setState('missing');
          return;
        }
        apply(item);
        setState('ready');
      })
      .catch((e) => {
        if (cancelled) return;
        setErrorText(friendlyError(e, 'Could not load this piece.'));
        setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [id, signedIn]);

  // Related pieces: other pictures from the same prompt, 3D models made from this one, and the person's collections.
  const pieceId = c?.id;
  const pieceBatch = c?.batchId ?? null;
  useEffect(() => {
    if (!pieceId) return;
    let cancelled = false;
    setVariants([]);
    setModels([]);
    if (pieceBatch) {
      fetchVariants(pieceBatch)
        .then((v) => {
          if (!cancelled) setVariants(v);
        })
        .catch(() => undefined);
    }
    fetchLinkedModels(pieceId)
      .then((m) => {
        if (!cancelled) setModels(m);
      })
      .catch(() => undefined);
    fetchCollections()
      .then((cs) => {
        if (!cancelled) setCollections(cs);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pieceId, pieceBatch]);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  const refresh = async () => {
    if (!c) return;
    const item = await fetchCreation(c.id);
    if (item) apply(item);
  };

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
      flash(label);
    } catch (e) {
      flash(friendlyError(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    c &&
    run('Saved.', () => updateCreation(c.id, { title, category: category || null, tags: parseTags(tagsText) }));

  const archiveToggle = async () => {
    if (!c) return;
    if (!c.archived) {
      if (!window.confirm('Archive this piece? It leaves your gallery (and Community if shared). You can restore it later.')) return;
      setBusy(true);
      try {
        await setArchived(c.id, true);
        navigate('/gallery?tab=mine');
      } catch (e) {
        flash(friendlyError(e, 'Could not archive.'));
        setBusy(false);
      }
      return;
    }
    await run('Restored.', () => setArchived(c.id, false));
  };

  const shareToggle = async () => {
    if (!c) return;
    if (c.shared) {
      if (!window.confirm('Remove this piece from Community? It stays in your gallery and you can share it again.')) return;
      await run('No longer shared.', () => unshareCreation(c.id));
      return;
    }
    if (!window.confirm('Share this image and its prompt in the public Community tab?')) return;
    await run('Shared to Community.', () => shareCreation(c));
  };

  return (
    <div className="min-h-screen bg-[#08090C] text-[#E6E8EC]">
      <Navbar
        onOpenGenerator={() => {
          setGeneratorPrompt('');
          setIsGeneratorOpen(true);
        }}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-12 pt-32 pb-24">
        <Link to="/gallery?tab=mine" className="inline-flex items-center min-h-[48px] text-base text-emerald-400 hover:text-emerald-300">
          ← Back to My Gallery
        </Link>

        {state === 'loading' && <p className="pt-10 text-lg text-gray-300">Loading…</p>}
        {state === 'signin' && <p className="pt-10 text-lg text-gray-300">Sign in to see this piece.</p>}
        {state === 'missing' && (
          <p className="pt-10 text-lg text-gray-300">This piece was not found in your gallery.</p>
        )}
        {state === 'error' && (
          <p className="mt-6 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-base">{errorText}</p>
        )}

        {state === 'ready' && c && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4">
            <div>
              <img src={c.imageUrl} alt={c.title} className="w-full h-auto rounded-2xl border border-white/10 bg-[#10131B]" />
              {c.archived && (
                <p className="mt-3 px-4 py-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-base">
                  This piece is archived. Restore it to see it in your gallery again.
                </p>
              )}
            </div>

            <div className="space-y-6">
              {notice && (
                <div className="px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-base">
                  {notice}
                </div>
              )}

              <div className="space-y-4">
                <label className="block space-y-1 text-base text-gray-300">
                  <span>Title</span>
                  <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} className={FIELD} />
                </label>
                <label className="block space-y-1 text-base text-gray-300">
                  <span>Category</span>
                  <select value={category} onChange={(e) => setCategory(e.target.value)} className={FIELD}>
                    <option value="">Uncategorized</option>
                    {CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1 text-base text-gray-300">
                  <span>Tags (separate with commas)</span>
                  <input value={tagsText} onChange={(e) => setTagsText(e.target.value)} className={FIELD} placeholder="red thread, dark court" />
                </label>
                <button
                  disabled={busy}
                  onClick={() => void save()}
                  className={`${BTN} w-full bg-emerald-500 hover:bg-emerald-400 text-black disabled:opacity-50`}
                >
                  Save changes
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  disabled={busy}
                  onClick={() => void run(c.favorite ? 'Removed from favourites.' : 'Added to favourites.', () => updateCreation(c.id, { favorite: !c.favorite }))}
                  className={`${BTN} bg-white/10 hover:bg-white/20 text-white disabled:opacity-50`}
                >
                  {c.favorite ? '★ Favourite' : '☆ Favourite'}
                </button>
                <button onClick={() => void downloadImage(c.imageUrl, c.title)} className={`${BTN} bg-white/10 hover:bg-white/20 text-white`}>
                  Download
                </button>
                <button onClick={() => navigate(make3dUrl(c.imageUrl, c.prompt, c.title))} className={`${BTN} bg-blue-500/80 hover:bg-blue-500 text-white`}>
                  Make 3D model
                </button>
                <button
                  onClick={() => {
                    setGeneratorPrompt(c.prompt);
                    setIsGeneratorOpen(true);
                  }}
                  className={`${BTN} bg-white/10 hover:bg-white/20 text-white`}
                >
                  Use prompt
                </button>
                {!c.archived && c.sourceKind !== 'uploaded' && (c.shared || !c.removedByAdmin) && (
                  <button
                    disabled={busy}
                    onClick={() => void shareToggle()}
                    className={`${BTN} bg-white/10 hover:bg-white/20 text-white disabled:opacity-50`}
                  >
                    {c.shared ? 'Stop sharing' : 'Share to Community'}
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() => void archiveToggle()}
                  className={`${BTN} bg-white/10 hover:bg-white/20 text-white disabled:opacity-50`}
                >
                  {c.archived ? 'Restore' : 'Archive'}
                </button>
              </div>
              {c.removedByAdmin && (
                <p className="text-base text-gray-400">This piece was removed from Community and cannot be shared again.</p>
              )}

              <label className="block space-y-1 text-base text-gray-300">
                <span>Collection</span>
                <select
                  value={c.collectionId ?? ''}
                  disabled={busy}
                  onChange={(e) => {
                    const v = e.target.value;
                    void run(v ? 'Added to collection.' : 'Removed from collection.', () => setCollection(c.id, v ? Number(v) : null));
                  }}
                  className={FIELD}
                >
                  <option value="">None</option>
                  {collections.map((col) => (
                    <option key={col.id} value={col.id}>
                      {col.name}
                    </option>
                  ))}
                </select>
              </label>

              {variants.length > 1 && (
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-white">Variants from the same prompt ({variants.length})</h3>
                  <div className="grid grid-cols-4 gap-2">
                    {variants.map((v) => (
                      <Link
                        key={v.id}
                        to={`/gallery/${v.id}`}
                        className={`block rounded-xl overflow-hidden border-2 ${v.id === c.id ? 'border-emerald-400' : 'border-white/10'}`}
                        aria-label={`Open ${v.title}`}
                      >
                        <img src={v.imageUrl} alt={v.title} loading="lazy" className="w-full h-auto block bg-[#10131B]" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <h3 className="text-lg font-bold text-white">3D models from this picture</h3>
                {models.length === 0 ? (
                  <p className="text-base text-gray-400">None yet. Tap "Make 3D model" above.</p>
                ) : (
                  <div className="space-y-2">
                    {models.map((m) => (
                      <Link
                        key={m.id}
                        to={`/3d-view/${m.id}`}
                        className="flex items-center gap-3 rounded-xl bg-[#0E1015] border border-white/10 p-3 min-h-[56px]"
                      >
                        {m.previewUrl && <img src={m.previewUrl} alt="" className="w-14 h-14 rounded-lg object-cover bg-[#10131B]" />}
                        <span className="flex-1 text-base text-white">
                          {formatDate(m.createdAt)} · {m.quality === 'high' ? 'High detail' : 'Standard'}
                          {m.status !== 'done' ? ' · in progress' : ''}
                        </span>
                        <span className="text-base text-emerald-300">Open</span>
                      </Link>
                    ))}
                  </div>
                )}
                <p className="text-sm text-gray-500">Only models made from now on are linked to their picture.</p>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-base">
                <dt className="text-gray-400">Created</dt>
                <dd className="text-white">{formatDate(c.createdAt)}</dd>
                <dt className="text-gray-400">Quality</dt>
                <dd className="text-white">{c.sourceKind === 'uploaded' ? 'Not applicable' : c.quality === 'high' ? 'High' : 'Standard'}</dd>
                <dt className="text-gray-400">Source</dt>
                <dd className="text-white">
                  {c.sourceKind === 'uploaded' ? 'Uploaded' : c.sourceKind === 'variation' ? 'Variation' : 'Generated here'}
                </dd>
                {!!(c.width && c.height) && (
                  <>
                    <dt className="text-gray-400">Size</dt>
                    <dd className="text-white">
                      {c.width} × {c.height}
                    </dd>
                  </>
                )}
                <dt className="text-gray-400">Category</dt>
                <dd className="text-white">{categoryLabel(c.category)}</dd>
                <dt className="text-gray-400">Sharing</dt>
                <dd className="text-white">{c.shared ? 'Shared in Community' : 'Private'}</dd>
                <dt className="text-gray-400">ID</dt>
                <dd className="text-white">{c.id}</dd>
              </dl>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-lg font-bold text-white">Prompt</h3>
                  <button
                    onClick={() => {
                      void navigator.clipboard.writeText(c.prompt);
                      flash('Prompt copied.');
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-base"
                  >
                    Copy
                  </button>
                </div>
                <p className="text-base text-gray-200 leading-relaxed whitespace-pre-wrap break-words">{c.prompt}</p>
              </div>

              {c.settings && Object.keys(c.settings).length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-white">Settings used</h3>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-base">
                    {Object.entries(c.settings).map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-gray-400">{k}</dt>
                        <dd className="text-white break-words">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      <Footer />

      <GeneratorModal
        isOpen={isGeneratorOpen}
        onClose={() => setIsGeneratorOpen(false)}
        initialPrompt={generatorPrompt}
      />
    </div>
  );
}
