import { useRef, useState } from 'react';
import {
  CATEGORIES,
  Collection,
  createCollection,
  deleteCollection,
  parseTags,
  renameCollection,
  uploadPicture,
} from '@/lib/gallery';

const FIELD =
  'w-full h-12 rounded-xl bg-[#10131B] border border-white/10 px-3 text-base text-white placeholder:text-gray-500 focus:outline-none focus:border-emerald-400';
const BTN = 'min-h-[48px] px-5 rounded-xl text-base font-bold transition';

function message(e: unknown, fallback: string): string {
  return e instanceof Error && e.message ? e.message : fallback;
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[96] bg-black/75 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div
        className="w-full sm:max-w-lg bg-[#10131B] border border-white/10 rounded-t-3xl sm:rounded-3xl p-5 pb-8 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-xl font-bold text-white pb-3">{title}</h3>
        {children}
      </div>
    </div>
  );
}

/* ------------------------------ Add image ------------------------------ */

export function AddImageDialog({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (id: number) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [tags, setTags] = useState('');
  const [category, setCategory] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = (f: File | null) => {
    setFile(f);
    setError('');
    if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, '').slice(0, 80));
  };

  const submit = async () => {
    if (!file) {
      setError('Choose a picture first.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const r = await uploadPicture(file, {
        title: title.trim(),
        prompt: prompt.trim(),
        tags: parseTags(tags),
        category: category || null,
      });
      onDone(r.id);
    } catch (e) {
      setError(message(e, 'Could not add the picture. Try again.'));
      setBusy(false);
    }
  };

  return (
    <Sheet title="Add a picture" onClose={busy ? () => undefined : onClose}>
      <p className="text-base text-gray-300 pb-3">
        PNG, JPEG or WebP. Big pictures are shrunk to fit and saved as JPEG, which also removes hidden camera data like
        location. Added pictures stay private: they can't be shared to Community, and they don't use your monthly image
        allowance.
      </p>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0] ?? null)}
      />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className={`${BTN} w-full bg-[#141722] border border-white/10 text-white`}
      >
        {file ? `Chosen: ${file.name}` : 'Choose a picture'}
      </button>

      <div className="space-y-3 pt-4">
        <label className="block space-y-1 text-base text-gray-300">
          <span>Title</span>
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} className={FIELD} />
        </label>
        <label className="block space-y-1 text-base text-gray-300">
          <span>Prompt (optional)</span>
          <textarea
            value={prompt}
            maxLength={2000}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            className="w-full rounded-xl bg-[#10131B] border border-white/10 px-3 py-2 text-base text-white focus:outline-none focus:border-emerald-400"
          />
        </label>
        <label className="block space-y-1 text-base text-gray-300">
          <span>Tags (separate with commas)</span>
          <input value={tags} onChange={(e) => setTags(e.target.value)} className={FIELD} />
        </label>
        <label className="block space-y-1 text-base text-gray-300">
          <span>Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={FIELD}>
            <option value="">Uncategorized</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="mt-4 px-4 py-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 text-base">{error}</p>}

      <div className="flex gap-3 pt-5">
        <button
          onClick={() => void submit()}
          disabled={busy}
          className={`${BTN} flex-1 bg-emerald-500 hover:bg-emerald-400 text-black disabled:opacity-50`}
        >
          {busy ? 'Adding…' : 'Add to My Gallery'}
        </button>
        <button onClick={onClose} disabled={busy} className={`${BTN} bg-white/10 hover:bg-white/20 text-white disabled:opacity-50`}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}

/* ----------------------------- Collections ----------------------------- */

export function CollectionsDialog({
  collections,
  onChanged,
  onClose,
  flash,
}: {
  collections: Collection[];
  onChanged: () => void;
  onClose: () => void;
  flash: (m: string) => void;
}) {
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      flash(ok);
      onChanged();
    } catch (e) {
      flash(message(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title="Collections" onClose={onClose}>
      <div className="flex gap-3">
        <input
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          placeholder="New collection name"
          className={FIELD}
        />
        <button
          disabled={busy || !name.trim()}
          onClick={() =>
            void run(async () => {
              await createCollection(name.trim());
              setName('');
            }, 'Collection created.')
          }
          className={`${BTN} bg-emerald-500 hover:bg-emerald-400 text-black disabled:opacity-50`}
        >
          Create
        </button>
      </div>

      {collections.length === 0 && <p className="text-base text-gray-400 pt-5">No collections yet.</p>}

      <div className="pt-4 space-y-3">
        {collections.map((c) => (
          <div key={c.id} className="rounded-xl bg-[#0E1015] border border-white/10 p-3">
            {editing === c.id ? (
              <div className="flex gap-3">
                <input value={editName} maxLength={60} onChange={(e) => setEditName(e.target.value)} className={FIELD} />
                <button
                  disabled={busy || !editName.trim()}
                  onClick={() =>
                    void run(async () => {
                      await renameCollection(c.id, editName.trim());
                      setEditing(null);
                    }, 'Renamed.')
                  }
                  className={`${BTN} bg-emerald-500 text-black disabled:opacity-50`}
                >
                  Save
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <p className="flex-1 min-w-0 text-lg text-white break-words">{c.name}</p>
                <button
                  disabled={busy}
                  onClick={() => {
                    setEditing(c.id);
                    setEditName(c.name);
                  }}
                  className={`${BTN} bg-white/10 hover:bg-white/20 text-white`}
                >
                  Rename
                </button>
                <button
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm(`Delete the collection "${c.name}"? The pictures stay in your gallery.`)) return;
                    void run(() => deleteCollection(c.id), 'Collection deleted.');
                  }}
                  className={`${BTN} bg-red-500/20 hover:bg-red-500/30 text-red-100`}
                >
                  Delete
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      <button onClick={onClose} className={`${BTN} w-full mt-5 bg-white/10 hover:bg-white/20 text-white`}>
        Close
      </button>
    </Sheet>
  );
}

export function PickCollectionDialog({
  collections,
  current,
  onPick,
  onManage,
  onClose,
}: {
  collections: Collection[];
  current: number | null;
  onPick: (id: number | null) => void;
  onManage: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Add to collection" onClose={onClose}>
      {collections.length === 0 && <p className="text-base text-gray-400 pb-3">You have no collections yet.</p>}
      <div className="space-y-2">
        {collections.map((c) => (
          <button
            key={c.id}
            onClick={() => onPick(c.id)}
            className={`w-full min-h-[56px] text-left px-4 rounded-xl text-lg text-white hover:bg-white/10 ${
              current === c.id ? 'bg-emerald-500/20 border border-emerald-400/50' : 'bg-[#0E1015] border border-white/10'
            }`}
          >
            {c.name}
            {current === c.id ? ' (current)' : ''}
          </button>
        ))}
        {current !== null && (
          <button
            onClick={() => onPick(null)}
            className="w-full min-h-[56px] text-left px-4 rounded-xl text-lg text-white bg-[#0E1015] border border-white/10 hover:bg-white/10"
          >
            Remove from collection
          </button>
        )}
      </div>
      <div className="flex gap-3 pt-5">
        <button onClick={onManage} className={`${BTN} flex-1 bg-[#141722] border border-white/10 text-white`}>
          New or edit collections
        </button>
        <button onClick={onClose} className={`${BTN} bg-white/10 hover:bg-white/20 text-white`}>
          Close
        </button>
      </div>
    </Sheet>
  );
}
