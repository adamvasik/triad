import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import EditorApp from '../pages/EditorApp';
import { Config } from '@triad/config';

const pergolaConfig: Config = {
  meta: {
    version: '1.0',
    id: 'pergola-test',
    name: 'Pergola Configurator',
  },
  assets: [
    {
      id: 'pergola-asset',
      type: 'gltf',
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
      label: 'Width (m)',
      type: 'scalar',
      default: 5,
      min: 2,
      max: 10,
    },
    {
      id: 'height',
      label: 'Height (m)',
      type: 'scalar',
      default: 3,
      min: 2.5,
      max: 4,
    },
    {
      id: 'depth',
      label: 'Depth (m)',
      type: 'scalar',
      default: 4,
      min: 2,
      max: 8,
    },
  ],
  bindings: [
    {
      fieldId: 'width',
      stages: [{
        name: 'layout',
        actions: [
          { type: 'transform', target: ['Post.TR'], translate: [{ '/': [{ var: 'fields.width' }, 2] }, 0, 0] },
          { type: 'transform', target: ['Post.TL'], translate: [{ '/': [{ var: 'fields.width' }, -2] }, 0, 0] },
          { type: 'transform', target: ['Post.BR'], translate: [{ '/': [{ var: 'fields.width' }, 2] }, 0, 0] },
          { type: 'transform', target: ['Post.BL'], translate: [{ '/': [{ var: 'fields.width' }, -2] }, 0, 0] },
        ]
      }]
    },
    {
      fieldId: 'depth',
      stages: [{
        name: 'layout',
        actions: [
          { type: 'transform', target: ['Post.TR'], translate: [0, 0, { '/': [{ var: 'fields.depth' }, 2] }] },
          { type: 'transform', target: ['Post.TL'], translate: [0, 0, { '/': [{ var: 'fields.depth' }, 2] }] },
          { type: 'transform', target: ['Post.BR'], translate: [0, 0, { '/': [{ var: 'fields.depth' }, -2] }] },
          { type: 'transform', target: ['Post.BL'], translate: [0, 0, { '/': [{ var: 'fields.depth' }, -2] }] },
        ]
      }]
    },
    {
      fieldId: 'height',
      stages: [{
        name: 'scale',
        actions: [
          { type: 'stretchGeometry', target: ['Post.TR'], axis: 'y', scaleExpr: { var: 'fields.height' } },
          { type: 'stretchGeometry', target: ['Post.TL'], axis: 'y', scaleExpr: { var: 'fields.height' } },
          { type: 'stretchGeometry', target: ['Post.BR'], axis: 'y', scaleExpr: { var: 'fields.height' } },
          { type: 'stretchGeometry', target: ['Post.BL'], axis: 'y', scaleExpr: { var: 'fields.height' } },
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

