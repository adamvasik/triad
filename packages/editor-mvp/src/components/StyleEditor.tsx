import React from 'react';
import { Config, ConfigStyle } from '@triad/config';

interface StyleEditorProps {
  config: Config;
  onUpdateStyle: (patch: Partial<ConfigStyle>) => void;
  onUpdateSkuTemplate: (template: string) => void;
}

export const StyleEditor: React.FC<StyleEditorProps> = ({
  config,
  onUpdateStyle,
  onUpdateSkuTemplate,
}) => {
  const style = config.style || {};

  return (
    <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="studio-section-card">
        <h4 className="studio-section-card-title">Storefront Branding</h4>

        <div className="studio-field">
          <label htmlFor="style-logo" className="studio-field-label">
            Logo URL
          </label>
          <input
            id="style-logo"
            type="text"
            placeholder="https://... or /logo.png"
            value={style.logo || ''}
            onChange={(e) =>
              onUpdateStyle({ logo: e.target.value.trim() || undefined })
            }
            className="studio-input"
          />
        </div>

        <div className="studio-grid-2">
          <div className="studio-field">
            <label htmlFor="style-primary" className="studio-field-label">
              Primary Color
            </label>
            <input
              id="style-primary"
              type="color"
              value={style.primaryColor || '#0f172a'}
              onChange={(e) => onUpdateStyle({ primaryColor: e.target.value })}
              className="studio-input"
              style={{ height: 34, padding: 2 }}
            />
          </div>
          <div className="studio-field">
            <label htmlFor="style-accent" className="studio-field-label">
              Accent Color
            </label>
            <input
              id="style-accent"
              type="color"
              value={style.accentColor || '#2563eb'}
              onChange={(e) => onUpdateStyle({ accentColor: e.target.value })}
              className="studio-input"
              style={{ height: 34, padding: 2 }}
            />
          </div>
        </div>

        <div className="studio-grid-2">
          <div className="studio-field">
            <label htmlFor="style-bg" className="studio-field-label">
              Background
            </label>
            <input
              id="style-bg"
              type="color"
              value={style.backgroundColor || '#f8fafc'}
              onChange={(e) => onUpdateStyle({ backgroundColor: e.target.value })}
              className="studio-input"
              style={{ height: 34, padding: 2 }}
            />
          </div>
          <div className="studio-field">
            <label htmlFor="style-layout" className="studio-field-label">
              Layout Mode
            </label>
            <select
              id="style-layout"
              value={style.layoutMode || 'sidebar'}
              onChange={(e) =>
                onUpdateStyle({
                  layoutMode: e.target.value as ConfigStyle['layoutMode'],
                })
              }
              className="studio-select"
            >
              <option value="sidebar">Sidebar</option>
              <option value="stepper">Stepper</option>
              <option value="wizard">Wizard</option>
              <option value="scroll">Scroll</option>
            </select>
          </div>
        </div>

        <div className="studio-field">
          <label htmlFor="style-locale" className="studio-field-label">
            Default Language
          </label>
          <select
            id="style-locale"
            value={style.defaultLocale || 'en'}
            onChange={(e) => onUpdateStyle({ defaultLocale: e.target.value })}
            className="studio-select"
          >
            <option value="en">English (EN)</option>
            <option value="de">Deutsch (DE)</option>
            <option value="fr">Français (FR)</option>
            <option value="es">Español (ES)</option>
          </select>
        </div>
      </div>

      <div className="studio-section-card">
        <h4 className="studio-section-card-title">Conversion &amp; AR Controls</h4>

        {(
          [
            ['showPrice', 'Show Live Price', true],
            ['allowQuote', 'Allow Quote Requests', true],
            ['allowAddToCart', 'Enable Add to Cart (Embed / Storefront)', false],
            ['enableAR', 'Enable View in AR', true],
            ['showShareButton', 'Show Share Configuration Link', true],
          ] as const
        ).map(([key, label, def]) => (
          <label key={key} className="studio-switch-row" style={{ marginBottom: 6 }}>
            <input
              type="checkbox"
              checked={style[key] ?? def}
              onChange={(e) => onUpdateStyle({ [key]: e.target.checked })}
              className="studio-checkbox"
            />
            <span style={{ fontSize: 12 }}>{label}</span>
          </label>
        ))}

        <div className="studio-field" style={{ marginTop: 8 }}>
          <label htmlFor="style-sku-template" className="studio-field-label">
            Dynamic SKU Template
          </label>
          <input
            id="style-sku-template"
            type="text"
            placeholder="e.g. PERG-{width}-{roofType}"
            value={config.pricing?.sku_template || ''}
            onChange={(e) => onUpdateSkuTemplate(e.target.value)}
            className="studio-input"
          />
        </div>
      </div>
    </div>
  );
};
