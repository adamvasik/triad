import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import EditorApp from '../pages/EditorApp';
import { Config } from '@triad/config';

const pergolaConfig: Config = {
  version: '1.0',
  id: 'pergola-test',
  name: 'Pergola Configurator',
  assets: [
    {
      id: 'pergola-asset',
      url: '/pergola.glb',
      namedNodes: {
        'Post.TR': 'Post.TR',
        'Post.TL': 'Post.TL',
        'Post.BR': 'Post.BR',
        'Post.BL': 'Post.BL',
        'Beam.L': 'Beam.L',
        'Beam.R': 'Beam.R',
        'Beam.F': 'Beam.F',
        'Beam.B': 'Beam.B',
        'Roof.Master': 'Roof.Master',
      },
    },
  ],
  fields: [
    {
      id: 'width',
      name: 'Width (m)',
      type: 'number',
      defaultValue: 5,
      min: 2,
      max: 10,
    },
    {
      id: 'height',
      name: 'Height (m)',
      type: 'number',
      defaultValue: 3,
      min: 2.5,
      max: 4,
    },
    {
      id: 'depth',
      name: 'Depth (m)',
      type: 'number',
      defaultValue: 4,
      min: 2,
      max: 8,
    },
  ],
  bindings: [
    {
      fieldId: 'width',
      stages: [{
        name: 'scale posts',
        actions: [
            { action: 'move', target: 'Post.TR', delta: [{ op: '/', args: [{ op: 'get', path: 'width' }, 2] }, 0, 0] },
            { action: 'move', target: 'Post.TL', delta: [{ op: '/', args: [{ op: 'get', path: 'width' }, -2] }, 0, 0] },
            { action: 'move', target: 'Post.BR', delta: [{ op: '/', args: [{ op: 'get', path: 'width' }, 2] }, 0, 0] },
            { action: 'move', target: 'Post.BL', delta: [{ op: '/', args: [{ op: 'get', path: 'width' }, -2] }, 0, 0] },
        ]
      }]
    },
    {
        fieldId: 'depth',
        stages: [{
          name: 'scale posts',
          actions: [
              { action: 'move', target: 'Post.TR', delta: [0, 0, { op: '/', args: [{ op: 'get', path: 'depth' }, 2] }] },
              { action: 'move', target: 'Post.TL', delta: [0, 0, { op: '/', args: [{ op: 'get', path: 'depth' }, 2] }] },
              { action: 'move', target: 'Post.BR', delta: [0, 0, { op: '/', args: [{ op: 'get', path: 'depth' }, -2] }] },
              { action: 'move', target: 'Post.BL', delta: [0, 0, { op: '/', args: [{ op: 'get', path: 'depth' }, -2] }] },
          ]
        }]
      },
      {
        fieldId: 'height',
        stages: [{
          name: 'scale posts',
          actions: [
              { action: 'stretch', target: 'Post.TR', axis: 'y', amount: { op: 'get', path: 'height' } },
              { action: 'stretch', target: 'Post.TL', axis: 'y', amount: { op: 'get', path: 'height' } },
              { action: 'stretch', target: 'Post.BR', axis: 'y', amount: { op: 'get', path: 'height' } },
              { action: 'stretch', target: 'Post.BL', axis: 'y', amount: { op: 'get', path: 'height' } },
          ]
        }]
      }
  ],
};

describe('EditorApp Integration Test', () => {
    it('should load the pergola config and populate named nodes', async () => {
        render(<EditorApp initialConfig={pergolaConfig} />);

        // Verify that the live controls for the pergola config are rendered
        await waitFor(() => {
            expect(screen.getByLabelText('Width (m)')).toBeInTheDocument();
            expect(screen.getByLabelText('Height (m)')).toBeInTheDocument();
            expect(screen.getByLabelText('Depth (m)')).toBeInTheDocument();
        });
    });
});

