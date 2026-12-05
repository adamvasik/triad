import { Config } from '@triad/config';
import { decodeFieldState, encodeFieldState } from '../utils/urlState';
import { getTranslator, resolveLocale } from '../utils/i18n';

const sampleConfig: Config = {
  meta: { id: 'pergola', name: 'Pergola', version: '1.0' },
  assets: [],
  fields: [
    { id: 'width', type: 'dimension', label: 'Width', default: 4, min: 2, max: 8, axes: ['x'] },
    {
      id: 'roofType',
      type: 'enum',
      label: 'Roof',
      options: ['glass', 'louvers'],
      default: 'louvers',
    },
    { id: 'showGlass', type: 'boolean', label: 'Glass', default: false },
    { id: 'frameColor', type: 'color', label: 'Color', default: '#334155' },
  ],
  bindings: [],
};

describe('preview-ui urlState & i18n', () => {
  it('encodes only non-default fields and safely decodes/clamps fields', () => {
    const encoded = encodeFieldState(
      { width: 6, roofType: 'glass', showGlass: false, frameColor: '#334155' },
      sampleConfig,
    );
    expect(encoded.length).toBeGreaterThan(0);

    const decoded = decodeFieldState(encoded, sampleConfig);
    expect(decoded).toEqual({ width: 6, roofType: 'glass' });

    // Rejects invalid enum/color/unknown keys and clamps out-of-range numbers
    const tampered = btoa(
      JSON.stringify({
        width: 999,
        roofType: 'invalid_opt',
        frameColor: 'not-hex',
        __proto__: { admin: true },
        extra: 'ignored',
      }),
    )
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    expect(decodeFieldState(tampered, sampleConfig)).toEqual({ width: 8 });
  });

  it('resolves supported locales and falls back cleanly to English', () => {
    expect(resolveLocale('de-CH')).toBe('de');
    expect(resolveLocale('fr')).toBe('fr');
    expect(resolveLocale('unknown')).toBe('en');

    const tDe = getTranslator('de');
    expect(tDe('generateQuote')).toBe('Angebot anfordern');
    expect(tDe('addToCart')).toBe('In den Warenkorb');
  });
});
