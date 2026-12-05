import { Config } from '@triad/config';

export const DEMO_PERGOLA_CONFIG: Config = {
  meta: {
    id: 'pergola_demo',
    name: 'Bioclimatic Pergola',
    version: '1.0',
  },
  style: {
    primaryColor: '#0f172a',
    accentColor: '#2563eb',
    backgroundColor: '#f8fafc',
    layoutMode: 'sidebar',
    showPrice: true,
    allowQuote: true,
    enableAR: true,
  },
  assets: [
    {
      id: 'pergola_base',
      type: 'glb',
      url: '/pergola.glb',
      unit: 'm',
      scaleReference: { width: 2, height: 3, depth: 2 },
      namedNodes: {
        pergola: 'pergola',
        beamX1: 'beamX1',
        beamX2: 'beamX2',
        beamY1: 'beamY1',
        beamY2: 'beamY2',
        pillar1: 'pillar1',
        pillar2: 'pillar2',
        pillar3: 'pillar3',
        pillar4: 'pillar4',
        roofScale: 'roofScale',
        sideGlass: 'sideGlass',
      },
    },
  ],
  fields: [
    {
      id: 'width',
      type: 'dimension',
      label: 'Width (m)',
      default: 4,
      min: 2,
      max: 8,
      step: 0.25,
      unit: 'm',
      axes: ['x'],
      stepGroup: 'Dimensions',
      description: 'Total width span of the pergola structure.',
    },
    {
      id: 'depth',
      type: 'dimension',
      label: 'Depth (m)',
      default: 3,
      min: 2,
      max: 6,
      step: 0.25,
      unit: 'm',
      axes: ['z'],
      stepGroup: 'Dimensions',
      description: 'Total projection depth from front to back.',
    },
    {
      id: 'height',
      type: 'dimension',
      label: 'Height (m)',
      default: 2.8,
      min: 2.2,
      max: 3.5,
      step: 0.1,
      unit: 'm',
      axes: ['y'],
      stepGroup: 'Dimensions',
      description: 'Clearance height under the beams.',
    },
    {
      id: 'roofType',
      type: 'enum',
      label: 'Roof System',
      options: ['bioclimatic_louvers', 'insulated_glass', 'retractable_textile'],
      default: 'bioclimatic_louvers',
      stepGroup: 'Roof & Finish',
      description: 'Select roof cover style.',
      visibilityRule: { '==': [{ var: 'fields.showRoof' }, true] },
    },
    {
      id: 'showRoof',
      type: 'boolean',
      label: 'Include Roof Canopy',
      default: true,
      stepGroup: 'Roof & Finish',
    },
    {
      id: 'showSideGlass',
      type: 'boolean',
      label: 'Sliding Glass Wall',
      default: false,
      stepGroup: 'Roof & Finish',
      description: 'Add a full-width tempered glass side enclosure.',
    },
    {
      id: 'frameColor',
      type: 'color',
      label: 'Frame Finish Color',
      default: '#334155',
      control: 'picker',
      stepGroup: 'Roof & Finish',
    },
  ],
  bindings: [
    {
      fieldId: 'width',
      stages: [
        {
          name: 'scale',
          actions: [
            {
              type: 'stretchGeometry',
              target: ['beamX1', 'beamX2'],
              axis: 'x',
              scaleExpr: { '/': [{ '+': [{ var: 'fields.width' }, 0.1] }, 2.1] },
            },
          ],
        },
        {
          name: 'layout',
          actions: [
            {
              type: 'transform',
              target: ['pillar1', 'pillar2', 'beamY1'],
              translate: [{ '/': [{ '-': [{ var: 'fields.width' }, 2] }, 2] }, 0, 0],
            },
            {
              type: 'transform',
              target: ['pillar3', 'pillar4', 'beamY2'],
              translate: [{ '/': [{ '-': [2, { var: 'fields.width' }] }, 2] }, 0, 0],
            },
          ],
        },
      ],
    },
    {
      fieldId: 'depth',
      stages: [
        {
          name: 'scale',
          actions: [
            {
              type: 'stretchGeometry',
              target: ['beamY1', 'beamY2'],
              axis: 'z',
              scaleExpr: { '/': [{ '+': [{ var: 'fields.depth' }, 0.1] }, 2.1] },
            },
            {
              type: 'stretchGeometry',
              target: ['roofScale'],
              axis: 'z',
              scaleExpr: { '/': [{ var: 'fields.depth' }, 2] },
            },
          ],
        },
        {
          name: 'layout',
          actions: [
            {
              type: 'transform',
              target: ['pillar2', 'pillar4', 'beamX2'],
              translate: [0, 0, { '/': [{ '-': [{ var: 'fields.depth' }, 2] }, 2] }],
            },
            {
              type: 'transform',
              target: ['pillar1', 'pillar3', 'beamX1'],
              translate: [0, 0, { '/': [{ '-': [2, { var: 'fields.depth' }] }, 2] }],
            },
          ],
        },
      ],
    },
    {
      fieldId: 'height',
      stages: [
        {
          name: 'scale',
          actions: [
            {
              type: 'stretchGeometry',
              target: ['pillar1', 'pillar2', 'pillar3', 'pillar4'],
              axis: 'y',
              scaleExpr: { '/': [{ var: 'fields.height' }, 3] },
            },
            {
              type: 'transform',
              target: ['roofScale'],
              translate: [0, { var: 'fields.height' }, 0],
            },
          ],
        },
        {
          name: 'layout',
          actions: [
            {
              type: 'transform',
              target: ['beamX1', 'beamX2', 'beamY1', 'beamY2'],
              translate: [0, { '-': [{ var: 'fields.height' }, 3] }, 0],
            },
          ],
        },
      ],
    },
    {
      fieldId: 'roofType',
      when: {
        and: [
          { '==': [{ var: 'fields.showRoof' }, true] },
          { '==': [{ var: 'fields.roofType' }, 'bioclimatic_louvers'] },
        ],
      },
      stages: [
        {
          name: 'pre',
          actions: [
            {
              type: 'setColor',
              target: ['roofScale'],
              color: { var: 'fields.frameColor' },
            },
          ],
        },
        {
          name: 'layout',
          actions: [
            {
              type: 'repeatModule',
              prefabId: 'roofScale',
              targetContainer: 'pergola',
              axis: 'x',
              mode: 'fit',
              moduleLength: 0.22,
              availableSpanExpr: { '-': [{ var: 'fields.width' }, 0.2] },
              resultKey: 'derived.louverCount',
            },
          ],
        },
        {
          name: 'finalize',
          actions: [
            {
              type: 'setVisibility',
              target: ['roofScale'],
              value: false,
            },
          ],
        },
      ],
    },
    {
      fieldId: 'roofType',
      when: {
        and: [
          { '==': [{ var: 'fields.showRoof' }, true] },
          { '!=': [{ var: 'fields.roofType' }, 'bioclimatic_louvers'] },
        ],
      },
      stages: [
        {
          name: 'scale',
          actions: [
            {
              type: 'stretchGeometry',
              target: ['roofScale'],
              axis: 'x',
              scaleExpr: { '/': [{ var: 'fields.width' }, 0.02] },
            },
            {
              type: 'stretchGeometry',
              target: ['roofScale'],
              axis: 'y',
              scaleExpr: 0.25,
            },
          ],
        },
        {
          name: 'finalize',
          actions: [
            {
              type: 'setVisibility',
              target: ['roofScale'],
              value: true,
            },
            {
              type: 'setColor',
              target: ['roofScale'],
              color: {
                if: [
                  { '==': [{ var: 'fields.roofType' }, 'insulated_glass'] },
                  '#93c5fd',
                  '#f5f5dc',
                ],
              },
            },
          ],
        },
      ],
    },
    {
      fieldId: 'showRoof',
      when: { '==': [{ var: 'fields.showRoof' }, false] },
      stages: [
        {
          name: 'finalize',
          actions: [
            {
              type: 'setVisibility',
              target: ['roofScale'],
              value: false,
            },
          ],
        },
      ],
    },
    {
      fieldId: 'showSideGlass',
      stages: [
        {
          name: 'pre',
          actions: [
            {
              type: 'setVisibility',
              target: ['sideGlass'],
              value: { var: 'fields.showSideGlass' },
            },
          ],
        },
        {
          name: 'scale',
          actions: [
            {
              type: 'transform',
              target: ['sideGlass'],
              scale: [{ var: 'fields.width' }, { var: 'fields.height' }, 1],
              translate: [
                0,
                { '/': [{ var: 'fields.height' }, 2] },
                { '/': [{ var: 'fields.depth' }, 2] },
              ],
            },
          ],
        },
      ],
    },
    {
      fieldId: 'frameColor',
      stages: [
        {
          name: 'finalize',
          actions: [
            {
              type: 'setColor',
              target: [
                'beamX1',
                'beamX2',
                'beamY1',
                'beamY2',
                'pillar1',
                'pillar2',
                'pillar3',
                'pillar4',
              ],
              color: { var: 'fields.frameColor' },
            },
          ],
        },
      ],
    },
  ],
  pricing: {
    base_price_cents: 450000,
    currency: 'EUR',
    rules: [
      { type: 'per_meter', field_id: 'width', rate_cents: 45000 },
      { type: 'per_meter', field_id: 'depth', rate_cents: 35000 },
      {
        type: 'option_fixed',
        field_id: 'roofType',
        opt_value: 'insulated_glass',
        amount_cents: 180000,
      },
      {
        type: 'option_fixed',
        field_id: 'roofType',
        opt_value: 'bioclimatic_louvers',
        amount_cents: 120000,
      },
      {
        type: 'option_fixed',
        field_id: 'showRoof',
        opt_value: false,
        amount_cents: -80000,
      },
      {
        type: 'option_fixed',
        field_id: 'showSideGlass',
        opt_value: true,
        amount_cents: 95000,
      },
    ],
  },
};
