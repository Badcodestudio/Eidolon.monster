import { useState } from 'react';
import { Download } from 'lucide-react';
import { downloadStl } from '@/lib/exportStl';

interface Props {
  modelUrl: string;
  className: string;
  label?: string;
  fileName?: string;
}

// Downloads the model as .STL (made in the browser from the saved GLB).
export function StlButton({ modelUrl, className, label = 'Download .STL', fileName = 'model.stl' }: Props) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const run = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await downloadStl(modelUrl, fileName);
    } catch (e) {
      console.error('STL export failed', e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" onClick={run} disabled={busy} className={className} title="STL has shape only, no colours or textures">
      <Download className="w-3.5 h-3.5" />
      <span>{busy ? 'Converting...' : failed ? 'STL failed - retry' : label}</span>
    </button>
  );
}
