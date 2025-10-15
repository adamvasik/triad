import { PricingEngine } from '../pricing/pricingEngine';
import { Config } from '../types';

const pergolaConfig: Config = {
  meta: { id: 'pergola_v3', name: 'Pergola', version: '3.0' },
  assets: [],
  bindings: [],
  fields: [
    { id: 'width', label: 'Width', type: 'dimension', axes: ['x'], default: 3 },
    { id: 'height', label: 'Height', type: 'dimension', axes: ['y'], default: 2.5 },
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
      {
        type: 'formula',
        expression: { '*': [{ var: 'derived.scaleCount' }, 5000] },
        label: 'Roof Slats',
      },
    ],
  },
};

describe('PricingEngine', () => {
  it('should calculate the total price correctly for the example config', () => {
    const pricingEngine = new PricingEngine(pergolaConfig);
    const fields = { width: 5, roofType: 'glass' };
    const derived = { scaleCount: 25 };
    const result = pricingEngine.compute(fields, derived);

    // base (200000) + width (5 * 20000) + roof (150000) + slats (25 * 5000)
    const expectedTotal = 200000 + 100000 + 150000 + 125000;
    expect(result.total_cents).toBe(expectedTotal);

    expect(result.breakdown).toEqual([
      { label: 'Base Price', amount_cents: 200000 },
      { label: 'Per Meter: width', amount_cents: 100000 },
      { label: 'Option: roofType = glass', amount_cents: 150000 },
      { label: 'Roof Slats', amount_cents: 125000 },
    ]);
  });

  it('should handle different field values', () => {
    const pricingEngine = new PricingEngine(pergolaConfig);
    const fields = { width: 3, roofType: 'textile' };
    const derived = { scaleCount: 15 };
    const result = pricingEngine.compute(fields, derived);

    // base (200000) + width (3 * 20000) + slats (15 * 5000)
    const expectedTotal = 200000 + 60000 + 75000;
    expect(result.total_cents).toBe(expectedTotal);
  });

  it('should return a total of 0 if no pricing is configured', () => {
    const configWithoutPricing: Config = { ...pergolaConfig, pricing: undefined };
    const pricingEngine = new PricingEngine(configWithoutPricing);
    const fields = { width: 5, roofType: 'glass' };
    const derived = { scaleCount: 25 };
    const result = pricingEngine.compute(fields, derived);

    expect(result.total_cents).toBe(0);
    expect(result.breakdown).toEqual([]);
  });
});
