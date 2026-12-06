import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';
import { downloadStl, baseThicknessMm, DEFAULT_STL_OPTIONS, type StlBase } from '@/lib/exportStl';

interface Props {
  modelUrl: string;
  className: string;
  label?: string;
  fileName?: string;
}

const PRESETS = [50, 75, 100, 150, 200];
const MIN_MM = 5;
const MAX_MM = 1000;
const BASES: { id: StlBase; name: string; note: string }[] = [
  { id: 'none', name: 'No base', note: 'Just the model' },
  { id: 'round', name: 'Round base', note: 'A flat disc under it' },
  { id: 'square', name: 'Square base', note: 'A flat block under it' },
];

// Opens a small options window (print size + base), then makes the .STL in the browser from the saved GLB.
export function StlButton({ modelUrl, className, label = 'Download .STL', fileName = 'model.stl' }: Props) {
  const [open, setOpen] = useState(false);
  // Kept as text so the box can be cleared and retyped freely.
  const [heightText, setHeightText] = useState<string>(String(DEFAULT_STL_OPTIONS.heightMm));
  const [base, setBase] = useState<StlBase>(DEFAULT_STL_OPTIONS.base);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const height = Number(heightText);
  const valid = isFinite(height) && height >= MIN_MM && height <= MAX_MM;

  const run = async () => {
    if (!valid) return;
    setBusy(true);
    setFailed(false);
    try {
      const name = fileName.replace(/\.stl$/i, '') + `-${Math.round(height)}mm${base === 'none' ? '' : '-' + base + '-base'}.stl`;
      await downloadStl(modelUrl, name, { heightMm: height, base });
      setOpen(false);
    } catch (e) {
      console.error('STL export failed', e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const thick = valid ? baseThicknessMm(height) : 0;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} title="STL has shape only, no colours or textures">
        <Download className="w-3.5 h-3.5" />
        <span>{label}</span>
      </button>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80" onClick={() => !busy && setOpen(false)}>
            <div
              className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-[#0E1015] border border-white/15 rounded-2xl p-6 space-y-6 text-[#E6E8EC]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-xl font-bold text-white">STL for 3D printing</h3>
                  <p className="text-base text-gray-400 mt-1">Shape only, no colours or textures.</p>
                </div>
                <button type="button" onClick={() => setOpen(false)} className="p-2 text-gray-400 hover:text-white" aria-label="Close">
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="space-y-3">
                <label className="block text-base font-bold text-white">Height of the model (mm)</label>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setHeightText(String(p))}
                      className={`px-4 py-2.5 rounded-xl text-base font-semibold ${height === p ? 'bg-blue-500 text-white' : 'bg-white/10 text-gray-200'}`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  inputMode="decimal"
                  value={heightText}
                  onChange={(e) => setHeightText(e.target.value.replace(/[^0-9.]/g, '').slice(0, 7))}
                  placeholder="Type a height in mm"
                  className="w-full bg-[#141720] border border-white/10 rounded-xl px-4 py-3 text-lg text-white focus:outline-none focus:border-blue-400"
                />
                {valid ? (
                  <p className="text-sm text-gray-400">{(height / 25.4).toFixed(1)} inches tall. Width and depth scale to match.</p>
                ) : (
                  <p className="text-sm text-amber-300">Enter a height between {MIN_MM} and {MAX_MM} mm.</p>
                )}
              </div>

              <div className="space-y-3">
                <label className="block text-base font-bold text-white">Base</label>
                <div className="grid gap-2">
                  {BASES.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBase(b.id)}
                      className={`text-left px-4 py-3 rounded-xl border ${base === b.id ? 'border-blue-400 bg-blue-500/15' : 'border-white/10 bg-white/5'}`}
                    >
                      <span className="block text-base font-semibold text-white">{b.name}</span>
                      <span className="block text-sm text-gray-400">{b.note}</span>
                    </button>
                  ))}
                </div>
                {base !== 'none' && valid && <p className="text-sm text-gray-400">The base adds about {thick} mm under the model and is joined to it.</p>}
              </div>

              <p className="text-sm text-gray-400 leading-relaxed">
                The model stands upright and sits flat on the print bed. Most slicers read the file in millimetres. Thin parts may need support or repair in your slicer.
              </p>

              {failed && <p className="text-base text-red-300">The STL could not be made. Please try again.</p>}

              <button
                type="button"
                onClick={run}
                disabled={busy || !valid}
                className="w-full py-4 rounded-xl bg-blue-500 hover:bg-blue-400 disabled:opacity-60 text-white font-extrabold text-base uppercase tracking-wider flex items-center justify-center gap-2"
              >
                <Download className="w-5 h-5" />
                <span>{busy ? 'Converting...' : 'Download .STL'}</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
