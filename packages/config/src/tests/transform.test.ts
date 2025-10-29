import { BindingEngine, MockScene } from '../engine';
import { Config } from '../types';

describe('BindingEngine: transform', () => {
    it('should apply translate, rotate, and scale transformations to a node', () => {
        const config: Config = {
            meta: { id: 'test', name: 'test', version: '1.0' },
            fields: [
                { id: 'x_translation', type: 'scalar', default: 1, label: 'X Translation' },
                { id: 'y_rotation', type: 'scalar', default: 0, label: 'Y Rotation' },
                { id: 'z_scale', type: 'scalar', default: 1, label: 'Z Scale' }
            ],
            bindings: [
                {
                    fieldId: 'x_translation',
                    stages: [{
                        name: 'layout',
                        actions: [{
                            type: 'transform',
                            target: ['transformed_node'],
                            translate: [{ "var": 'fields.x_translation' }, 0, 0]
                        }]
                    }]
                },
                {
                    fieldId: 'y_rotation',
                    stages: [{
                        name: 'layout',
                        actions: [{
                            type: 'transform',
                            target: ['transformed_node'],
                            rotate: [0, { "var": 'fields.y_rotation' }, 0]
                        }]
                    }]
                },
                {
                    fieldId: 'z_scale',
                    stages: [{
                        name: 'scale',
                        actions: [{
                            type: 'transform',
                            target: ['transformed_node'],
                            scale: [1, 1, { "var": 'fields.z_scale' }]
                        }]
                    }]
                }
            ]
        };
        const scene = new MockScene(['transformed_node']);
        const engine = new BindingEngine(config, scene);

        // Assert: Check translation
        expect(scene.nodes['transformed_node'].position).toEqual([1, 0, 0]);

        // Act: Trigger rotation
        engine.updateField('y_rotation', 90);

        // Assert: Check rotation
        expect(scene.nodes['transformed_node'].position).toEqual([1, 0, 0]);
        expect(scene.nodes['transformed_node'].rotation).toEqual([0, 90, 0]);

        // Act: Trigger scaling
        engine.updateField('z_scale', 2);

        // Assert: Check scaling
        expect(scene.nodes['transformed_node'].position).toEqual([1, 0, 0]);
        expect(scene.nodes['transformed_node'].rotation).toEqual([0, 90, 0]);
        expect(scene.nodes['transformed_node'].scale).toEqual([1, 1, 2]);
    });
});
