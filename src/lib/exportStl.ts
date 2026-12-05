// Converts a GLB model to a binary STL file in the browser (no server, no credits used).
// STL holds geometry only: colours and textures are not included.
export async function downloadStl(glbUrl: string, fileName = 'model.stl'): Promise<void> {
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

  gltf.scene.updateMatrixWorld(true);
  const data = new STLExporter().parse(gltf.scene, { binary: true }) as unknown as DataView;
  const blob = new Blob([data.buffer as ArrayBuffer], { type: 'model/stl' });

  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
