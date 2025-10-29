import { BindingEngine, Config, MockScene } from '../engine';

describe('BindingEngine: reflowLayout action', () => {

    it('should reposition nodes in a linear layout', () => {
        const config: Config = {
            meta: { id: 'test', name: 'test', version: '1.0' },
            fields: [
                { id: 'width', type: 'scalar', default: 5, label: 'Width' },
                { id: 'spacing', type: 'scalar', default: 2, label: 'Spacing' }
            ],
            bindings: [
                {
                    fieldId: 'width',
                    stages: [{
                        name: 'layout',
                        actions: [{
                            type: 'reflowLayout',
                            target: ['node1', 'node2', 'node3'],
                            layoutMode: 'linear',
                            spacing: { "var": 'fields.spacing' }
                        }]
                    }]
                }
            ]
        };
        const scene = new MockScene(['node1', 'node2', 'node3']);
        const engine = new BindingEngine(config, scene);

        engine.updateField('spacing', 2);

        expect(scene.nodes['node1'].position[0]).toBeCloseTo(-2.0);
        expect(scene.nodes['node2'].position[0]).toBeCloseTo(0.0);
        expect(scene.nodes['node3'].position[0]).toBeCloseTo(2.0);
    });

    it('should reposition nodes in a corners layout', () => {
        const config: Config = {
            meta: { id: 'test', name: 'test', version: '1.0' },
            fields: [
                { id: 'width', type: 'scalar', default: 6, label: 'Width' },
                { id: 'depth', type: 'scalar', default: 4, label: 'Depth' }
            ],
            bindings: [
                {
                    fieldId: 'width',
                    stages: [{
                        name: 'layout',
                        actions: [{
                            type: 'reflowLayout',
                            target: ['node1', 'node2', 'node3', 'node4'],
                            layoutMode: 'corners',
                            footprintExpr: {
                                x: { "var": 'fields.width' },
                                z: { "var": 'fields.depth' }
                            }
                        }]
                    }]
                }
            ]
        };
        const scene = new MockScene(['node1', 'node2', 'node3', 'node4']);
        const engine = new BindingEngine(config, scene);

        engine.updateField('width', 6);

        expect(scene.nodes['node1'].position[0]).toBeCloseTo(-3.0);
        expect(scene.nodes['node1'].position[2]).toBeCloseTo(-2.0);
        expect(scene.nodes['node2'].position[0]).toBeCloseTo(3.0);
        expect(scene.nodes['node2'].position[2]).toBeCloseTo(-2.0);
        expect(scene.nodes['node3'].position[0]).toBeCloseTo(-3.0);
        expect(scene.nodes['node3'].position[2]).toBeCloseTo(2.0);
        expect(scene.nodes['node4'].position[0]).toBeCloseTo(3.0);
        expect(scene.nodes['node4'].position[2]).toBeCloseTo(2.0);
    });

    it('should reposition nodes in a grid layout', () => {
        const config: Config = {
            meta: { id: 'test', name: 'test', version: '1.0' },
            fields: [
                { id: 'width', type: 'scalar', default: 5, label: 'Width' },
                { id: 'depth', type: 'scalar', default: 5, label: 'Depth' }
            ],
            bindings: [
                {
                    fieldId: 'width',
                    stages: [{
                        name: 'layout',
                        actions: [{
                            type: 'reflowLayout',
                            target: ['node1', 'node2', 'node3', 'node4'],
                            layoutMode: 'grid',
                            spacing: 2,
                            footprintExpr: {
                                x: { "var": 'fields.width' },
                                z: { "var": 'fields.depth' }
                            }
                        }]
                    }]
                }
            ]
        };
        const scene = new MockScene(['node1', 'node2', 'node3', 'node4']);
        const engine = new BindingEngine(config, scene);

        engine.updateField('width', 5);

        expect(scene.nodes['node1'].position[0]).toBeCloseTo(-1.5);
        expect(scene.nodes['node1'].position[2]).toBeCloseTo(-1.5);
        expect(scene.nodes['node2'].position[0]).toBeCloseTo(0.5);
        expect(scene.nodes['node2'].position[2]).toBeCloseTo(-1.5);
        expect(scene.nodes['node3'].position[0]).toBeCloseTo(-1.5);
        expect(scene.nodes['node3'].position[2]).toBeCloseTo(0.5);
        expect(scene.nodes['node4'].position[0]).toBeCloseTo(0.5);
        expect(scene.nodes['node4'].position[2]).toBeCloseTo(0.5);
    });
});

