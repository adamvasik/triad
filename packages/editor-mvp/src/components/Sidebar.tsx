import React, { useRef } from 'react';
import { z } from 'zod';
import { ConfigSchema, FieldSchema, BindingSchema, ColorFieldSchema } from '@triad/config';

type Config = z.infer<typeof ConfigSchema>;
type Field = z.infer<typeof FieldSchema>;
type Binding = z.infer<typeof BindingSchema>;

interface SidebarProps {
  config: Config;
  editingType: 'field' | 'binding' | null;
  selectedItemId: string | null | undefined;
  onSelectItem: (type: 'field' | 'binding', id: string) => void;
  onAddField: (field: Field) => void;
  onAddBinding: (binding: Binding) => void;
  onLoadConfig: (config: Config) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  config,
  editingType,
  selectedItemId,
  onSelectItem,
  onAddField,
  onAddBinding,
  onLoadConfig,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAddField = () => {
    const newField: z.infer<typeof ColorFieldSchema> = {
      id: `field_${Date.now()}`,
      label: 'New Field',
      type: 'color',
      default: '#ff0000',
    };
    onAddField(newField);
  };

  const handleAddBinding = () => {
    if (config.fields.length === 0) {
      alert('Please create a field before adding a binding.');
      return;
    }
    const newBinding: Binding = {
      fieldId: config.fields[0].id,
      actions: [{ type: 'setColor', target: ['unassigned'], color: { var: `fields.${config.fields[0].id}` } }],
    };
    onAddBinding(newBinding);
  };

  const handleExport = () => {
    const jsonString = JSON.stringify(config, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${config.meta.id || 'config'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result;
        if (typeof text !== 'string') throw new Error('Failed to read file');
        const json = JSON.parse(text);
        const validationResult = ConfigSchema.safeParse(json);
        if (validationResult.success) {
          onLoadConfig(validationResult.data);
        } else {
          alert(`Invalid configuration file:\n${validationResult.error.message}`);
        }
      } catch (error) {
        alert(`Error reading or parsing file: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div style={{ borderRight: '1px solid #ccc', padding: '1rem', background: '#f9f9f9', display: 'flex', flexDirection: 'column' }}>
        <div>
            <h2 style={{marginTop: 0}}>Config Editor</h2>
            <div style={{display: 'flex', gap: '0.5rem', marginBottom: '1rem'}}>
                <button onClick={handleImportClick}>Import JSON</button>
                <button onClick={handleExport}>Export JSON</button>
                <input type="file" ref={fileInputRef} onChange={handleFileChange} style={{ display: 'none' }} accept=".json" />
            </div>
        </div>

      <div style={{ flex: 1, overflowY: 'auto' }}>
        <h3>Fields</h3>
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {config.fields.map((field: Field) => (
            <li
              key={field.id}
              onClick={() => onSelectItem('field', field.id)}
              style={{
                padding: '0.5rem', cursor: 'pointer',
                backgroundColor: editingType === 'field' && selectedItemId === field.id ? '#e0e0e0' : 'transparent',
                borderBottom: '1px solid #eee',
              }}
            >
              {field.label} ({field.type})
            </li>
          ))}
        </ul>
        <button onClick={handleAddField} style={{ marginTop: '0.5rem' }}>Add Field</button>

        <h3 style={{ marginTop: '1.5rem' }}>Bindings</h3>
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {config.bindings.map((binding: Binding, index: number) => (
            <li
              key={`${binding.fieldId}-${index}`}
              onClick={() => onSelectItem('binding', binding.fieldId)}
              style={{
                padding: '0.5rem', cursor: 'pointer',
                backgroundColor: editingType === 'binding' && selectedItemId === binding.fieldId ? '#e0e0e0' : 'transparent',
                borderBottom: '1px solid #eee',
              }}
            >
              Binding for: {binding.fieldId}
            </li>
          ))}
        </ul>
        <button onClick={handleAddBinding} style={{ marginTop: '0.5rem' }}>Add Binding</button>
      </div>
    </div>
  );
};