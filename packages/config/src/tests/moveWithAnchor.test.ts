import { BindingEngine, MockScene } from '../engine';
import { Config } from '../types';

describe('BindingEngine: moveWithAnchor', () => {
  it('should move a node based on the positions of two anchors', () => {
    const config: Config = {
      meta: { id: 'test-move', name: 'Test Move Config', version: '1.0' },
      assets: [
        {
          id: 'asset1',
          type: 'glb',
          url: 'https://example.com/asset1.glb',
          anchors: {
            anchor_bottom: { node: 'AnchorBottom', pivot: [0, 0, 0] },
            anchor_top: { node: 'AnchorTop', pivot: [0, 2.5, 0] },
          },
        },
      ],
      fields: [
        {
          id: 'height',
          type: 'dimension',
          label: 'Height',
          axes: ['y'],
          default: 2.5,
        },
      ],
      bindings: [
        {
          fieldId: 'height',
          actions: [
            {
              type: 'moveWithAnchor',
              target: ['roof'],
              fromAnchor: 'anchor_bottom',
              toAnchor: 'anchor_top',
            },
          ],
        },
      ],
    };

    const scene = new MockScene(['roof'], config.assets);
    const engine = new BindingEngine(config, scene);

    // Initial position is (0,0,0)
    expect(scene.nodes['roof'].position).toEqual([0, 0, 0]);

    // Act: Update the field, which should trigger the binding
    // The value of the field doesn't directly affect this action, but updating it triggers the binding.
    engine.updateField('height', 4);

    // Assert: Check if the node was moved correctly
    // delta = to - from = (0, 2.5, 0) - (0, 0, 0) = (0, 2.5, 0)
    expect(scene.nodes['roof'].position[0]).toBe(0);
    expect(scene.nodes['roof'].position[1]).toBe(2.5);
    expect(scene.nodes['roof'].position[2]).toBe(0);
  });

  it('should move a node with an additional offset', () => {
    const config: Config = {
        meta: { id: 'test-move-offset', name: 'Test Move Offset Config', version: '1.0' },
        assets: [
            {
                id: 'asset1',
                type: 'glb',
                url: 'https://example.com/asset1.glb',
                anchors: {
                    start: { node: 'StartNode', pivot: [1, 1, 1] },
                    end: { node: 'EndNode', pivot: [5, 5, 5] },
                },
            },
        ],
        fields: [
            { id: 'trigger', type: 'boolean', label: 'Trigger', default: false },
        ],
        bindings: [
            {
                fieldId: 'trigger',
                actions: [
                    {
                        type: 'moveWithAnchor',
                        target: ['movable_object'],
                        fromAnchor: 'start',
                        toAnchor: 'end',
                        offset: [0, { '+': [1, 0] }, 1] // Evaluates to [0, 1, 1]
                    },
                ],
            },
        ],
    };

    const scene = new MockScene(['movable_object'], config.assets);
    const engine = new BindingEngine(config, scene);

    // Act
    engine.updateField('trigger', true);

    // Assert
    // delta = (end - start) + offset
    // delta = ((5-1), (5-1), (5-1)) + (0, 1, 1)
    // delta = (4, 4, 4) + (0, 1, 1) = (4, 5, 5)
    expect(scene.nodes['movable_object'].position).toEqual([4, 5, 5]);
  });
});