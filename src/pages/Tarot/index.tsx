import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Sparkles, AlertCircle } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { supabase } from '@/lib/supabase';
import { MAJOR_ARCANA, drawCard, canvasToPng300 } from '@/lib/tarotCard';

interface Pic {
  id: string;
  url: string;
  label: string;
}

export default function TarotPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [pics, setPics] = useState<Pic[]>([]);
  const [state, setState] = useState<'loading' | 'signedout' | 'ready'>('loading');
  const [picUrl, setPicUrl] = useState('');
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [cardIdx, setCardIdx] = useState<number>(3); // 3 = The Empress (matches the proof card)
  const [custom, setCustom] = useState(false);
  const [numeral, setNumeral] = useState('III');
  const [title, setTitle] = useState('The Empress');
  const [posX, setPosX] = useState(50);
  const [posY, setPosY] = useState(50);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // The signed-in person's own saved pictures.
  useEffect(() => {
    const load = async () => {
      const { data: sess } = await supabase.auth.getSession();
      if (!sess.session) {
        setState('signedout');
        return;
      }
      const { data } = await supabase
        .from('generations')
        .select('id,prompt,result_url,share_title,created_at')
        .eq('kind', 'image')
        .eq('blocked', false)
        .not('result_url', 'is', null)
        .order('created_at', { ascending: false })
        .limit(100);
      const list: Pic[] = (data ?? []).map((g) => ({
        id: String(g.id),
        url: g.result_url as string,
        label: (g.share_title || String(g.prompt ?? 'Creation')).slice(0, 40),
      }));
      setPics(list);
      if (list[0]) setPicUrl(list[0].url);
      setState('ready');
    };
    void load();
  }, []);

  // Load the chosen picture (CORS-enabled so the canvas can be exported).
  useEffect(() => {
    if (!picUrl) {
      setImg(null);
      return;
    }
    setErr('');
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => setImg(im);
    im.onerror = () => {
      setImg(null);
      setErr('That picture could not be loaded. Please pick another.');
    };
    im.src = picUrl;
  }, [picUrl]);

  useEffect(() => {
    if (!custom) {
      setNumeral(MAJOR_ARCANA[cardIdx].numeral);
      setTitle(MAJOR_ARCANA[cardIdx].title);
    }
  }, [cardIdx, custom]);

  useEffect(() => {
    if (img && canvasRef.current) drawCard(canvasRef.current, { img, numeral, title, posX, posY });
  }, [img, numeral, title, posX, posY, state]);

  const download = async () => {
    if (!canvasRef.current || !img) return;
    setBusy(true);
    setErr('');
    try {
      const blob = await canvasToPng300(canvasRef.current);
      const safe = (title || 'tarot-card').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tarot-card';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `eidolon-tarot-${safe}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } catch (e) {
      console.error('tarot export failed', e);
      setErr('Could not export this card. Please try another picture.');
    } finally {
      setBusy(false);
    }
  };

  const field = 'w-full bg-[#141720] border border-white/10 rounded-xl px-4 py-3 text-base text-white focus:outline-none focus:border-amber-400';

  return (
    <div className="min-h-screen bg-[#08090C] text-[#E6E8EC]">
      <Navbar />
      <main className="max-w-6xl mx-auto px-6 sm:px-12 pt-36 pb-24">
        <div className="pb-8 border-b border-white/10 mb-10 space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-400 text-xs font-mono uppercase tracking-widest">
            <Sparkles className="w-3.5 h-3.5" />
            Card Designer
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white uppercase font-sans">Tarot Cards</h1>
          <p className="text-base text-gray-300 max-w-2xl leading-relaxed">
            Turn one of your pictures into a framed, titled card and download it at print size (70 × 120 mm, 300 dpi). Your art is only scaled and cropped to fit the window, never repainted. This is a design tool, not a reading app.
          </p>
        </div>

        {state === 'loading' ? (
          <p className="text-base font-mono text-gray-400">Loading your pictures...</p>
        ) : state === 'signedout' ? (
          <p className="text-lg text-gray-300">Sign in to pick one of your own pictures and make a card.</p>
        ) : pics.length === 0 ? (
          <p className="text-lg text-gray-300">
            You have no saved pictures yet. <Link to="/create" className="text-amber-400 underline">Create one</Link>, then come back.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-mono uppercase tracking-wider text-gray-400 mb-2">1. Your picture</label>
                <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-72 overflow-y-auto p-1">
                  {pics.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPicUrl(p.url)}
                      title={p.label}
                      className={`aspect-square rounded-lg overflow-hidden border-2 ${picUrl === p.url ? 'border-amber-400' : 'border-transparent'}`}
                    >
                      <img src={p.url} alt={p.label} loading="lazy" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <label className="block text-sm font-mono uppercase tracking-wider text-gray-400">2. Card</label>
                <select
                  value={custom ? 'custom' : String(cardIdx)}
                  onChange={(e) => {
                    if (e.target.value === 'custom') setCustom(true);
                    else {
                      setCustom(false);
                      setCardIdx(Number(e.target.value));
                    }
                  }}
                  className={field}
                >
                  {MAJOR_ARCANA.map((c, i) => (
                    <option key={c.numeral} value={i}>
                      {c.numeral} — {c.title}
                    </option>
                  ))}
                  <option value="custom">My own title...</option>
                </select>
                {custom && (
                  <div className="grid grid-cols-3 gap-3">
                    <input value={numeral} onChange={(e) => setNumeral(e.target.value.slice(0, 8))} placeholder="Numeral" className={field} />
                    <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 40))} placeholder="Card title" className={`${field} col-span-2`} />
                  </div>
                )}
              </div>

              <div className="space-y-3">
                <label className="block text-sm font-mono uppercase tracking-wider text-gray-400">3. Move the picture in the window</label>
                <div className="flex items-center gap-3 text-base">
                  <span className="w-20 text-gray-400">Left–right</span>
                  <input type="range" min={0} max={100} value={posX} onChange={(e) => setPosX(Number(e.target.value))} className="flex-1 h-8" />
                </div>
                <div className="flex items-center gap-3 text-base">
                  <span className="w-20 text-gray-400">Up–down</span>
                  <input type="range" min={0} max={100} value={posY} onChange={(e) => setPosY(Number(e.target.value))} className="flex-1 h-8" />
                </div>
              </div>

              {err && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 text-base">
                  <AlertCircle className="w-5 h-5 shrink-0" />
                  <span>{err}</span>
                </div>
              )}

              <button
                type="button"
                onClick={download}
                disabled={!img || busy}
                className="w-full py-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-extrabold text-base uppercase tracking-widest transition flex items-center justify-center gap-2"
              >
                <Download className="w-5 h-5" />
                <span>{busy ? 'Preparing...' : 'Download card (PNG, 300 dpi)'}</span>
              </button>
              <p className="text-sm text-gray-400 leading-relaxed">
                Cards are made from AI-generated artwork. Ownership and use are explained in{' '}
                <Link to="/legal?tab=licence" className="text-amber-400 underline">Licence & Ownership</Link>.
              </p>
            </div>

            <div className="flex justify-center">
              <canvas
                ref={canvasRef}
                className="w-full max-w-sm h-auto rounded-lg border border-white/10 shadow-2xl bg-[#0a0907]"
                style={{ aspectRatio: '827 / 1417' }}
              />
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
