import { BindingEngine, MockScene } from '../engine';
import { Config } from '../types';

describe('BindingEngine: transform', () => {
  it('should apply translate, rotate, and scale transformations to a node', () => {
    const config: Config = {
      meta: { id: 'test-transform', name: 'Test Transform Config', version: '1.0' },
      assets: [],
      fields: [
        { id: 'x_translate', type: 'scalar', label: 'Translate X', default: 0 },
        { id: 'y_rotation', type: 'scalar', label: 'Rotate Y', default: 0 },
        { id: 'z_scale', type: 'scalar', label: 'Scale Z', default: 1 },
      ],
      bindings: [
        {
          fieldId: 'x_translate',
          actions: [
            {
              type: 'transform',
              target: ['transformed_node'],
              translate: [1, 0, 0], // Translates by [1, 0, 0]
            },
          ],
        },
        {
            fieldId: 'y_rotation',
            actions: [
              {
                type: 'transform',
                target: ['transformed_node'],
                rotate: [0, 45, 0], // Rotates by [0, 45, 0]
              },
            ],
          },
        {
            fieldId: 'z_scale',
            actions: [
                {
                    type: 'transform',
                    target: ['transformed_node'],
                    scale: [1, 1, 2], // Scales Z by 2
                },
            ],
        }
      ],
    };

    const scene = new MockScene(['transformed_node']);
    const engine = new BindingEngine(config, scene);

    // Initial state
    expect(scene.nodes['transformed_node'].position).toEqual([0, 0, 0]);
    expect(scene.nodes['transformed_node'].rotation).toEqual([0, 0, 0]);
    expect(scene.nodes['transformed_node'].scale).toEqual([1, 1, 1]);

    // Act: Trigger translation
    engine.updateField('x_translate', 5); // The value doesn't matter, just the trigger

    // Assert: Check translation
    expect(scene.nodes['transformed_node'].position).toEqual([1, 0, 0]);

    // Act: Trigger rotation
    engine.updateField('y_rotation', 90);

    // Assert: Check rotation (additive)
    expect(scene.nodes['transformed_node'].rotation).toEqual([0, 45, 0]);

    // Act: Trigger scale
    engine.updateField('z_scale', 2);

    // Assert: Check scale (multiplicative)
    expect(scene.nodes['transformed_node'].scale).toEqual([1, 1, 2]);
  });
});