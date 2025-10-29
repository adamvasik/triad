import { BindingEngine, Config, MockScene } from '../engine';

describe('BindingEngine: moveWithAnchor', () => {
    it('should move a node based on the positions of two anchors', () => {
        const config: Config = {
            meta: { id: 'test', name: 'test', version: '1.0' },
            assets: [
                {
                    id: 'base',
                    type: 'gltf',
                    url: '',
                    anchors: {
                        bottom: { node: 'bottom_node', pivot: [0, 0, 0] }
                    }
                },
                {
                    id: 'top',
                    type: 'gltf',
                    url: '',
                    anchors: {
                        top: { node: 'top_node', pivot: [0, 2.5, 0] }
                    }
                }
            ],
            fields: [],
            bindings: [
                {
                    fieldId: 'height',
                    stages: [
                        {
                            name: 'layout',
                            actions: [
                                {
                                    type: 'moveWithAnchor',
                                    target: ['roof'],
                                    fromAnchor: 'base.bottom',
                                    toAnchor: 'top.top'
                                }
                            ]
                        }
                    ]
                }
            ]
        };
        const scene = new MockScene(['roof'], config.assets);
        const engine = new BindingEngine(config, scene);

        engine.updateField('height', 2.5);

        // delta = to - from = (0, 2.5, 0) - (0, 0, 0) = (0, 2.5, 0)
        expect(scene.nodes['roof'].position[0]).toBe(0);
        expect(scene.nodes['roof'].position[1]).toBe(2.5);
        expect(scene.nodes['roof'].position[2]).toBe(0);
    });

    it('should move a node with an additional offset', () => {
        const config: Config = {
            meta: { id: 'test', name: 'test', version: '1.0' },
            assets: [
                {
                    id: 'start_asset',
                    type: 'gltf',
                    url: '',
                    anchors: {
                        start_point: { node: 'start_node', pivot: [1, 1, 1] }
                    }
                },
                {
                    id: 'end_asset',
                    type: 'gltf',
                    url: '',
                    anchors: {
                        end_point: { node: 'end_node', pivot: [5, 5, 5] }
                    }
                }
            ],
            fields: [
                { id: 'offset_x', type: 'scalar', default: 0, label: 'Offset X' },
                { id: 'offset_y', type: 'scalar', default: 1, label: 'Offset Y' },
                { id: 'offset_z', type: 'scalar', default: 1, label: 'Offset Z' }
            ],
            bindings: [
                {
                    fieldId: 'offset_y',
                    stages: [
                        {
                            name: 'layout',
                            actions: [
                                {
                                    type: 'moveWithAnchor',
                                    target: ['movable_object'],
                                    fromAnchor: 'start_asset.start_point',
                                    toAnchor: 'end_asset.end_point',
                                    offset: [
                                        { "var": "fields.offset_x" },
                                        { "var": "fields.offset_y" },
                                        { "var": "fields.offset_z" }
                                    ]
                                }
                            ]
                        }
                    ]
                }
            ]
        };
        const scene = new MockScene(['movable_object'], config.assets);
        const engine = new BindingEngine(config, scene);

        engine.updateField('offset_y', 1);

        // delta = ((5-1), (5-1), (5-1)) + (0, 1, 1)
        // delta = (4, 4, 4) + (0, 1, 1) = (4, 5, 5)
        expect(scene.nodes['movable_object'].position).toEqual([4, 5, 5]);
    });
});
