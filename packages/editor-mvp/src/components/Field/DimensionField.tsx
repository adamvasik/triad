import React from 'react';
import { DimensionField as DimensionFieldType } from '@triad/config';
import { FieldProps, FieldWrapper } from './Field';

export const DimensionField: React.FC<FieldProps<number>> = ({ field, value, onChange }) => {
  const f = field as DimensionFieldType;
  const min = f.min ?? 0;
  const max = f.max ?? 1000;
  const step = f.step ?? 0.1;
  const inputId = `live-field-${f.id}`;
  const currentValue = value ?? f.default;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = parseFloat(e.target.value);
    if (!Number.isNaN(parsed)) {
      onChange(parsed);
    }
  };

  return (
    <FieldWrapper label={f.label} htmlFor={inputId} description={f.description}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input
          id={inputId}
          type="range"
          min={min}
          max={max}
          step={step}
          value={currentValue}
          onChange={handleChange}
          className="studio-range"
        />
        <input
          aria-label={`${f.label} value`}
          type="number"
          min={f.min}
          max={f.max}
          step={step}
          value={currentValue}
          onChange={handleChange}
          className="studio-input"
          style={{ width: 68, flexShrink: 0, textAlign: 'right' }}
        />
        {f.unit && (
          <span style={{ fontSize: 11, color: 'var(--studio-text-muted)', flexShrink: 0 }}>
            {f.unit}
          </span>
        )}
      </div>
    </FieldWrapper>
  );
};
