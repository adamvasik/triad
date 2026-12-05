import React from 'react';
import { Field as FieldType } from '@triad/config';

export interface FieldProps<T = any> {
  field: FieldType;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

export const FieldWrapper: React.FC<{
  label: string;
  htmlFor?: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ label, htmlFor, description, children, className }) => {
  return (
    <div className={`studio-field ${className || ''}`}>
      <label htmlFor={htmlFor} className="studio-field-label">
        <span>{label}</span>
      </label>
      {children}
      {description && <p className="studio-field-desc">{description}</p>}
    </div>
  );
};
