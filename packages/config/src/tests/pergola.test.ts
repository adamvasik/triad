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
        {
            id: 'roofPrefab',
            type: 'gltf',
            url: '',
            unit: 'm',
            scaleReference: { width: 1, height: 1, depth: 1 },
            namedNodes: {},
        }
      ],
      fields: [
        { id: 'dimensions_x', type: 'scalar', label: 'Width', default: 2, axes: ['x'] },
        { id: 'dimensions_y', type: 'scalar', label: 'Height', default: 2.5, axes: ['y'] },
        { id: 'dimensions_z', type: 'scalar', label: 'Depth', default: 3, axes: ['z'] },
        { id: 'pillar_width_x', type: 'scalar', label: 'Pillar Width X', default: 0.2 },
        { id: 'roof_scale_height', type: 'scalar', label: 'Roof Scale Height', default: 0.1 },
      ],
      bindings: [
        // Pillar Positioning
        {
            fieldId: 'dimensions_x',
            stages: [{
                name: 'layout',
                actions: [
                    {
                        type: 'transform',
                        target: ['pillar1', 'pillar3'],
                        translate: [
                            { "+": [{'/': [{var: 'fields.dimensions_x'}, -2]}, 0.1] },
                            0,
                            0
                        ]
                    },
                    {
                        type: 'transform',
                        target: ['pillar2', 'pillar4'],
                        translate: [
                            { "-": [{'/': [{var: 'fields.dimensions_x'}, 2]}, 0.1] },
                            0,
                            0
                        ]
                    }
                ]
            }]
        },
        {
            fieldId: 'dimensions_z',
            stages: [{
                name: 'layout',
                actions: [
                    {
                        type: 'transform',
                        target: ['pillar1', 'pillar2'],
                        translate: [
                            0,
                            0,
                            { "+": [{'/': [{var: 'fields.dimensions_z'}, -2]}, 0.1] }
                        ]
                    },
                    {
                        type: 'transform',
                        target: ['pillar3', 'pillar4'],
                        translate: [
                            0,
                            0,
                            { "-": [{'/': [{var: 'fields.dimensions_z'}, 2]}, 0.1] }
                        ]
                    }
                ]
            }]
        },
        {
          fieldId: 'dimensions_y',
          stages: [{
                name: 'scale',
                actions: [
            { type: 'scaleByDimension', target: ['pillar1', 'pillar2', 'pillar3', 'pillar4'], axes: ['y'], baseAssetId: 'pergola' },
          ]
            }]
        },
        // Beam Positioning
        {
            fieldId: 'dimensions_y',
            stages: [{
                name: 'layout',
                actions: [
                { type: 'transform', target: ['beamX1', 'beamX2', 'beamY1', 'beamY2'], translate: [0, {var: 'fields.dimensions_y'}, 0] }
            ]
            }]
        },
        {
            fieldId: 'dimensions_z',
            stages: [{
                name: 'layout',
                actions: [
                { type: 'transform', target: ['beamX1'], translate: [0, 0, {'+': [{'/': [{var: 'fields.dimensions_z'}, -2]}, 0.1]}] },
                { type: 'transform', target: ['beamX2'], translate: [0, 0, {'-': [{'/': [{var: 'fields.dimensions_z'}, 2]}, 0.1]}] }
            ]
            }]
        },
        {
            fieldId: 'dimensions_x',
            stages: [{
                name: 'layout',
                actions: [
                { type: 'transform', target: ['beamY1'], translate: [{'+': [{'/': [{var: 'fields.dimensions_x'}, -2]}, 0.1]}, 0, 0] },
                { type: 'transform', target: ['beamY2'], translate: [{'-': [{'/': [{var: 'fields.dimensions_x'}, 2]}, 0.1]}, 0, 0] }
            ]
            }]
        },
        // Beam Scaling
        {
            fieldId: 'dimensions_x',
            stages: [{
                name: 'scale',
                actions: [
                { type: 'scaleByDimension', target: ['beamX1', 'beamX2'], axes: ['x'], baseAssetId: 'pergola' }
            ]
            }]
        },
        {
            fieldId: 'dimensions_z',
            stages: [{
                name: 'scale',
                actions: [
                { type: 'scaleByDimension', target: ['beamY1', 'beamY2'], axes: ['z'], baseAssetId: 'pergola' }
            ]
            }]
        },
        // Roof
        {
            fieldId: 'dimensions_y',
            stages: [{
                name: 'layout',
                actions: [
                { type: 'transform', target: ['roofScale'], translate: [0, {'+': [{var: 'fields.dimensions_y'}, 0.1]}, 0] }
            ]
            }]
        },
        {
          fieldId: 'dimensions_z',
          stages: [{
                name: 'scale',
                actions: [
            { type: 'scaleByDimension', target: ['roofScale'], axes: ['z'], baseAssetId: 'pergola' },
          ]
            }]
        },
        {
          fieldId: 'dimensions_x',
          stages: [{
                name: 'layout',
                actions: [
            {
                type: 'repeatModule',
                prefabId: 'roofPrefab',
                axis: 'x',
                countExpr: {
                    "floor": {
                        "/": [
                            { "-": [{ "var": "fields.dimensions_x" }, { "var": "fields.pillar_width_x" }] },
                            { "+": [{ "var": "fields.roof_scale_height" }, { "var": "fields.pillar_width_x" }] }
                        ]
                    }
                }
            },
          ]
            }]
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

    // Pillar Assertions
    expect(scene.nodes['pillar1'].position[0]).toBeCloseTo(-1.9);
    expect(scene.nodes['pillar1'].position[2]).toBeCloseTo(-2.4);
    expect(scene.nodes['pillar2'].position[0]).toBeCloseTo(1.9);
    expect(scene.nodes['pillar2'].position[2]).toBeCloseTo(-2.4);
    expect(scene.nodes['pillar3'].position[0]).toBeCloseTo(-1.9);
    expect(scene.nodes['pillar3'].position[2]).toBeCloseTo(2.4);
    expect(scene.nodes['pillar4'].position[0]).toBeCloseTo(1.9);
    expect(scene.nodes['pillar4'].position[2]).toBeCloseTo(2.4);
    expect(scene.nodes['pillar1'].scale[1]).toBeCloseTo(1.2);
    expect(scene.nodes['pillar2'].scale[1]).toBeCloseTo(1.2);
    expect(scene.nodes['pillar3'].scale[1]).toBeCloseTo(1.2);
    expect(scene.nodes['pillar4'].scale[1]).toBeCloseTo(1.2);

    // Beam Assertions
    expect(scene.nodes['beamX1'].position[1]).toBeCloseTo(3);
    expect(scene.nodes['beamX1'].position[2]).toBeCloseTo(-2.4);
    expect(scene.nodes['beamX2'].position[1]).toBeCloseTo(3);
    expect(scene.nodes['beamX2'].position[2]).toBeCloseTo(2.4);
    expect(scene.nodes['beamY1'].position[0]).toBeCloseTo(-1.9);
    expect(scene.nodes['beamY1'].position[1]).toBeCloseTo(3);
    expect(scene.nodes['beamY2'].position[0]).toBeCloseTo(1.9);
    expect(scene.nodes['beamY2'].position[1]).toBeCloseTo(3);
    expect(scene.nodes['beamX1'].scale[0]).toBeCloseTo(2);
    expect(scene.nodes['beamY1'].scale[2]).toBeCloseTo(5/3);

    // Roof Assertions
    const roofInstances = Object.values(scene.nodes).filter(node => node.id.startsWith('roofPrefab_'));
    expect(roofInstances.length).toBe(12);
  });
});


