import React, { useState, useEffect } from 'react';
import { z } from 'zod';
import { BindingSchema, FieldSchema } from '@triad/config';

type Binding = z.infer<typeof BindingSchema>;
type Field = z.infer<typeof FieldSchema>;

interface BindingEditorProps {
  binding: Binding | null;
  fields: Field[];
  onUpdateBinding: (fieldId: string, updatedBinding: Partial<Binding>) => void;
  onCreateBinding: (binding: Binding) => void;
}

export const BindingEditor: React.FC<BindingEditorProps> = ({ binding, fields, onUpdateBinding, onCreateBinding }) => {
  const [formData, setFormData] = useState<Partial<Binding> | null>(null);

  useEffect(() => {
    setFormData(binding);
  }, [binding]);

  if (!binding) {
    return (
      <div style={{ padding: '1rem' }}>
        <h2>Binding Editor</h2>
        <p>Select a binding to edit, or create a new one.</p>
      </div>
    );
  }

  const handleActionChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>, actionIndex: number) => {
    if (!formData?.actions) return;

    const { name, value } = e.target;
    const updatedActions = [...formData.actions];
    const actionToUpdate = { ...updatedActions[actionIndex], [name]: value };
    
    if (name === 'target') {
        actionToUpdate.target = value.split(',').map(s => s.trim());
    }

    updatedActions[actionIndex] = actionToUpdate;
    const updatedBinding = { ...formData, actions: updatedActions };
    setFormData(updatedBinding);
    onUpdateBinding(binding.fieldId, { actions: updatedActions });
  };
  
  const fieldIdInput = `${binding.fieldId}-trigger`;

  return (
    <div style={{ padding: '1rem', borderLeft: '1px solid #ccc' }}>
      <h2>Edit Binding for: {binding.fieldId}</h2>
      <form>
        <div>
          <label htmlFor={fieldIdInput}>Field Trigger:</label>
          <input id={fieldIdInput} type="text" value={binding.fieldId} readOnly disabled />
        </div>
        
        {formData?.actions?.map((action, index) => {
            const typeId = `${binding.fieldId}-${index}-type`;
            const targetId = `${binding.fieldId}-${index}-target`;
            const colorId = `${binding.fieldId}-${index}-color`;
            const valueId = `${binding.fieldId}-${index}-value`;
            return (
              <div key={index} style={{ border: '1px solid #eee', padding: '1rem', marginTop: '1rem' }}>
                <h4>Action #{index + 1}</h4>
                <div>
                  <label htmlFor={typeId}>Action Type:</label>
                  <select id={typeId} name="type" value={action.type} onChange={(e) => handleActionChange(e, index)}>
                    <option value="setColor">Set Color</option>
                    <option value="setVisibility">Set Visibility</option>
                  </select>
                </div>
                <div>
                  <label htmlFor={targetId}>Target Node(s) (comma-separated):</label>
                  <input
                    id={targetId}
                    type="text"
                    name="target"
                    value={(action.target || []).join(', ')}
                    onChange={(e) => handleActionChange(e, index)}
                  />
                </div>
                {action.type === 'setColor' && (
                  <div>
                    <label htmlFor={colorId}>Color Expression:</label>
                    <input
                      id={colorId}
                      type="text"
                      name="color"
                      // @ts-ignore
                      value={typeof action.color === 'object' ? JSON.stringify(action.color) : action.color}
                      onChange={(e) => handleActionChange(e, index)}
                    />
                  </div>
                )}
                {action.type === 'setVisibility' && (
                  <div>
                    <label htmlFor={valueId}>Visibility Expression:</label>
                    <input
                      id={valueId}
                      type="text"
                      name="value"
                      // @ts-ignore
                      value={typeof action.value === 'object' ? JSON.stringify(action.value) : action.value}
                      onChange={(e) => handleActionChange(e, index)}
                    />
                  </div>
                )}
              </div>
            )
        })}
      </form>
    </div>
  );
};