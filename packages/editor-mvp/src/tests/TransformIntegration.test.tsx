import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EditorApp from '../pages/EditorApp';
import { Config } from '@triad/config';

// Mock the Preview3D component to spy on its props
const mockFieldValues: Record<string, any> = {};
jest.mock('../components/Preview3D', () => ({
  Preview3D: (props: { fieldValues: Record<string, any> }) => {
    Object.assign(mockFieldValues, props.fieldValues);
    return <div data-testid="preview-3d">Mock Preview</div>;
  },
}));

const pergolaConfig: Config = {
    meta: { id: 'pergola_v1', name: 'Pergola', version: '1.0' },
    assets: [{
        id: 'pergola_base',
        type: 'glb',
        url: 'https://example.com/pergola.glb',
        unit: 'm',
        scaleReference: { width: 3, height: 2.5, depth: 3 },
        anchors: {
            'anchor_left': { node: 'AnchorLeft', pivot: [-1.5, 0, 0] },
            'anchor_right': { node: 'AnchorRight', pivot: [1.5, 0, 0] },
            'anchor_bottom': { node: 'AnchorBottom', pivot: [0, 0, 0] },
            'anchor_top': { node: 'AnchorTop', pivot: [0, 2.5, 0] }
        },
    }],
    fields: [
        { id: 'width', type: 'dimension', axes: ['x'], label: 'Width', default: 3, min: 2, max: 8 },
        { id: 'height', type: 'dimension', axes: ['y'], label: 'Height', default: 2.5, min: 2, max: 4 }
    ],
    bindings: [
        {
            fieldId: 'width', stages: [
                {
                    name: 'scale', actions: [
                        { type: 'scaleByDimension', target: ['frame'], baseAssetId: 'pergola_base', axes: ['x'] }
                    ]
                }
            ]
        },
        {
            fieldId: 'height', stages: [
                {
                    name: 'scale', actions: [
                        { type: 'scaleByDimension', target: ['pillars'], baseAssetId: 'pergola_base', axes: ['y'] },
                    ]
                },
                {
                    name: 'layout', actions: [
                        { type: 'moveWithAnchor', target: ['roof'], fromAnchor: 'anchor_bottom', toAnchor: 'anchor_top' }
                    ]
                }
            ]
        }
    ]
};


describe('EditorApp Transform Integration', () => {
  it('should update the scene via the binding engine when a dimension field is changed', async () => {
    const user = userEvent.setup();
    render(<EditorApp initialConfig={pergolaConfig} />);

    // Check initial values from the config
    expect(mockFieldValues['width']).toBe(3);
    expect(mockFieldValues['height']).toBe(2.5);

    // Get the sliders for the dimension fields
    const widthSlider = screen.getByLabelText('Width');
    const heightSlider = screen.getByLabelText('Height');

    expect(widthSlider).toBeInTheDocument();
    expect(heightSlider).toBeInTheDocument();

    // Act: Change the width slider
    fireEvent.change(widthSlider, { target: { value: '5' } });

    // Assert: The fieldValues prop passed to the mock preview should update
    expect(mockFieldValues['width']).toBe(5);

    // Act: Change the height slider
    fireEvent.change(heightSlider, { target: { value: '4' } });

    // Assert
    expect(mockFieldValues['height']).toBe(4);

    // This test confirms that the UI controls are correctly updating the
    // application state that is fed into the binding engine. The engine's
    // own unit tests are responsible for verifying the transformation logic.
  });
});