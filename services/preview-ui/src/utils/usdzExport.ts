import type * as THREE from 'three';

export async function exportSceneToUsdzUrl(scene: THREE.Object3D): Promise<string> {
  const { USDZExporter } = await import(
    'three/examples/jsm/exporters/USDZExporter.js'
  );
  const exporter = new USDZExporter();
  const bytes = await exporter.parseAsync(scene, { quickLookCompatible: true });
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'model/vnd.usdz+zip' });
  return URL.createObjectURL(blob);
}
