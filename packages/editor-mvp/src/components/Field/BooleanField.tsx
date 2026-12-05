import React from 'react';
import { FieldProps, FieldWrapper } from './Field';

export const BooleanField: React.FC<FieldProps<boolean>> = ({ field, value, onChange }) => {
  const inputId = `live-field-${field.id}`;
  const checked = !!(value ?? field.default);

  return (
    <FieldWrapper label={field.label} htmlFor={inputId} description={field.description}>
      <label className="studio-switch-row" htmlFor={inputId}>
        <input
          id={inputId}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="studio-checkbox"
        />
        <span style={{ fontSize: 12, color: 'var(--studio-text-secondary)' }}>
          {checked ? 'Enabled' : 'Disabled'}
        </span>
      </label>
    </FieldWrapper>
  );
};
