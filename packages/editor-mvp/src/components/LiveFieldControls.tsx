import React from 'react';
import { z } from 'zod';
import { FieldSchema, DimensionField } from '@triad/config';

type Field = z.infer<typeof FieldSchema>;

interface LiveFieldControlsProps {
  fields: Field[];
  fieldValues: Record<string, any>;
  onUpdateFieldValue: (fieldId: string, value: any) => void;
}

export const LiveFieldControls: React.FC<LiveFieldControlsProps> = ({ fields, fieldValues, onUpdateFieldValue }) => {
  const renderControl = (field: Field) => {
    const value = fieldValues[field.id] ?? field.default;
    const inputId = `live-${field.id}`;

    switch (field.type) {
      case 'color':
        return (
          <input
            id={inputId}
            type="color"
            value={value}
            onChange={(e) => onUpdateFieldValue(field.id, e.target.value)}
          />
        );
      case 'boolean':
        return (
          <input
            id={inputId}
            type="checkbox"
            checked={!!value}
            onChange={(e) => onUpdateFieldValue(field.id, e.target.checked)}
          />
        );
      case 'enum':
        return (
          <select id={inputId} value={value} onChange={(e) => onUpdateFieldValue(field.id, e.target.value)}>
            {field.options.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        );
      case 'dimension':
        const dimField = field as DimensionField;
        return (
          <>
            <input
              id={inputId}
              type="range"
              min={dimField.min}
              max={dimField.max}
              step={dimField.step || 1}
              value={value}
              onChange={(e) => onUpdateFieldValue(field.id, parseFloat(e.target.value))}
            />
            <span style={{ marginLeft: '0.5rem' }}>{value} {dimField.unit || ''}</span>
          </>
        );
    case 'number':
        return (
            <input
            id={inputId}
            type="number"
            value={value}
            onChange={(e) => onUpdateFieldValue(field.id, e.target.value)}
            />
        );
      default:
        return <span>Unsupported field type</span>;
    }
  };

  return (
    <div>
      {fields.map((field) => (
        <div key={field.id} style={{ marginBottom: '0.5rem' }}>
          <label htmlFor={`live-${field.id}`} style={{ marginRight: '1rem' }}>{field.label}</label>
          {renderControl(field)}
        </div>
      ))}
    </div>
  );
};