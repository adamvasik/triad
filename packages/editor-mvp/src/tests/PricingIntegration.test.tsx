import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react';
import EditorApp from '../pages/EditorApp';
import { Config } from '@triad/config/src/types';

const pergolaConfig: Config = {
  meta: { id: 'pergola_v3', name: 'Pergola', version: '3.0' },
  assets: [],
  bindings: [],
  fields: [
    { id: 'width', label: 'Width', type: 'dimension', axes: ['x'], default: 3 },
    {
      id: 'roofType',
      label: 'Roof Type',
      type: 'enum',
      options: ['glass', 'textile'],
      default: 'glass',
    },
  ],
  pricing: {
    base_price_cents: 200000,
    currency: 'EUR',
    rules: [
      { type: 'per_meter', field_id: 'width', rate_cents: 20000 },
      {
        type: 'option_fixed',
        field_id: 'roofType',
        opt_value: 'glass',
        amount_cents: 150000,
      },
    ],
  },
};

describe('Pricing Integration', () => {
  it('should update the total price when a field changes', async () => {
    render(<EditorApp initialConfig={pergolaConfig} />);

    // Initial price
    expect(screen.getByText('Total:')).toBeInTheDocument();
    // base (200000) + width (3 * 20000) + roof (150000) = 410000
    expect(screen.getByText('€4,100.00')).toBeInTheDocument();

    // Change width
    const widthInput = screen.getByLabelText('Width');
    fireEvent.change(widthInput, { target: { value: '5' } });

    // base (200000) + width (5 * 20000) + roof (150000) = 450000
    expect(await screen.findByText('€4,500.00')).toBeInTheDocument();

    // Change roof type
    const roofTypeSelect = screen.getByLabelText('Roof Type');
    fireEvent.change(roofTypeSelect, { target: { value: 'textile' } });
    
    // base (200000) + width (5 * 20000) = 300000
    expect(await screen.findByText('€3,000.00')).toBeInTheDocument();
  });
});
