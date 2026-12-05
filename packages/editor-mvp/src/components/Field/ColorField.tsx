import React from 'react';
import { ColorField as ColorFieldType } from '@triad/config';
import { FieldProps, FieldWrapper } from './Field';

export const ColorField: React.FC<FieldProps<string>> = ({ field, value, onChange }) => {
  const f = field as ColorFieldType;
  const currentValue = value ?? f.default;
  const inputId = `live-field-${f.id}`;

  if (f.control === 'texture') {
    const isMinified = f.textureSettings?.minified;
    const isCircle = f.textureSettings?.swatchStyle === 'circle';

    const textures = [
      { name: 'Wood', color: '#8B4513' },
      { name: 'Metal', color: '#C0C0C0' },
      { name: 'Plastic', color: '#FF0000' },
      { name: 'Concrete', color: '#808080' },
    ];

    return (
      <FieldWrapper label={f.label} htmlFor={inputId} description={f.description}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {textures.map((tex) => {
            const active = currentValue === tex.color;
            return (
              <button
                key={tex.name}
                type="button"
                onClick={() => onChange(tex.color)}
                style={{
                  width: isMinified ? 24 : 34,
                  height: isMinified ? 24 : 34,
                  borderRadius: isCircle ? '9999px' : 6,
                  border: active ? '2px solid var(--studio-primary)' : '1px solid var(--studio-border-strong)',
                  backgroundColor: tex.color,
                  cursor: 'pointer',
                  boxShadow: active ? '0 0 0 2px rgba(0, 123, 255, 0.2)' : 'none',
                }}
                title={tex.name}
              />
            );
          })}
        </div>
      </FieldWrapper>
    );
  }

  return (
    <FieldWrapper label={f.label} htmlFor={inputId} description={f.description}>
      <div className="studio-color-row">
        <div className="studio-color-swatch">
          <input
            type="color"
            value={currentValue}
            onChange={(e) => onChange(e.target.value)}
            aria-label={`${f.label} picker`}
          />
        </div>
        <input
          id={inputId}
          type="text"
          value={currentValue}
          onChange={(e) => onChange(e.target.value)}
          className="studio-input studio-input--mono"
          style={{ textTransform: 'uppercase', minWidth: 0, flex: 1 }}
        />
      </div>
    </FieldWrapper>
  );
};
