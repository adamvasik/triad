import * as THREE from 'three';
import { BindingEngine, Config } from '@triad/config';
import { R3fSceneAdapter } from '../adapters/R3fSceneAdapter';

describe('R3fSceneAdapter', () => {
  it('applies setColor recursively to meshes inside a THREE.Group and restores initial colors on reset()', () => {
    const root = new THREE.Group();
    const frameGroup = new THREE.Group();
    frameGroup.name = 'FrameGroup';

    const namedMat = new THREE.MeshStandardMaterial({ color: '#112233' });
    const namedMesh = new THREE.Mesh(new THREE.BoxGeometry(), namedMat);
    namedMesh.name = 'NamedBeam';

    const unnamedMat = new THREE.MeshStandardMaterial({ color: '#445566' });
    const unnamedMesh = new THREE.Mesh(new THREE.BoxGeometry(), unnamedMat);

    frameGroup.add(namedMesh, unnamedMesh);
    root.add(frameGroup);

    const config: Config = {
      meta: { id: 'group_color_test', name: 'Group Color', version: '1.0' },
      assets: [],
      fields: [],
      bindings: [],
    };

    const adapter = new R3fSceneAdapter(root, config);
    adapter.setColor(['FrameGroup'], '#ff0000');

    expect('#' + (namedMesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe(
      '#ff0000',
    );
    expect('#' + (unnamedMesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe(
      '#ff0000',
    );

    adapter.reset();

    expect('#' + (namedMesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe(
      '#112233',
    );
    expect('#' + (unnamedMesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe(
      '#445566',
    );
  });

  it('runs BindingEngine scaleByDimension with R3fSceneAdapter without producing NaN on THREE.Vector3', () => {
    const root = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(),
      new THREE.MeshStandardMaterial({ color: '#ffffff' }),
    );
    frame.name = 'frame';
    frame.scale.set(1, 2.5, 1.5);
    root.add(frame);

    const config: Config = {
      meta: { id: 'scale_r3f_test', name: 'Scale R3F', version: '1.0' },
      assets: [
        {
          id: 'base',
          type: 'glb',
          url: '/model.glb',
          scaleReference: { width: 2, height: 2, depth: 2 },
        },
      ],
      fields: [
        { id: 'width', type: 'dimension', label: 'Width', default: 4, axes: ['x'] },
      ],
      bindings: [
        {
          fieldId: 'width',
          stages: [
            {
              name: 'scale',
              actions: [
                {
                  type: 'scaleByDimension',
                  target: ['frame'],
                  baseAssetId: 'base',
                  axes: ['x'],
                },
              ],
            },
          ],
        },
      ],
    };

    const adapter = new R3fSceneAdapter(root, config);
    const engine = new BindingEngine(config, adapter);

    expect(frame.scale.x).toBeCloseTo(2);
    expect(frame.scale.y).toBeCloseTo(2.5);
    expect(frame.scale.z).toBeCloseTo(1.5);
    expect(Number.isNaN(frame.scale.y)).toBe(false);
    expect(Number.isNaN(frame.scale.z)).toBe(false);

    engine.updateField('width', 6);
    expect(frame.scale.x).toBeCloseTo(3);
    expect(frame.scale.y).toBeCloseTo(2.5);
    expect(frame.scale.z).toBeCloseTo(1.5);
  });
});
