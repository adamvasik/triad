import { BindingEngine, MockScene } from '../engine';
import { Config } from '../types';

describe('BindingEngine: reflowLayout action', () => {
    it('should reposition nodes in a linear layout', () => {
        const config: Config = {
            meta: { id: 'test', name: 'Test', version: '1.0' },
            assets: [],
            fields: [
                { id: 'width', type: 'dimension', axes: ['x'], label: 'Width', default: 3, min: 2, max: 5 },
            ],
            bindings: [
                {
                    fieldId: 'width',
                    actions: [
                        {
                            type: 'reflowLayout',
                            target: ['node1', 'node2', 'node3'],
                            layoutMode: 'linear',
                            spacing: 1.0,
                        },
                    ],
                },
            ],
        };

        const scene = new MockScene(['node1', 'node2', 'node3']);
        scene.nodes['node1'].position = [10, 20, 30];
        scene.nodes['node2'].position = [40, 50, 60];
        scene.nodes['node3'].position = [70, 80, 90];

        const engine = new BindingEngine(config, scene);

        engine.updateField('width', 5);

        expect(scene.nodes['node1'].position[0]).toBeCloseTo(-1.0);
        expect(scene.nodes['node2'].position[0]).toBeCloseTo(0.0);
        expect(scene.nodes['node3'].position[0]).toBeCloseTo(1.0);
    });

    it('should reposition nodes in a corners layout', () => {
        const config: Config = {
            meta: { id: 'test', name: 'Test', version: '1.0' },
            assets: [],
            fields: [
                { id: 'width', type: 'dimension', axes: ['x'], label: 'Width', default: 3, min: 2, max: 5 },
            ],
            bindings: [
                {
                    fieldId: 'width',
                    actions: [
                        {
                            type: 'reflowLayout',
                            target: ['node1', 'node2', 'node3', 'node4'],
                            layoutMode: 'corners',
                            footprintExpr: { x: { var: 'fields.width' }, z: 4 },
                        },
                    ],
                },
            ],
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
            meta: { id: 'test', name: 'Test', version: '1.0' },
            assets: [],
            fields: [
                { id: 'width', type: 'dimension', axes: ['x'], label: 'Width', default: 3, min: 2, max: 5 },
            ],
            bindings: [
                {
                    fieldId: 'width',
                    actions: [
                        {
                            type: 'reflowLayout',
                            target: ['node1', 'node2', 'node3', 'node4'],
                            layoutMode: 'grid',
                            footprintExpr: { x: 4, z: 4 },
                            spacing: 2,
                        },
                    ],
                },
            ],
        };

        const scene = new MockScene(['node1', 'node2', 'node3', 'node4']);
        const engine = new BindingEngine(config, scene);

        engine.updateField('width', 5);

        expect(scene.nodes['node1'].position[0]).toBeCloseTo(-1);
        expect(scene.nodes['node1'].position[2]).toBeCloseTo(-1);
        expect(scene.nodes['node2'].position[0]).toBeCloseTo(1);
        expect(scene.nodes['node2'].position[2]).toBeCloseTo(-1);
        expect(scene.nodes['node3'].position[0]).toBeCloseTo(-1);
        expect(scene.nodes['node3'].position[2]).toBeCloseTo(1);
        expect(scene.nodes['node4'].position[0]).toBeCloseTo(1);
        expect(scene.nodes['node4'].position[2]).toBeCloseTo(1);
    });
});
