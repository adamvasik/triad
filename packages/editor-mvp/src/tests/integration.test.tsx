import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import EditorApp from '../pages/EditorApp';
import { pergolaConfig } from './PergolaIntegration.test';

describe('EditorApp Integration Test', () => {
    it('should load the pergola config and populate named nodes', async () => {
        render(<EditorApp initialConfig={pergolaConfig} />);

        // Verify that the live controls for the pergola config are rendered
        expect(screen.getByLabelText('Width (m)')).toBeInTheDocument();
        expect(screen.getByLabelText('Height (m)')).toBeInTheDocument();
        expect(screen.getByLabelText('Depth (m)')).toBeInTheDocument();
    });
});
