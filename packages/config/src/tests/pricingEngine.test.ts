import {
  PricingEngine,
  computeCommerceSummary,
  formatBreakdownLabel,
} from '../pricing/pricingEngine';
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

  it('respects rate_cents: 0, skips hidden fields, and floors negative totals at 0', () => {
    const config: Config = {
      meta: { id: 'vis_test', name: 'Vis Test', version: '1.0' },
      assets: [],
      bindings: [],
      fields: [
        { id: 'showRoof', type: 'boolean', label: 'Show Roof', default: false },
        {
          id: 'roofType',
          type: 'enum',
          label: 'Roof',
          options: ['glass', 'textile'],
          default: 'glass',
          visibilityRule: { '==': [{ var: 'fields.showRoof' }, true] },
        },
      ],
      pricing: {
        base_price_cents: 10000,
        currency: 'EUR',
        rules: [
          {
            type: 'option_fixed',
            field_id: 'roofType',
            opt_value: 'glass',
            amount_cents: 50000,
          },
          {
            type: 'formula',
            expression: 99999,
            rate_cents: 0,
            label: 'Free Promo',
          },
          {
            type: 'formula',
            expression: -50000,
            label: 'Large Discount',
          },
        ],
      },
    };

    const result = new PricingEngine(config).compute({
      showRoof: false,
      roofType: 'glass',
    });
    // roofType skipped because hidden; rate_cents: 0 produces 0; discount floored at 0
    expect(result.total_cents).toBe(0);
    expect(result.breakdown.find((b) => b.label === 'Free Promo')).toBeUndefined();
    expect(result.breakdown.find((b) => b.label.includes('roofType'))).toBeUndefined();
  });

  it('supports rule.label, formula.when, formatBreakdownLabel, and computeCommerceSummary (SKU + BOM)', () => {
    const configWithCommerce: Config = {
      ...pergolaConfig,
      fields: [
        { id: 'width', label: 'Width (m)', type: 'dimension', axes: ['x'], unit: 'm', default: 4 },
        {
          id: 'roofType',
          label: 'Roof System',
          type: 'enum',
          options: ['bioclimatic_louvers', 'insulated_glass'],
          default: 'bioclimatic_louvers',
        },
        { id: 'showGlass', type: 'boolean', label: 'Glass Wall', default: true },
      ],
      pricing: {
        base_price_cents: 100000,
        currency: 'EUR',
        sku_template: 'PERG-{width}-{roofType}',
        rules: [
          { type: 'per_meter', field_id: 'width', rate_cents: 10000, label: 'Custom Width' },
          {
            type: 'formula',
            expression: 50000,
            label: 'Conditional Glass Fee',
            when: { '==': [{ var: 'fields.showGlass' }, true] },
          },
        ],
        bom_rules: [
          {
            part_id: 'louver_blade',
            label: 'Aluminum Louver Blade',
            sku: 'SKU-SLAT',
            quantity_expr: { var: 'derived.louverCount' },
            unit: 'pcs',
            when: { '==': [{ var: 'fields.roofType' }, 'bioclimatic_louvers'] },
          },
          {
            part_id: 'anchor_kit',
            label: 'Anchor Bolt Kit',
            quantity_expr: 4,
            unit: 'sets',
          },
        ],
      },
    };

    const hiddenFormulaRes = new PricingEngine(configWithCommerce).compute(
      { width: 4, roofType: 'bioclimatic_louvers', showGlass: false },
      { louverCount: 18 },
    );
    expect(hiddenFormulaRes.total_cents).toBe(140000);
    expect(hiddenFormulaRes.breakdown[1].label).toBe('Custom Width');

    expect(formatBreakdownLabel('Per Meter: width', configWithCommerce)).toBe('Width (m)');
    expect(
      formatBreakdownLabel('Option: roofType = bioclimatic_louvers', configWithCommerce),
    ).toBe('Roof System: Bioclimatic Louvers');

    const commerce = computeCommerceSummary(
      configWithCommerce,
      { width: 4, roofType: 'bioclimatic_louvers', showGlass: false },
      { louverCount: 18 },
    );
    expect(commerce.sku).toBe('PERG-4-BIOCLIMATIC_LOUVERS');
    expect(commerce.bom).toEqual([
      {
        part_id: 'louver_blade',
        label: 'Aluminum Louver Blade',
        sku: 'SKU-SLAT',
        quantity: 18,
        unit: 'pcs',
      },
      {
        part_id: 'anchor_kit',
        label: 'Anchor Bolt Kit',
        quantity: 4,
        unit: 'sets',
      },
    ]);
  });
});
