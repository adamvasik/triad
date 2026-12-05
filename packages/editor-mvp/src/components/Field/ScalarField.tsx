import React from 'react';
import { ScalarField as ScalarFieldType } from '@triad/config';
import { FieldProps, FieldWrapper } from './Field';

export const ScalarField: React.FC<FieldProps<number>> = ({ field, value, onChange }) => {
  const f = field as ScalarFieldType;
  const min = f.min ?? 0;
  const max = f.max ?? 100;
  const step = f.step ?? 0.1;
  const inputId = `live-field-${f.id}`;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = parseFloat(e.target.value);
    if (!Number.isNaN(parsed)) {
      onChange(parsed);
    }
  };

  const hasSlider = f.control === 'slider' || f.control === 'input-slider';
  const hasInput = f.control === undefined || f.control === 'input' || f.control === 'input-slider';

  return (
    <FieldWrapper label={f.label} htmlFor={inputId} description={f.description}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {hasSlider && (
          <input
            id={!hasInput ? inputId : undefined}
            type="range"
            min={min}
            max={max}
            step={step}
            value={value ?? f.default}
            onChange={handleChange}
            className="studio-range"
          />
        )}
        {hasInput && (
          <input
            id={inputId}
            type="number"
            min={f.min}
            max={f.max}
            step={step}
            value={value ?? f.default}
            onChange={handleChange}
            className="studio-input"
            style={{
              width: hasSlider ? 72 : '100%',
              flexShrink: hasSlider ? 0 : 1,
              minWidth: 0,
              textAlign: hasSlider ? 'right' : 'left',
            }}
          />
        )}
        {f.unit && (
          <span style={{ fontSize: 11, color: 'var(--studio-text-muted)', flexShrink: 0 }}>
            {f.unit}
          </span>
        )}
      </div>
    </FieldWrapper>
  );
};
