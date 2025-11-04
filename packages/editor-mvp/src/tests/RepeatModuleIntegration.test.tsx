import React from 'react';
import { render, fireEvent, screen, act } from '@testing-library/react';
import EditorApp from '../pages/EditorApp';
import { Config, MockScene } from '@triad/config';

const pergolaRoofConfig: Config = {
    "meta": { "id": "pergola_v2", "name": "Pergola Roof", "version": "2.0" },
    "assets": [{ "id": "roof_seg", "type": "glb", "url": "roof_seg.glb", "unit": "m", "scaleReference": { "width": 1, "height": 1, "depth": 1 } }],
    "fields": [
        { "id": "height", "type": "dimension", "axes": ["y"], "label": "Height (m)", "default": 3, "min": 2, "max": 5 }
    ],
    "bindings": [
        {
            "fieldId": "height",
            "stages": [
                {
                    "name": "layout",
                    "actions": [
                        {
                            "type": "repeatModule",
                            "prefabId": "roof_seg",
                            "targetContainer": "roof_container",
                            "axis": "y",
                            "mode": "fit",
                            "moduleLength": 0.2,
                            "availableSpanExpr": { "var": "fields.height" },
                            "resultKey": "derived.scaleCount"
                        }
                    ]
                }
            ]
        }
    ]
};

describe('RepeatModuleIntegration', () => {
    it('should update instance count when height field is changed', async () => {
        const mockScene = new MockScene();
        
        render(
            <EditorApp
                initialConfig={pergolaRoofConfig}
                sceneAdapter={mockScene}
            />
        );

        // Find the slider for the 'height' field
        const heightSlider = screen.getByLabelText('Height (m)');
        
        await act(async () => {
            fireEvent.change(heightSlider, { target: { value: '5' } });
        });

        const instances = Object.values(mockScene.nodes).filter(node => node.id.startsWith('roof_seg'));
        expect(instances.length).toBe(25);
    });
});
