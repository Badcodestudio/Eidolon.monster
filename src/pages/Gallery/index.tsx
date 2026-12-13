import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { GeneratorModal } from '@/components/GeneratorModal';
import { ARTWORK_GALLERY } from '@/data/artworks';
import { invokeFunction } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import {
  CATEGORIES,
  Collection,
  Creation,
  EMPTY_FILTERS,
  GalleryFilters,
  PAGE_SIZE,
  categoryLabel,
  downloadImage,
  fetchCollections,
  fetchCreations,
  formatDate,
  make3dUrl,
  setArchived,
  setCollection,
  shareCreation,
  unshareCreation,
  updateCreation,
} from '@/lib/gallery';
import { AddImageDialog, CollectionsDialog, PickCollectionDialog } from './Dialogs';
import { Sparkles, Heart, History, MoreVertical, Flag, Trash2, Search, SlidersHorizontal } from 'lucide-react';

type Tab = 'mine' | 'community' | 'featured';

interface ViewItem {
  imageUrl: string;
  title: string;
  prompt: string;
}

interface CommunityItem {
  id: string;
  title: string;
  prompt: string;
  imageUrl: string;
  likes: number;
  liked: boolean;
  reports: number;
  reasons: string[];
}

const SELECT =
  'w-full h-12 rounded-xl bg-[#10131B] border border-white/10 px-3 text-base text-white focus:outline-none focus:border-emerald-400';
const BTN = 'min-h-[48px] px-5 rounded-xl text-base font-bold transition';

function friendlyError(e: unknown, fallback: string): string {
  const m = e instanceof Error ? e.message : '';
  if (/does not exist|schema cache/i.test(m)) {
    return 'The gallery database update (010_gallery.sql) has not been applied yet.';
  }
  return m || fallback;
}

