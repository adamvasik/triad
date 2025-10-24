import { BindingEngine, MockScene } from '../engine';
import { Config } from '../types';

describe('Pergola Configuration', () => {
  it('should apply transformations correctly when dimensions change', () => {
    const pergolaConfig: Config = {
      meta: {
        id: 'pergola_v1',
        name: 'Pergola',
        version: '1.0',
      },
      assets: [
        {
          id: 'pergola',
          type: 'gltf',
          url: '',
          unit: 'm',
          scaleReference: { width: 2, height: 2.5, depth: 3 },
          namedNodes: {
            pergola: 'pergola',
            beamX1: 'beamX1',
            beamX2: 'beamX2',
            beamY1: 'beamY1',
            beamY2: 'beamY2',
            pillar1: 'pillar1',
            pillar2: 'pillar2',
            pillar3: 'pillar3',
            pillar4: 'pillar4',
            roofScale: 'roofScale',
          },
        },
      ],
      fields: [
        { id: 'dimensions_x', type: 'scalar', label: 'Width', default: 2 },
        { id: 'dimensions_y', type: 'scalar', label: 'Height', default: 2.5 },
        { id: 'dimensions_z', type: 'scalar', label: 'Depth', default: 3 },
      ],
      bindings: [
        // Pillar Positioning and Scaling
        {
            "fieldId": "dimensions_x",
            "stages": [{
                "name": "layout",
                "actions": [
                    {
                        "type": "transform",
                        "target": ["pillar1", "pillar3"],
                        "translate": { "vec3": [["-", ["/", ["var", "fields.dimensions_x"], 2], 0.25], 0, 0] }
                    },
                    {
                        "type": "transform",
                        "target": ["pillar2", "pillar4"],
                        "translate": { "vec3": [["+", ["/", ["var", "fields.dimensions_x"], 2], 0.25], 0, 0] }
                    }
                ]
            }]
        },
        {
            "fieldId": "dimensions_z",
            "stages": [{
                "name": "layout",
                "actions": [
                    {
                        "type": "transform",
                        "target": ["pillar1", "pillar2"],
                        "translate": { "vec3": [0, 0, ["-", ["/", ["var", "fields.dimensions_z"], 2], 0.25]] }
                    },
                    {
                        "type": "transform",
                        "target": ["pillar3", "pillar4"],
                        "translate": { "vec3": [0, 0, ["+", ["/", ["var", "fields.dimensions_z"], 2], 0.25]] }
                    }
                ]
            }]
        },
        {
          fieldId: 'dimensions_y',
          stages: [{ name: 'scale', actions: [
            { type: 'scaleByDimension', target: ['pillar1', 'pillar2', 'pillar3', 'pillar4'], axes: ['y'], baseAssetId: 'pergola' },
          ] }],
        },
        // Beam Positioning and Scaling
        {
            "fieldId": "dimensions_y",
            "stages": [{
                "name": "layout",
                "actions": [
                    { "type": "transform", "target": ["beamX1", "beamX2", "beamY1", "beamY2"], "translate": { "var": "fields.dimensions_y" } }
                ]
            }]
        },
        {
            "fieldId": "dimensions_z",
            "stages": [{
                "name": "layout",
                "actions": [
                    { "type": "transform", "target": ["beamX1"], "translate": ["-", ["/", ["var", "fields.dimensions_z"], 2], 0.1] },
                    { "type": "transform", "target": ["beamX2"], "translate": ["+", ["/", ["var", "fields.dimensions_z"], 2], 0.1] }
                ]
            }]
        },
        {
            "fieldId": "dimensions_x",
            "stages": [{
                "name": "scale",
                "actions": [
                    { "type": "scaleByDimension", "target": ["beamX1", "beamX2"], "axes": ["x"], "baseAssetId": "pergola" }
                ]
            }]
        },
        {
            "fieldId": "dimensions_x",
            "stages": [{
                "name": "layout",
                "actions": [
                    { "type": "transform", "target": ["beamY1"], "translate": ["-", ["/", ["var", "fields.dimensions_x"], 2], 0.1] },
                    { "type": "transform", "target": ["beamY2"], "translate": ["+", ["/", ["var", "fields.dimensions_x"], 2], 0.1] }
                ]
            }]
        },
        {
            "fieldId": "dimensions_z",
            "stages": [{
                "name": "scale",
                "actions": [
                    { "type": "scaleByDimension", "target": ["beamY1", "beamY2"], "axes": ["z"], "baseAssetId": "pergola" }
                ]
            }]
        },
        // Roof Positioning and Scaling
        {
            "fieldId": "dimensions_y",
            "stages": [{
                "name": "layout",
                "actions": [
                    { "type": "transform", "target": ["roofScale"], "translate": ["+", { "var": "fields.dimensions_y" }, 0.1] }
                ]
            }]
        },
        {
          fieldId: 'dimensions_z',
          stages: [{ name: 'scale', actions: [
            { type: 'scaleByDimension', target: ['roofScale'], axes: ['z'], baseAssetId: 'pergola' },
          ] }],
        },
        // Roof Repeating Module
        {
          fieldId: 'dimensions_x',
          stages: [{ name: 'layout', actions: [
            { type: 'repeatModule', prefabId: 'roofScale', targetContainer: 'pergola', axis: 'x', mode: 'fit', moduleLength: 0.2 },
          ] }],
        },
      ],
    };

    const scene = new MockScene(
        Object.keys(pergolaConfig.assets[0].namedNodes || {}),
        pergolaConfig.assets
    );

    const engine = new BindingEngine(pergolaConfig, scene);

    engine.updateField('dimensions_x', 4);
    engine.updateField('dimensions_y', 3);
    engine.updateField('dimensions_z', 5);

    // Assertions
    // Pillars
    expect(scene.nodes['pillar1'].position).toEqual([-1.75, 0, -2.25]);
    expect(scene.nodes['pillar2'].position).toEqual([1.75, 0, -2.25]);
    expect(scene.nodes['pillar3'].position).toEqual([-1.75, 0, 2.25]);
    expect(scene.nodes['pillar4'].position).toEqual([1.75, 0, 2.25]);
    expect(scene.nodes['pillar1'].scale).toEqual([1, 1.2, 1]);

    // Beams
    expect(scene.nodes['beamX1'].position).toEqual([0, 3, -2.4]);
    expect(scene.nodes['beamX2'].position).toEqual([0, 3, 2.4]);
    expect(scene.nodes['beamY1'].position).toEqual([-1.9, 3, 0]);
    expect(scene.nodes['beamY2'].position).toEqual([1.9, 3, 0]);
    expect(scene.nodes['beamX1'].scale).toEqual([2, 1.05, 1.01]);
    expect(scene.nodes['beamY1'].scale).toEqual([1.01, 1.05, 1.6666666666666667]);

    // Roof
    expect(scene.nodes['roofScale'].position).toEqual([0, 3.1, 0]);
    expect(scene.nodes['roofScale'].scale).toEqual([1, 1, 1.6666666666666667]);
    
    // Check roof instances
    const roofInstances = Object.values(scene.nodes).filter(node => node.id.startsWith('roofScale_'));
    expect(roofInstances.length).toBe(20); 
    // Example check for the first and last instance position
    expect(roofInstances[0].position[0]).toBeCloseTo(-1.9);
    expect(roofInstances[19].position[0]).toBeCloseTo(1.9);
  });
});
