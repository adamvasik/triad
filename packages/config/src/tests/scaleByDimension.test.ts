import { BindingEngine, MockScene } from '../engine';
import { Config } from '../types';

describe('BindingEngine: scaleByDimension', () => {
  it('should scale a node based on a dimension field value', () => {
    const config: Config = {
      meta: { id: 'test-scale', name: 'Test Scale Config', version: '1.0' },
      assets: [
        {
          id: 'pergola_base',
          type: 'glb',
          url: 'https://example.com/pergola.glb',
          metadata: {
            scaleReference: { width: 3, height: 2.5, depth: 3 },
          },
        },
      ],
      fields: [
        {
          id: 'width',
          type: 'dimension',
          label: 'Width',
          axes: ['x'],
          default: 3,
        },
      ],
      bindings: [
        {
          fieldId: 'width',
          actions: [
            {
              type: 'scaleByDimension',
              target: ['frame'],
              baseAssetId: 'pergola_base',
              axes: ['x'],
            },
          ],
        },
      ],
    };

    const scene = new MockScene(['frame'], config.assets);
    const engine = new BindingEngine(config, scene);

    // Initial state check (optional, but good practice)
    // The engine initializes field to default, but doesn't run bindings until updateField is called.
    engine.updateField('width', 3);
    expect(scene.nodes['frame'].scale).toEqual([1, 1, 1]);

    // Act: Update the field, which should trigger the binding
    engine.updateField('width', 5);

    // Assert: Check if the node was scaled correctly
    expect(scene.nodes['frame'].scale[0]).toBeCloseTo(5 / 3); // 1.6667
    expect(scene.nodes['frame'].scale[1]).toBe(1);
    expect(scene.nodes['frame'].scale[2]).toBe(1);

    // Act: Update again to a smaller value
    engine.updateField('width', 2);

    // Assert
    expect(scene.nodes['frame'].scale[0]).toBeCloseTo(2 / 3); // 0.6667
    expect(scene.nodes['frame'].scale[1]).toBe(1);
    expect(scene.nodes['frame'].scale[2]).toBe(1);
  });
});