export default function GalleryPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [notice, setNotice] = useState('');
  const [viewer, setViewer] = useState<ViewItem | null>(null);
  const [isGeneratorOpen, setIsGeneratorOpen] = useState(false);
  const [generatorPrompt, setGeneratorPrompt] = useState('');
  const [reloadSignal, setReloadSignal] = useState(0);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session));
    return () => sub.subscription.unsubscribe();
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  const openGenerator = (prompt: string) => {
    setGeneratorPrompt(prompt);
    setIsGeneratorOpen(true);
  };

  // URL-driven tab. Old links used ?tab=<category> (from the home page); those open Featured on that category.
  const param = searchParams.get('tab') ?? '';
  const catParam = CATEGORIES.some((c) => c.id === param) ? param : '';
  let tab: Tab | null;
  if (param === 'mine') tab = 'mine';
  else if (param === 'community') tab = 'community';
  else if (param === 'featured' || catParam) tab = 'featured';
  else tab = signedIn === null ? null : signedIn ? 'mine' : 'featured';

  const tabs: { id: Tab; label: string }[] = [
    { id: 'mine', label: 'MY GALLERY' },
    { id: 'community', label: 'COMMUNITY' },
    { id: 'featured', label: 'FEATURED' },
  ];

  return (
    <div className="min-h-screen bg-[#08090C] text-[#E6E8EC]">
      <Navbar onOpenGenerator={() => openGenerator('')} />

      <main className="max-w-7xl mx-auto px-4 sm:px-12 pt-32 pb-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-8 border-b border-white/10">
          <div className="space-y-3">
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white uppercase font-sans">Gallery</h1>
            <p className="text-base text-gray-300 max-w-xl leading-relaxed">
              Your creations, pieces shared by the community, and the ones Eidolon features.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => navigate('/history')}
              className={`${BTN} inline-flex items-center gap-2 bg-[#141722] hover:bg-[#1E2333] border border-white/10 text-white`}
            >
              <History className="w-5 h-5 text-emerald-400" />
              <span>History</span>
            </button>
            <button
              onClick={() => openGenerator('')}
              className={`${BTN} inline-flex items-center gap-2 bg-white hover:bg-gray-200 text-black`}
            >
              <Sparkles className="w-5 h-5 text-emerald-600" />
              <span>Create new</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 py-5 border-b border-white/5">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setSearchParams({ tab: t.id })}
              className={`${BTN} ${
                tab === t.id
                  ? 'bg-emerald-500 text-black shadow-md shadow-emerald-500/20'
                  : 'bg-[#10131B] text-gray-200 border border-white/10 hover:border-white/25'
              }`}
            >
              {t.label}
            </button>
          ))}
          <button
            onClick={() => navigate('/3d-models')}
            className={`${BTN} bg-[#10131B] text-gray-200 border border-white/10 hover:border-white/25`}
          >
            3D MODELS
          </button>
        </div>

        {notice && (
          <div className="mt-4 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-base">
            {notice}
          </div>
        )}

        {tab === null && <p className="pt-12 text-lg text-gray-300">Loading…</p>}

        {tab === 'mine' && signedIn === false && (
          <div className="text-center py-20 space-y-3">
            <h3 className="text-2xl font-bold text-white">Sign in to see your gallery</h3>
            <p className="text-base text-gray-300 max-w-md mx-auto">
              Everything you create is saved to your account. Use the sign-in button at the top of the page, then come back here.
            </p>
          </div>
        )}

        {tab === 'mine' && signedIn === true && (
          <MyGallery
            reloadSignal={reloadSignal}
            flash={flash}
            onUsePrompt={openGenerator}
            onOpenGenerator={() => openGenerator('')}
          />
        )}

        {tab === 'community' && <CommunityPanel reloadSignal={reloadSignal} flash={flash} onView={setViewer} />}

        {tab === 'featured' && <FeaturedPanel initialCategory={catParam} onView={setViewer} onUsePrompt={openGenerator} />}
      </main>

      <Footer />

      {viewer && (
        <Viewer
          item={viewer}
          onClose={() => setViewer(null)}
          onUsePrompt={(p) => {
            setViewer(null);
            openGenerator(p);
          }}
          flash={flash}
        />
      )}

      <GeneratorModal
        isOpen={isGeneratorOpen}
        onClose={() => {
          setIsGeneratorOpen(false);
          setReloadSignal((n) => n + 1);
        }}
        initialPrompt={generatorPrompt}
      />
    </div>
  );
}

/* ----------------------------- My Gallery ----------------------------- */

