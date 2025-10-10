import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EditorApp from '../pages/EditorApp';

// Mock the 3D preview to avoid WebGL errors in JSDOM
jest.mock('../components/Preview3D', () => ({
    Preview3D: () => <div data-testid="preview-3d">Mock Preview</div>,
}));

describe('EditorApp Integration Test', () => {
    it('should allow a user to create a full configurator from scratch', async () => {
        const user = userEvent.setup();
        render(<EditorApp />);

        // 1. Add a color field
        await user.click(screen.getByRole('button', { name: /Add Field/i }));

        // Verify the new field appears in the sidebar
        const fieldItem = await screen.findByText(/New Field \(color\)/);
        expect(fieldItem).toBeInTheDocument();
        
        // 2. Select the new field to edit it
        await user.click(fieldItem);
        
        // Change the field's label
        const labelInput = screen.getByLabelText('Label:');
        await user.clear(labelInput);
        await user.type(labelInput, 'Body Color');
        expect(labelInput).toHaveValue('Body Color');

        // 3. Add a binding
        await user.click(screen.getByRole('button', { name: /Add Binding/i }));
        
        // Verify the new binding appears in the sidebar
        const bindingItem = await screen.findByText(/Binding for:/);
        expect(bindingItem).toBeInTheDocument();

        // 4. Select the binding to edit it
        await user.click(bindingItem);

        // Change the binding's target
        const targetInput = screen.getByLabelText('Target Node(s) (comma-separated):');
        await user.clear(targetInput);
        await user.type(targetInput, 'car_body');
        expect(targetInput).toHaveValue('car_body');

        // 5. Interact with the live controls
        const liveColorInput = screen.getByLabelText('Body Color');
        // Note: For color inputs, userEvent.type is not suitable.
        // fireEvent.input is the recommended way to simulate changing a color picker's value.
        fireEvent.input(liveColorInput, { target: { value: '#00ff00' } });

        // This just verifies the control's value changed.
        // The actual 3D update is mocked.
        expect(liveColorInput).toHaveValue('#00ff00');
    });
});