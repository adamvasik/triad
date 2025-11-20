import React, { useState, useEffect } from 'react';
import { z } from 'zod';
import { FieldSchema, DimensionFieldSchema } from '@triad/config';
import { DimensionFieldEditor } from './DimensionFieldEditor';

type Field = z.infer<typeof FieldSchema>;
type DimensionField = z.infer<typeof DimensionFieldSchema>;

interface FieldEditorProps {
  field: Field | null;
  onUpdateField: (fieldId: string, updatedField: Partial<Field>) => void;
}

export const FieldEditor: React.FC<FieldEditorProps> = ({ field, onUpdateField }) => {
  const [formData, setFormData] = useState<Partial<Field> | null>(null);

  useEffect(() => {
    if (field) {
      setFormData(field);
    }
  }, [field]);

  if (!field) {
    return (
      <div style={{ padding: '1rem' }}>
        <h2>Property Panel</h2>
        <p>Select a field to edit its properties.</p>
      </div>
    );
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const isCheckbox = type === 'checkbox';
    const finalValue = isCheckbox ? (e.target as HTMLInputElement).checked : value;

    const updatedField = { ...formData, [name]: finalValue };
    setFormData(updatedField);
    onUpdateField(field.id, { [name]: finalValue });
  };

  const handleUpdate = (updated: Partial<Field>) => {
    const updatedData = { ...formData, ...updated } as Partial<Field>;
    setFormData(updatedData);
    onUpdateField(field.id, updated);
  };

  const renderFieldInputs = () => {
    const defaultInputId = `${field.id}-default`;
    switch (formData?.type) {
      case 'color':
        return (
          <div>
            <label htmlFor={defaultInputId}>Default Value:</label>
            <input
              id={defaultInputId}
              type="color"
              name="default"
              value={formData.default || ''}
              onChange={handleChange}
            />
          </div>
        );
      case 'boolean':
        return (
          <div>
            <label htmlFor={defaultInputId}>Default Value:</label>
            <input
              id={defaultInputId}
              type="checkbox"
              name="default"
              checked={!!formData.default}
              onChange={handleChange}
            />
          </div>
        );
      case 'enum':
        const optionsId = `${field.id}-options`;
        return (
          <>
            <div>
              <label htmlFor={optionsId}>Options (comma-separated):</label>
              <input
                id={optionsId}
                type="text"
                name="options"
                value={(formData.options || []).join(',')}
                onChange={(e) => {
                  const options = e.target.value.split(',').map(s => s.trim());
                  setFormData({ ...formData, options });
                  onUpdateField(field.id, { options });
                }}
              />
            </div>
            <div>
              <label htmlFor={defaultInputId}>Default Value:</label>
              <select id={defaultInputId} name="default" value={formData.default} onChange={handleChange}>
                {(formData.options || []).map(opt => <option key={opt} value={opt}>{opt}</option>)}
              </select>
            </div>
          </>
        );
      case 'dimension':
        return (
          <DimensionFieldEditor
            field={formData as unknown as DimensionField}
            onUpdate={handleUpdate as (u: Partial<DimensionField>) => void}
          />
        );
      default:
        return null;
    }
  };

  const idInputId = `${field.id}-id`;
  const labelInputId = `${field.id}-label`;

  return (
    <div style={{ padding: '1rem', borderLeft: '1px solid #ccc' }}>
      <h2>Edit Field: {field.label}</h2>
      <form>
        <div>
          <label htmlFor={idInputId}>ID:</label>
          <input id={idInputId} type="text" name="id" value={formData?.id || ''} readOnly disabled />
        </div>
        <div>
          <label htmlFor={labelInputId}>Label:</label>
          <input
            id={labelInputId}
            type="text"
            name="label"
            value={formData?.label || ''}
            onChange={handleChange}
          />
        </div>
        {renderFieldInputs()}
      </form>
    </div>
  );
};