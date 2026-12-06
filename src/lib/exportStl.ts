// Converts a GLB model to a binary STL file in the browser (no server, no credits used).
// STL holds geometry only: colours and textures are not included.
// The file is made for 3D printing: scaled to a chosen height in millimetres, standing upright
// (Z is up, as slicers expect), centred, sitting on the build plate, with an optional base.

export type StlBase = 'none' | 'round' | 'square';

export interface StlOptions {
  heightMm: number; // height of the model itself
  base: StlBase; // optional plinth under the model
}

export const DEFAULT_STL_OPTIONS: StlOptions = { heightMm: 100, base: 'none' };

// Thickness of the base for a given model height (kept between 2 and 6 mm).
export function baseThicknessMm(heightMm: number): number {
  return Math.min(6, Math.max(2, Math.round(heightMm * 0.05 * 10) / 10));
}

export async function downloadStl(glbUrl: string, fileName = 'model.stl', options: StlOptions = DEFAULT_STL_OPTIONS): Promise<void> {
  const THREE = await import('three');
  const [{ GLTFLoader }, { STLExporter }] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    import('three/examples/jsm/exporters/STLExporter.js'),
  ]);

  const res = await fetch(glbUrl);
  if (!res.ok) throw new Error(`Could not load the model (${res.status}).`);
  const buffer = await res.arrayBuffer();

  const gltf = await new Promise<{ scene: import('three').Object3D }>((resolve, reject) => {
    new GLTFLoader().parse(buffer, '', (g) => resolve(g as { scene: import('three').Object3D }), reject);
  });

  const height = Math.min(1000, Math.max(5, Number(options.heightMm) || DEFAULT_STL_OPTIONS.heightMm));

  // 1) Measure the model as it is.
  const model = gltf.scene;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  if (!isFinite(size.y) || size.y <= 0) throw new Error('This model has no size.');

  // 2) Centre it on the origin with its lowest point at 0, then scale so its height is the chosen millimetres.
  const holder = new THREE.Group();
  model.position.set(model.position.x - center.x, model.position.y - box.min.y, model.position.z - center.z);
  holder.add(model);
  const scale = height / size.y;
  holder.scale.setScalar(scale);

  // 3) Stand it upright for printing: glTF is Y-up, slicers use Z-up.
  const upright = new THREE.Group();
  upright.add(holder);
  upright.rotation.x = Math.PI / 2;

  const out = new THREE.Group();
  out.add(upright);

  // 4) Optional base under the model (overlaps the feet slightly so slicers fuse them into one piece).
  if (options.base !== 'none') {
    const w = size.x * scale;
    const d = size.z * scale;
    const thick = baseThicknessMm(height);
    const overlap = 0.4;
    const mat = new THREE.MeshBasicMaterial();
    let geo: import('three').BufferGeometry;
    if (options.base === 'round') {
      const radius = (Math.sqrt(w * w + d * d) / 2) * 1.05 + 2;
      geo = new THREE.CylinderGeometry(radius, radius, thick + overlap, 96);
      geo.rotateX(Math.PI / 2); // cylinder axis along Z
    } else {
      geo = new THREE.BoxGeometry(w * 1.1 + 4, d * 1.1 + 4, thick + overlap);
    }
    const base = new THREE.Mesh(geo, mat);
    base.position.z = overlap - (thick + overlap) / 2; // top slightly inside the model, bottom at -thick
    out.add(base);
  }

  out.updateMatrixWorld(true);
  const data = new STLExporter().parse(out, { binary: true }) as unknown as DataView;
  const blob = new Blob([data.buffer as ArrayBuffer], { type: 'model/stl' });

  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