function MyGallery({
  reloadSignal,
  flash,
  onUsePrompt,
  onOpenGenerator,
}: {
  reloadSignal: number;
  flash: (m: string) => void;
  onUsePrompt: (prompt: string) => void;
  onOpenGenerator: () => void;
}) {
  const navigate = useNavigate();
  const [filters, setFilters] = useState<GalleryFilters>(EMPTY_FILTERS);
  const [searchText, setSearchText] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [items, setItems] = useState<Creation[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [menuFor, setMenuFor] = useState<Creation | null>(null);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [capped, setCapped] = useState(false);
  const [dialog, setDialog] = useState<'add' | 'collections' | null>(null);
  const [pickFor, setPickFor] = useState<Creation | null>(null);

  const loadCollections = () => {
    fetchCollections()
      .then(setCollections)
      .catch(() => setCollections([]));
  };
  useEffect(() => {
    loadCollections();
  }, [reloadSignal]);

  // Search waits a moment after typing, and always goes back to page 1.
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.search === searchText ? f : { ...f, search: searchText, page: 1 }));
    }, 350);
    return () => clearTimeout(t);
  }, [searchText]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchCreations(filters)
      .then((r) => {
        if (cancelled) return;
        setItems(r.items);
        setTotal(r.total);
        setCapped(r.capped === true);
        setError('');
      })
      .catch((e) => {
        if (!cancelled) setError(friendlyError(e, 'Could not load your gallery.'));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filters, reload, reloadSignal]);

  const change = (patch: Partial<GalleryFilters>) => setFilters((f) => ({ ...f, ...patch, page: 1 }));
  const goPage = (page: number) => {
    setFilters((f) => ({ ...f, page }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const reset = () => {
    setSearchText('');
    setFilters(EMPTY_FILTERS);
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtersActive =
    !!filters.search ||
    !!filters.quality ||
    !!filters.category ||
    !!filters.tag ||
    !!filters.shared ||
    filters.favorites ||
    filters.archived ||
    !!filters.collection ||
    !!filters.source ||
    !!filters.has3d ||
    filters.group ||
    !!filters.from ||
    !!filters.to;

  const run = async (label: string, fn: () => Promise<void>, leavesPage = false) => {
    setBusy(true);
    try {
      await fn();
      flash(label);
      if (leavesPage && items.length === 1 && filters.page > 1) setFilters((f) => ({ ...f, page: f.page - 1 }));
      else setReload((n) => n + 1);
    } catch (e) {
      flash(friendlyError(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
      setMenuFor(null);
    }
  };

  const actions = (c: Creation) => {
    const list: { label: string; onClick: () => void; show?: boolean }[] = [
      { label: 'Open details', onClick: () => navigate(`/gallery/${c.id}`) },
      {
        label: 'Download',
        onClick: () => {
          void downloadImage(c.imageUrl, c.title);
          setMenuFor(null);
        },
      },
      {
        label: c.favorite ? 'Remove from favourites' : 'Add to favourites',
        onClick: () =>
          void run(c.favorite ? 'Removed from favourites.' : 'Added to favourites.', () =>
            updateCreation(c.id, { favorite: !c.favorite })
          ),
      },
      {
        label: 'Use prompt in studio',
        onClick: () => {
          setMenuFor(null);
          onUsePrompt(c.prompt);
        },
      },
      { label: 'Make 3D model', onClick: () => navigate(make3dUrl(c.imageUrl, c.prompt, c.title)) },
      {
        label: c.collectionId ? 'Change collection' : 'Add to collection',
        onClick: () => {
          setMenuFor(null);
          setPickFor(c);
        },
      },
      {
        label: 'Share to Community',
        show: !c.archived && !c.shared && !c.removedByAdmin && c.sourceKind !== 'uploaded',
        onClick: () => {
          if (!window.confirm('Share this image and its prompt in the public Community tab?')) return;
          void run('Shared to Community.', () => shareCreation(c));
        },
      },
      {
        label: 'Stop sharing',
        show: c.shared,
        onClick: () => {
          if (!window.confirm('Remove this piece from Community? It stays in your gallery and you can share it again.')) return;
          void run('No longer shared.', () => unshareCreation(c.id));
        },
      },
      {
        label: 'Archive',
        show: !c.archived,
        onClick: () => {
          if (
            !window.confirm(
              'Archive this piece? It leaves your gallery (and Community if shared). You can restore it from the Archived filter.'
            )
          )
            return;
          void run('Archived.', () => setArchived(c.id, true), true);
        },
      },
      {
        label: 'Restore from archive',
        show: c.archived,
        onClick: () => void run('Restored.', () => setArchived(c.id, false), true),
      },
    ];
    return list.filter((a) => a.show !== false);
  };

  return (
    <div className="pt-6">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search title, prompt or tag"
            className="w-full h-12 rounded-xl bg-[#10131B] border border-white/10 pl-11 pr-3 text-base text-white placeholder:text-gray-500 focus:outline-none focus:border-emerald-400"
          />
        </div>
        <select
          value={filters.sort}
          onChange={(e) => change({ sort: e.target.value as GalleryFilters['sort'] })}
          className={`${SELECT} sm:w-56`}
          aria-label="Sort"
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="title">Title A to Z</option>
        </select>
        <button
          onClick={() => setShowFilters((v) => !v)}
          className={`${BTN} inline-flex items-center justify-center gap-2 bg-[#141722] border border-white/10 text-white`}
        >
          <SlidersHorizontal className="w-5 h-5 text-emerald-400" />
          <span>{showFilters ? 'Hide filters' : 'Filters'}</span>
        </button>
      </div>

      <div className="flex flex-wrap gap-3 pt-3">
        <button onClick={() => setDialog('add')} className={`${BTN} bg-emerald-500 hover:bg-emerald-400 text-black`}>
          Add image
        </button>
        <button onClick={() => setDialog('collections')} className={`${BTN} bg-[#141722] border border-white/10 text-white`}>
          Collections
        </button>
      </div>

      {showFilters && (
        <div className="mt-4 p-4 rounded-2xl bg-[#0E1015] border border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="space-y-1 text-base text-gray-300">
            <span>Quality</span>
            <select
              value={filters.quality}
              onChange={(e) => change({ quality: e.target.value as GalleryFilters['quality'] })}
              className={SELECT}
            >
              <option value="">Any</option>
              <option value="standard">Standard</option>
              <option value="high">High</option>
            </select>
          </label>
          <label className="space-y-1 text-base text-gray-300">
            <span>Category</span>
            <select value={filters.category} onChange={(e) => change({ category: e.target.value })} className={SELECT}>
              <option value="">Any</option>
              <option value="none">Uncategorized</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-base text-gray-300">
            <span>Sharing</span>
            <select
              value={filters.shared}
              onChange={(e) => change({ shared: e.target.value as GalleryFilters['shared'] })}
              className={SELECT}
            >
              <option value="">Any</option>
              <option value="shared">Shared</option>
              <option value="private">Private</option>
            </select>
          </label>
          <label className="space-y-1 text-base text-gray-300">
            <span>Collection</span>
            <select value={filters.collection} onChange={(e) => change({ collection: e.target.value })} className={SELECT}>
              <option value="">Any</option>
              <option value="none">Not in a collection</option>
              {collections.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-base text-gray-300">
            <span>Source</span>
            <select
              value={filters.source}
              onChange={(e) => change({ source: e.target.value as GalleryFilters['source'] })}
              className={SELECT}
            >
              <option value="">Any</option>
              <option value="generated">Made here</option>
              <option value="uploaded">Added by me</option>
            </select>
          </label>
          <label className="space-y-1 text-base text-gray-300">
            <span>3D model</span>
            <select
              value={filters.has3d}
              onChange={(e) => change({ has3d: e.target.value as GalleryFilters['has3d'] })}
              className={SELECT}
            >
              <option value="">Any</option>
              <option value="yes">Has a 3D model</option>
              <option value="no">No 3D model yet</option>
            </select>
          </label>
          <label className="space-y-1 text-base text-gray-300">
            <span>Tag</span>
            <input value={filters.tag} onChange={(e) => change({ tag: e.target.value })} placeholder="one tag" className={SELECT} />
          </label>
          <label className="space-y-1 text-base text-gray-300">
            <span>From date</span>
            <input type="date" value={filters.from} onChange={(e) => change({ from: e.target.value })} className={SELECT} />
          </label>
          <label className="space-y-1 text-base text-gray-300">
            <span>To date</span>
            <input type="date" value={filters.to} onChange={(e) => change({ to: e.target.value })} className={SELECT} />
          </label>
          <label className="flex items-center gap-3 text-base text-gray-200 min-h-[48px]">
            <input
              type="checkbox"
              checked={filters.group}
              onChange={(e) => change({ group: e.target.checked })}
              className="w-6 h-6 accent-emerald-500"
            />
            <span>Group variants (same prompt)</span>
          </label>
          <label className="flex items-center gap-3 text-base text-gray-200 min-h-[48px]">
            <input
              type="checkbox"
              checked={filters.favorites}
              onChange={(e) => change({ favorites: e.target.checked })}
              className="w-6 h-6 accent-emerald-500"
            />
            <span>Favourites only</span>
          </label>
          <label className="flex items-center gap-3 text-base text-gray-200 min-h-[48px]">
            <input
              type="checkbox"
              checked={filters.archived}
              onChange={(e) => change({ archived: e.target.checked })}
              className="w-6 h-6 accent-emerald-500"
            />
            <span>Show archived</span>
          </label>
          <div className="sm:col-span-2 lg:col-span-4">
            <button onClick={reset} className={`${BTN} bg-white/10 hover:bg-white/20 text-white`}>
              Reset all filters
            </button>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between pt-5 text-base text-gray-300">
        <span>
          {loading ? 'Loading…' : `${total} ${total === 1 ? 'creation' : 'creations'}${filters.archived ? ' (archived)' : ''}`}
        </span>
        {total > PAGE_SIZE && (
          <span>
            Page {filters.page} of {totalPages}
          </span>
        )}
      </div>

      {filters.group && capped && (
        <p className="mt-3 text-base text-amber-200">Grouping covers your newest 1000 matching pictures.</p>
      )}

      {error && (
        <p className="mt-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-base">{error}</p>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="text-center py-20 space-y-4">
          <h3 className="text-2xl font-bold text-white">
            {filtersActive ? 'Nothing matches these filters' : 'Nothing created on this account yet'}
          </h3>
          {filtersActive ? (
            <button onClick={reset} className={`${BTN} bg-emerald-500 hover:bg-emerald-400 text-black`}>
              Reset filters
            </button>
          ) : (
            <button onClick={onOpenGenerator} className={`${BTN} bg-emerald-500 hover:bg-emerald-400 text-black`}>
              Create your first piece
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 items-start">
        {items.map((c) => (
          <div key={c.id} className="rounded-2xl overflow-hidden border border-white/10 bg-[#0E1015] flex flex-col">
            <button
              onClick={() => navigate(`/gallery/${c.id}`)}
              className="relative block w-full text-left"
              aria-label={`Open ${c.title}`}
            >
              <img src={c.imageUrl} alt={c.title} loading="lazy" className="w-full h-auto block bg-[#10131B] min-h-[120px]" />
              <div className="absolute top-2 left-2 flex flex-wrap gap-1.5">
                {c.shared && (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500 text-black text-sm font-bold">Shared</span>
                )}
                {c.favorite && <span className="px-2.5 py-1 rounded-full bg-amber-400 text-black text-sm font-bold">★</span>}
                {c.variantCount > 1 && (
                  <span className="px-2.5 py-1 rounded-full bg-black/80 text-white text-sm font-bold">{c.variantCount} variants</span>
                )}
              </div>
            </button>
            <div className="p-3 flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-base font-semibold text-white line-clamp-2 break-words">{c.title}</p>
                <p className="text-sm text-gray-400 mt-1">
                  {formatDate(c.createdAt)} · {c.sourceKind === 'uploaded' ? 'Added' : c.quality === 'high' ? 'High' : 'Standard'}
                  {!c.shared ? ' · Private' : ''}
                </p>
                <p className="text-sm text-gray-500">{categoryLabel(c.category)}</p>
              </div>
              <button
                onClick={() => setMenuFor(c)}
                className="w-12 h-12 shrink-0 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                aria-label={`Actions for ${c.title}`}
              >
                <MoreVertical className="w-6 h-6 text-white" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-center gap-4 pt-10">
          <button
            disabled={filters.page <= 1}
            onClick={() => goPage(filters.page - 1)}
            className={`${BTN} bg-[#141722] border border-white/10 text-white disabled:opacity-40`}
          >
            Previous
          </button>
          <span className="text-base text-gray-300">
            {filters.page} / {totalPages}
          </span>
          <button
            disabled={filters.page >= totalPages}
            onClick={() => goPage(filters.page + 1)}
            className={`${BTN} bg-[#141722] border border-white/10 text-white disabled:opacity-40`}
          >
            Next
          </button>
        </div>
      )}

      {dialog === 'add' && (
        <AddImageDialog
          onClose={() => setDialog(null)}
          onDone={(id) => {
            setDialog(null);
            flash('Picture added to My Gallery.');
            setReload((n) => n + 1);
            navigate(`/gallery/${id}`);
          }}
        />
      )}
      {dialog === 'collections' && (
        <CollectionsDialog
          collections={collections}
          flash={flash}
          onChanged={() => {
            loadCollections();
            setReload((n) => n + 1);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {pickFor && (
        <PickCollectionDialog
          collections={collections}
          current={pickFor.collectionId}
          onClose={() => setPickFor(null)}
          onManage={() => {
            setPickFor(null);
            setDialog('collections');
          }}
          onPick={(cid) => {
            const pic = pickFor;
            setPickFor(null);
            void run(cid === null ? 'Removed from collection.' : 'Added to collection.', () => setCollection(pic.id, cid));
          }}
        />
      )}

      {menuFor && (
        <div
          className="fixed inset-0 z-[95] bg-black/70 flex items-end sm:items-center justify-center"
          onClick={() => setMenuFor(null)}
        >
          <div
            className="w-full sm:max-w-md bg-[#10131B] border border-white/10 rounded-t-3xl sm:rounded-3xl p-3 pb-6 max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="px-3 py-3 text-lg font-bold text-white line-clamp-2">{menuFor.title}</p>
            {actions(menuFor).map((a) => (
              <button
                key={a.label}
                disabled={busy}
                onClick={a.onClick}
                className="w-full min-h-[56px] text-left px-4 rounded-xl text-lg text-white hover:bg-white/10 disabled:opacity-50"
              >
                {a.label}
              </button>
            ))}
            <button
              onClick={() => setMenuFor(null)}
              className="w-full min-h-[56px] mt-2 rounded-xl text-lg font-bold bg-white/10 hover:bg-white/20 text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------- Community ------------------------------- */

function CommunityPanel({
  reloadSignal,
  flash,
  onView,
}: {
  reloadSignal: number;
  flash: (m: string) => void;
  onView: (v: ViewItem) => void;
}) {
  const [items, setItems] = useState<CommunityItem[]>([]);
  const [isOwner, setIsOwner] = useState(false);
  const [sort, setSort] = useState<'newest' | 'liked'>('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const res = await invokeFunction<{
        is_owner: boolean;
        items: {
          id: string;
          title: string;
          prompt: string;
          image_url: string;
          likes: number;
          liked?: boolean;
          reports?: number;
          report_reasons?: string[];
        }[];
      }>('community', { action: 'list' });
      setIsOwner(!!res.is_owner);
      setItems(
        (res.items ?? []).map((i) => ({
          id: String(i.id),
          title: i.title,
          prompt: i.prompt,
          imageUrl: i.image_url,
          likes: i.likes,
          liked: !!i.liked,
          reports: i.reports ?? 0,
          reasons: i.report_reasons ?? [],
        }))
      );
      setError('');
    } catch (e) {
      setError(friendlyError(e, 'The Community list could not load.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadSignal]);

  const like = async (id: string) => {
    try {
      const r = await invokeFunction<{ likes: number; liked: boolean }>('community', { action: 'like', id });
      setItems((prev) => prev.map((a) => (a.id === id ? { ...a, likes: r.likes, liked: r.liked } : a)));
    } catch (e) {
      flash(friendlyError(e, 'Sign in to like.'));
    }
  };

  const report = async (id: string) => {
    const reason = window.prompt('Why are you reporting this piece? (optional)');
    if (reason === null) return;
    try {
      await invokeFunction('community', { action: 'report', id, reason });
      flash('Thanks, the report was sent for review.');
    } catch (e) {
      flash(friendlyError(e, 'Sign in to report.'));
    }
  };

  const dismiss = async (id: string) => {
    try {
      await invokeFunction('community', { action: 'dismiss', id });
      setItems((prev) => prev.map((a) => (a.id === id ? { ...a, reports: 0, reasons: [] } : a)));
      flash('Report dismissed.');
    } catch (e) {
      flash(friendlyError(e, 'Could not dismiss.'));
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm('Remove this piece from Community? Its owner will not be able to share it again.')) return;
    try {
      await invokeFunction('community', { action: 'remove', id });
      setItems((prev) => prev.filter((a) => a.id !== id));
      flash('Removed.');
    } catch (e) {
      flash(friendlyError(e, 'Could not remove.'));
    }
  };

  const sorted = sort === 'liked' ? [...items].sort((a, b) => b.likes - a.likes) : items;

  return (
    <div className="pt-6">
      <div className="flex items-center justify-between gap-3">
        <span className="text-base text-gray-300">
          {loading ? 'Loading…' : `${items.length} shared ${items.length === 1 ? 'piece' : 'pieces'}`}
        </span>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as 'newest' | 'liked')}
          className={`${SELECT} w-52`}
          aria-label="Sort community"
        >
          <option value="newest">Newest first</option>
          <option value="liked">Most liked</option>
        </select>
      </div>

      {error && (
        <p className="mt-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-base">{error}</p>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="text-center py-20 space-y-2">
          <h3 className="text-2xl font-bold text-white">Nothing shared yet</h3>
          <p className="text-base text-gray-300">Share a piece from My Gallery and it appears here.</p>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-4 items-start">
        {sorted.map((a) => (
          <div key={a.id} className="rounded-2xl overflow-hidden border border-white/10 bg-[#0E1015]">
            <button
              onClick={() => onView({ imageUrl: a.imageUrl, title: a.title, prompt: a.prompt })}
              className="relative block w-full text-left"
              aria-label={`View ${a.title}`}
            >
              <img src={a.imageUrl} alt={a.title} loading="lazy" className="w-full h-auto block bg-[#10131B] min-h-[120px]" />
              {isOwner && a.reports > 0 && (
                <span className="absolute top-2 right-2 px-2.5 py-1 rounded-full bg-red-500 text-white text-sm font-bold flex items-center gap-1">
                  <Flag className="w-4 h-4" />
                  Reported x{a.reports}
                </span>
              )}
            </button>
            <div className="p-3 space-y-2">
              <p className="text-base font-semibold text-white line-clamp-2 break-words">{a.title}</p>
              <p className="text-sm text-gray-400">Eidolon creator</p>
              {isOwner && a.reasons.length > 0 && (
                <p className="text-sm text-red-300 line-clamp-3">Reports: {a.reasons.join(' | ')}</p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => void like(a.id)}
                  className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-base flex items-center gap-2"
                  aria-label={a.liked ? 'Remove your like' : 'Like'}
                >
                  <Heart className={`w-5 h-5 ${a.liked ? 'fill-current text-red-500' : 'text-red-400'}`} />
                  <span>{a.likes}</span>
                </button>
                {!isOwner && (
                  <button
                    onClick={() => void report(a.id)}
                    className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-base flex items-center gap-2"
                  >
                    <Flag className="w-5 h-5" />
                    <span>Report</span>
                  </button>
                )}
                {isOwner && a.reports > 0 && (
                  <button
                    onClick={() => void dismiss(a.id)}
                    className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-base"
                  >
                    Keep
                  </button>
                )}
                {isOwner && (
                  <button
                    onClick={() => void remove(a.id)}
                    className="min-h-[44px] px-3 rounded-xl bg-red-500/80 hover:bg-red-500 text-white text-base flex items-center gap-2"
                  >
                    <Trash2 className="w-5 h-5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------- Featured -------------------------------- */

function FeaturedPanel({
  initialCategory,
  onView,
  onUsePrompt,
}: {
  initialCategory: string;
  onView: (v: ViewItem) => void;
  onUsePrompt: (prompt: string) => void;
}) {
  const [category, setCategory] = useState(initialCategory);
  const present = CATEGORIES.filter((c) => ARTWORK_GALLERY.some((a) => a.category === c.id));
  const shown = category ? ARTWORK_GALLERY.filter((a) => a.category === category) : ARTWORK_GALLERY;

  return (
    <div className="pt-6">
      <p className="text-base text-gray-300 pb-4">Featured by Eidolon: pieces chosen by the site owner.</p>
      <div className="flex flex-wrap gap-2 pb-2">
        <button
          onClick={() => setCategory('')}
          className={`${BTN} ${category === '' ? 'bg-emerald-500 text-black' : 'bg-[#10131B] text-gray-200 border border-white/10'}`}
        >
          All
        </button>
        {present.map((c) => (
          <button
            key={c.id}
            onClick={() => setCategory(c.id)}
            className={`${BTN} ${category === c.id ? 'bg-emerald-500 text-black' : 'bg-[#10131B] text-gray-200 border border-white/10'}`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {shown.length === 0 && (
        <div className="py-16 space-y-3">
          <p className="text-lg text-gray-200">No featured pieces in this category yet.</p>
          <button onClick={() => setCategory('')} className={`${BTN} bg-emerald-500 hover:bg-emerald-400 text-black`}>
            Show all featured
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 pt-4 items-start">
        {shown.map((a) => (
          <div key={a.id} className="rounded-2xl overflow-hidden border border-white/10 bg-[#0E1015]">
            <button
              onClick={() => onView({ imageUrl: a.imageUrl, title: a.title, prompt: a.prompt })}
              className="relative block w-full text-left"
              aria-label={`View ${a.title}`}
            >
              <img src={a.imageUrl} alt={a.title} loading="lazy" className="w-full h-auto block bg-[#10131B] min-h-[120px]" />
              <span className="absolute top-2 left-2 px-2.5 py-1 rounded-full bg-emerald-500 text-black text-sm font-bold">
                Featured by Eidolon
              </span>
            </button>
            <div className="p-3 space-y-2">
              <p className="text-base font-semibold text-white line-clamp-2 break-words">{a.title}</p>
              <button
                onClick={() => onUsePrompt(a.prompt)}
                className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-base"
              >
                Use prompt
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------- Viewer --------------------------------- */

function Viewer({
  item,
  onClose,
  onUsePrompt,
  flash,
}: {
  item: ViewItem;
  onClose: () => void;
  onUsePrompt: (prompt: string) => void;
  flash: (m: string) => void;
}) {
  return (
    <div className="fixed inset-0 z-[90] bg-black/95 flex flex-col items-center justify-center p-4 overflow-y-auto" onClick={onClose}>
      <img src={item.imageUrl} alt={item.title} className="max-w-full max-h-[62vh] object-contain rounded-xl" />
      <p className="mt-3 text-lg font-bold text-white text-center line-clamp-2 max-w-xl">{item.title}</p>
      <p className="mt-1 text-base text-gray-300 text-center line-clamp-3 max-w-xl italic">{item.prompt}</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3" onClick={(e) => e.stopPropagation()}>
        <button onClick={() => onUsePrompt(item.prompt)} className={`${BTN} bg-emerald-500 hover:bg-emerald-400 text-black`}>
          Use prompt in studio
        </button>
        <button onClick={() => void downloadImage(item.imageUrl, item.title)} className={`${BTN} bg-white/15 hover:bg-white/25 text-white`}>
          Download
        </button>
        <button
          onClick={() => {
            void navigator.clipboard.writeText(item.prompt);
            flash('Prompt copied.');
          }}
          className={`${BTN} bg-white/15 hover:bg-white/25 text-white`}
        >
          Copy prompt
        </button>
        <button onClick={onClose} className={`${BTN} bg-white/15 hover:bg-white/25 text-white`}>
          Close
        </button>
      </div>
    </div>
  );
}
