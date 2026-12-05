import { BindingEngine, MockScene } from '../engine';
import { Config } from '../types';

describe('BindingEngine: scaleByDimension', () => {
  it('scales target nodes proportionally and does not square untouched axes across bindings', () => {
    const config: Config = {
      meta: { id: 'scale_test', name: 'Scale Test', version: '1.0' },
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
        { id: 'height', type: 'dimension', label: 'Height', default: 6, axes: ['y'] },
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
        {
          fieldId: 'height',
          stages: [
            {
              name: 'scale',
              actions: [
                {
                  type: 'scaleByDimension',
                  target: ['frame'],
                  baseAssetId: 'base',
                  axes: ['y'],
                },
              ],
            },
          ],
        },
      ],
    };

    const scene = new MockScene(['frame'], config.assets);
    const engine = new BindingEngine(config, scene);

    expect(scene.nodes['frame'].scale).toEqual([2, 3, 1]);

    engine.updateField('width', 8);
    expect(scene.nodes['frame'].scale).toEqual([4, 3, 1]);
  });

  it('preserves untouched y/z axes when scene.getNode returns a Three.js Vector3-like scale object', () => {
    const config: Config = {
      meta: { id: 'vec3_test', name: 'Vec3 Test', version: '1.0' },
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

    const scaleNodeMock = jest.fn();
    const threeLikeScene: any = {
      reset: jest.fn(),
      getAssetMetadata: () => config.assets[0],
      getAnchorPosition: () => [0, 0, 0],
      getNode: () => ({ scale: { x: 1, y: 2.5, z: 1.5 } }),
      scaleNode: scaleNodeMock,
      setVisibility: jest.fn(),
      setColor: jest.fn(),
      transformNode: jest.fn(),
      stretchNode: jest.fn(),
      moveNode: jest.fn(),
      spawnInstances: jest.fn(() => []),
      updateInstancePosition: jest.fn(),
      clearInstances: jest.fn(),
      setNodePosition: jest.fn(),
      setParent: jest.fn(),
    };

    new BindingEngine(config, threeLikeScene);
    expect(scaleNodeMock).toHaveBeenCalledWith('frame', [2, 2.5, 1.5], undefined);
  });
});
