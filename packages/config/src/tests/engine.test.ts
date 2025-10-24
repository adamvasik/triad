import { BindingEngine, MockScene } from '../engine';
import { Config } from '../types';
import * as carConfig from './fixtures/car_config.json';

describe('BindingEngine', () => {
  let scene: MockScene;
  
  const simpleConfig: Config = {
    meta: { id: 'test', name: 'Test Config', version: '1.0' },
    assets: [],
    fields: [
      { id: 'visibility', type: 'boolean', label: 'Visible', default: true },
      { id: 'color', type: 'color', label: 'Color', default: '#ffffff' },
    ],
    bindings: [
      {
        fieldId: 'visibility',
        stages: [
          {
            name: 'finalize',
            actions: [
              { type: 'setVisibility', target: ['node1'], value: { var: 'fields.visibility' } },
            ],
          },
        ],
      },
      {
        fieldId: 'color',
        when: { '==': [{ "var": "fields.visibility" }, true] },
        stages: [
          {
            name: 'finalize',
            actions: [
              { type: 'setColor', target: ['node1'], color: { var: 'fields.color' } },
            ],
          },
        ],
      },
    ],
  };

  beforeEach(() => {
    scene = new MockScene(['node1', 'node2']);
  });

  it('should initialize field values with defaults from config', () => {
    const engine = new BindingEngine(simpleConfig, scene);
    expect(engine.fields.visibility).toBe(true);
    expect(engine.fields.color).toBe('#ffffff');
  });

  it('should execute a simple setVisibility binding', () => {
    const engine = new BindingEngine(simpleConfig, scene);
    engine.updateField('visibility', false);
    expect(scene.nodes['node1'].visible).toBe(false);
  });

  it('should execute a setColor binding with an expression', () => {
    const engine = new BindingEngine(simpleConfig, scene);
    engine.updateField('color', '#ff0000');
    expect(scene.nodes['node1'].color).toBe('#ff0000');
  });

  it('should respect a "when" condition and not execute actions', () => {
    const engine = new BindingEngine(simpleConfig, scene);
    // Set visibility to false first, so the 'when' condition on the color binding fails
    engine.updateField('visibility', false);
    // Now try to update the color
    engine.updateField('color', '#00ff00');
    // The color should NOT have changed because the 'when' condition was not met
    expect(scene.nodes['node1'].color).toBe('#ffffff');
  });

  it('should respect a "when" condition and execute actions when true', () => {
    const engine = new BindingEngine(simpleConfig, scene);
    // Ensure visibility is true
    engine.updateField('visibility', true);
    // Update the color
    engine.updateField('color', '#00ff00');
    // The color should change
    expect(scene.nodes['node1'].color).toBe('#00ff00');
  });

  describe('Integration Test with car_config.json', () => {
    it('should correctly apply bindings from a loaded JSON config', () => {
      // The type assertion is needed because JSON imports are not strongly typed
      const config = carConfig as Config;
      const carScene = new MockScene(['body', 'spoiler']);
      const engine = new BindingEngine(config, carScene);

      // 1. Test initial default values
      expect(engine.fields.color).toBe('#ffffff');
      expect(engine.fields.showSpoiler).toBe(false);
      
      // 2. Update color and check scene
      engine.updateField('color', '#00ff00');
      expect(carScene.nodes['body'].color).toBe('#00ff00');

      // 3. Update spoiler visibility and check scene
      engine.updateField('showSpoiler', true);
      expect(carScene.nodes['spoiler'].visible).toBe(true);

      // 4. Test conditional binding: when spoiler is hidden, its color is black
      engine.updateField('showSpoiler', false);
      expect(carScene.nodes['spoiler'].visible).toBe(false);
      expect(carScene.nodes['spoiler'].color).toBe('#000000');
    });
  });
});