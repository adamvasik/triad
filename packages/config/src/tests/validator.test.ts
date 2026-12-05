import { validateFieldValues } from '../validator';
import { computeAuthoritativePrice } from '../pricing/pricingEngine';
import { Config } from '../types';

const sampleConfig: Config = {
  meta: { id: 'pergola_test', name: 'Pergola Test', version: '1.0' },
  assets: [
    {
      id: 'pergola_base',
      type: 'glb',
      url: '/pergola.glb',
      unit: 'm',
      scaleReference: { width: 3, height: 2.5, depth: 3 },
      namedNodes: { beam_container: 'Beams' },
      moduleMetadata: [{ id: 'beam_seg', length: 0.25, authorPivot: [0, 0, 0] }],
    },
  ],
  fields: [
    { id: 'width', type: 'dimension', label: 'Width', default: 3, min: 2, max: 8, axes: ['x'] },
    { id: 'roofType', type: 'enum', label: 'Roof', options: ['glass', 'textile'], default: 'glass' },
    { id: 'ledLights', type: 'boolean', label: 'LED Lights', default: false },
    { id: 'frameColor', type: 'color', label: 'Frame Color', default: '#4B4B4B' },
  ],
  bindings: [
    {
      fieldId: 'width',
      stages: [
        {
          name: 'layout',
          actions: [
            {
              type: 'repeatModule',
              prefabId: 'beam_seg',
              targetContainer: 'beam_container',
              axis: 'x',
              mode: 'fit',
              moduleLength: 0.25,
              availableSpanExpr: { var: 'fields.width' },
              resultKey: 'derived.beamCount',
            },
          ],
        },
      ],
    },
  ],
  pricing: {
    base_price_cents: 500000,
    currency: 'EUR',
    rules: [
      { type: 'per_meter', field_id: 'width', rate_cents: 20000 },
      { type: 'option_fixed', field_id: 'roofType', opt_value: 'glass', amount_cents: 150000 },
      { type: 'formula', expression: { '*': [{ var: 'derived.beamCount' }, 1500] }, label: 'Beams' },
    ],
  },
};

describe('validateFieldValues', () => {
  it('fills defaults for omitted fields and accepts valid values', () => {
    const result = validateFieldValues(sampleConfig, { width: 5, ledLights: true });
    expect(result).toEqual({
      valid: true,
      values: {
        width: 5,
        roofType: 'glass',
        ledLights: true,
        frameColor: '#4B4B4B',
      },
    });
  });

  it('rejects out-of-range numbers, invalid enums, invalid colors, and unknown fields', () => {
    const result = validateFieldValues(sampleConfig, {
      width: 12,
      roofType: 'wood',
      frameColor: 'red',
      extra: 'hack',
    });
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('rejects non-object payloads and step-unaligned numeric values', () => {
    const steppedConfig: Config = {
      ...sampleConfig,
      fields: [
        { id: 'width', type: 'dimension', label: 'Width', default: 3, min: 2, max: 8, step: 0.5, axes: ['x'] },
      ],
    };

    expect(validateFieldValues(steppedConfig, 'bad' as any).valid).toBe(false);
    expect(validateFieldValues(steppedConfig, [1, 2] as any).valid).toBe(false);
    expect(validateFieldValues(steppedConfig, { width: 2.5 }).valid).toBe(true);
    expect(validateFieldValues(steppedConfig, { width: 2.3 }).valid).toBe(false);
  });
});

describe('computeAuthoritativePrice', () => {
  it('computes deterministic authoritative price including derived beamCount', () => {
    const result = computeAuthoritativePrice(sampleConfig, {
      width: 5,
      roofType: 'glass',
    });
    // base (500000) + width (5 * 20000 = 100000) + glass (150000) + 20 beams * 1500 (30000) = 780000
    expect(result.derived.beamCount).toBe(20);
    expect(result.total_cents).toBe(780000);
    expect(result.currency).toBe('EUR');
    expect(result.breakdown).toHaveLength(4);
  });

  it('throws on invalid submitted fields', () => {
    expect(() =>
      computeAuthoritativePrice(sampleConfig, { width: 99 })
    ).toThrow(/Invalid configuration fields/);
  });
});
