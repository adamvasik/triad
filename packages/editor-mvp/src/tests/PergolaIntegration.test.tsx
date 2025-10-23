import { BindingEngine, Config, MockScene } from '@triad/config';

export const pergolaConfig: Config = {
    meta: { id: 'pergola_v3', name: 'Bioclimatic Pergola', version: '3.0' },
    assets: [
        {
            id: 'pergola_base',
            type: 'glb',
            url: 'https://cdn/.../pergola_v3.glb',
            unit: 'm',
            scaleReference: { width: 3.0, height: 2.5, depth: 3.0 },
            namedNodes: {
                frame_root: 'Pergola_Root',
                beam_module: 'Beam_Segment',
                beam_container: 'Beams',
                roof_panel: 'Roof_Panel',
                pillar_proto: 'Pillar_Proto',
                anchor_left: 'AnchorLeft',
                anchor_right: 'AnchorRight',
                anchor_center: 'AnchorCenter'
            },
            anchors: {
                anchor_left: { node: 'AnchorLeft', pivot: [-1.5, 0, 0] },
                anchor_right: { node: 'AnchorRight', pivot: [1.5, 0, 0] }
            },
            moduleMetadata: [
                { id: 'beam_seg', length: 0.25, authorPivot: [0, 0, 0] }
            ]
        }
    ],
    fields: [
        { id: 'width', type: 'dimension', label: 'Width (m)', default: 3.0, min: 2.0, max: 8.0, unit: 'm', axes: ['x'] },
        { id: 'height', type: 'dimension', label: 'Height (m)', default: 2.5, min: 2.0, max: 4.0, unit: 'm', axes: ['y'] },
        { id: 'depth', type: 'dimension', label: 'Depth (m)', default: 3.0, min: 2.0, max: 8.0, unit: 'm', axes: ['z'] },
        { id: 'frameColor', type: 'color', label: 'Frame Color', default: '#444444' },
        { id: 'roofType', type: 'enum', label: 'Roof Type', options: ['glass', 'textile'], default: 'glass' }
    ],
    bindings: [
        {
            fieldId: 'width',
            stages: [
                {
                    name: 'scale',
                    actions: [
                        {
                            type: 'scaleByDimension',
                            target: ['frame_root'],
                            baseAssetId: 'pergola_base',
                            axes: ['x'],
                            anchor: 'anchor_center'
                        }
                    ]
                },
                {
                    name: 'layout',
                    actions: [
                        {
                            type: 'repeatModule',
                            prefabId: 'beam_seg',
                            targetContainer: 'beam_container',
                            axis: 'x',
                            mode: 'fit',
                            moduleLength: 0.25,
                            countExpr: { "/": [{ "var": "fields.width" }, 0.25] },
                            resultKey: 'derived.beamCount'
                        },
                        {
                            type: 'reflowLayout',
                            target: ['pillar_proto'],
                            layoutMode: 'corners',
                            footprintExpr: {
                                x: { "var": 'fields.width' },
                                z: { "var": 'fields.depth' }
                            }
                        }
                    ]
                },
                {
                    name: 'finalize',
                    actions: [
                        {
                            type: 'stretchGeometry',
                            target: ['roof_panel'],
                            axis: 'x',
                            scaleExpr: {
                                '/': [{ "var": 'fields.width' }, 3.0]
                            }
                        }
                    ]
                }
            ]
        },
        {
            fieldId: 'roofType',
            stages: [
                {
                    name: 'pre',
                    actions: [
                        {
                            type: 'setVisibility',
                            target: ['roof_panel'],
                            value: { "==": [{ "var": 'fields.roofType' }, 'glass'] }
                        }
                    ]
                }
            ]
        },
        {
            fieldId: 'frameColor',
            stages: [
                {
                    name: 'finalize',
                    actions: [
                        {
                            type: 'setColor',
                            target: ['frame_root'],
                            color: { "var": 'fields.frameColor' }
                        }
                    ]
                }
            ]
        }
    ]
};

describe('Pergola Integration Test', () => {
    it('should correctly apply transformations to the pergola model', () => {
        const nodeIds = ['frame_root', 'beam_container', 'roof_panel', 'pillar_proto', 'beam_seg'];
        const mockScene = new MockScene(nodeIds, pergolaConfig.assets);
        const engine = new BindingEngine(pergolaConfig, mockScene);

        engine.updateField('width', 5.0);

        expect(mockScene.nodes['frame_root'].scale[0]).toBeCloseTo(5.0 / 3.0);
        expect(engine.derived['derived.beamCount']).toBe(20);
        expect(mockScene.nodes['roof_panel'].scale[0]).toBeCloseTo(5.0 / 3.0);
        
        engine.updateField('roofType', 'textile');
        expect(mockScene.nodes['roof_panel'].visible).toBe(false);
        
        engine.updateField('frameColor', '#ff0000');
        expect(mockScene.nodes['frame_root'].color).toBe('#ff0000');
    });
});
