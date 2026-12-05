import React from 'react';
import { ReflowLayoutAction } from '@triad/config';

interface LayoutBindingEditorProps {
  action: ReflowLayoutAction;
  onActionChange: (updatedAction: ReflowLayoutAction) => void;
}

export const LayoutBindingEditor: React.FC<LayoutBindingEditorProps> = ({
  action,
  onActionChange,
}) => {
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    onActionChange({ ...action, [name]: value });
  };

  return (
    <div className="studio-grid-2">
      <div className="studio-field">
        <label className="studio-field-label">Layout Mode:</label>
        <select
          name="layoutMode"
          value={action.layoutMode || 'linear'}
          onChange={handleInputChange}
          className="studio-select"
        >
          <option value="linear">Linear</option>
          <option value="grid">Grid</option>
          <option value="corners">Corners</option>
        </select>
      </div>
      <div className="studio-field">
        <label className="studio-field-label">Spacing:</label>
        <input
          type="text"
          name="spacing"
          value={
            typeof action.spacing === 'object'
              ? JSON.stringify(action.spacing)
              : String(action.spacing ?? '')
          }
          onChange={handleInputChange}
          className="studio-input studio-input--mono"
        />
      </div>
    </div>
  );
};
