import React from 'react';
import { EnumField as EnumFieldType } from '@triad/config';
import { FieldProps, FieldWrapper } from './Field';

export const EnumField: React.FC<FieldProps<string>> = ({ field, value, onChange }) => {
  const f = field as EnumFieldType;
  const inputId = `live-field-${f.id}`;

  return (
    <FieldWrapper label={f.label} htmlFor={inputId} description={f.description}>
      <select
        id={inputId}
        value={value ?? f.default}
        onChange={(e) => onChange(e.target.value)}
        className="studio-select"
      >
        {f.options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    </FieldWrapper>
  );
};
