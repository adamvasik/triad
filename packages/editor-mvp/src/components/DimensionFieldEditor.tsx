import React from 'react';
import { DimensionField } from '@triad/config';

interface DimensionFieldEditorProps {
  field: DimensionField;
  onUpdate: (updatedField: Partial<DimensionField>) => void;
}

export const DimensionFieldEditor: React.FC<DimensionFieldEditorProps> = ({ field, onUpdate }) => {
  const handleAxisChange = (axis: 'x' | 'y' | 'z') => {
    const newAxes = field.axes.includes(axis)
      ? field.axes.filter((a) => a !== axis)
      : [...field.axes, axis];
    onUpdate({ axes: newAxes });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const finalValue = type === 'number' ? parseFloat(value) : value;
    onUpdate({ [name]: finalValue });
  };

  return (
    <>
      <div>
        <label>Axes:</label>
        <div>
          {['x', 'y', 'z'].map((axis) => (
            <label key={axis} style={{ marginRight: '10px' }}>
              <input
                type="checkbox"
                checked={field.axes.includes(axis as 'x' | 'y' | 'z')}
                onChange={() => handleAxisChange(axis as 'x' | 'y' | 'z')}
              />
              {axis.toUpperCase()}
            </label>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor={`${field.id}-unit`}>Unit:</label>
        <select
          id={`${field.id}-unit`}
          name="unit"
          value={field.unit || 'm'}
          onChange={handleChange}
        >
          <option value="m">Meters (m)</option>
          <option value="cm">Centimeters (cm)</option>
        </select>
      </div>
      <div>
        <label htmlFor={`${field.id}-min`}>Min:</label>
        <input
          id={`${field.id}-min`}
          type="number"
          name="min"
          value={field.min ?? ''}
          onChange={handleChange}
        />
      </div>
      <div>
        <label htmlFor={`${field.id}-max`}>Max:</label>
        <input
          id={`${field.id}-max`}
          type="number"
          name="max"
          value={field.max ?? ''}
          onChange={handleChange}
        />
      </div>
      <div>
        <label htmlFor={`${field.id}-step`}>Step:</label>
        <input
          id={`${field.id}-step`}
          type="number"
          name="step"
          value={field.step ?? ''}
          onChange={handleChange}
        />
      </div>
       <div>
        <label htmlFor={`${field.id}-default`}>Default Value:</label>
        <input
          id={`${field.id}-default`}
          type="number"
          name="default"
          value={field.default}
          onChange={handleChange}
        />
      </div>
    </>
  );
};