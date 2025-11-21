import React, { useRef, useState } from 'react';
import { z } from 'zod';
import { Config, Field, Binding, ConfigSchema } from '@triad/config';
import { Button } from '../lib/ui/Button';

interface SidebarProps {
  config: Config;
  editingType: 'field' | 'binding' | null;
  selectedItemId: string | null | undefined;
  onSelectItem: (type: 'field' | 'binding', id: string) => void;
  onAddField: (field: Field) => void;
  onAddBinding: (binding: Binding) => void;
  onLoadConfig: (config: Config) => void;
  onGenerateConfig: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  config,
  editingType,
  selectedItemId,
  onSelectItem,
  onAddField,
  onAddBinding,
  onLoadConfig,
  onGenerateConfig,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [settingNew, setSettingNew] = useState({ field: false, binding: false });

  const handleAddField = () => {
    const newField: Field = {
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
      stages: [{
        name: 'finalize',
        actions: [{ type: 'setColor', target: ['unassigned'], color: { var: `fields.${config.fields[0].id}` } }]
      }]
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
    <div className="sidebar">
      <div className="sidebar-header">
        <h2>Config Editor</h2>
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          <Button size="sm" variant="outline" onClick={handleImportClick}>Import</Button>
          <Button size="sm" variant="outline" onClick={handleExport}>Export</Button>
          <Button size="sm" variant="primary" onClick={onGenerateConfig}>Generate</Button>
          <input type="file" ref={fileInputRef} onChange={handleFileChange} style={{ display: 'none' }} accept=".json" />
        </div>
      </div>

      <div className="sidebar-content">
        <div className="sidebar-section">
          <h3>Fields</h3>
          <ul>
            {config.fields.map((field: Field) => (
              <li
                key={field.id}
                className={editingType === 'field' && selectedItemId === field.id ? 'selected' : ''}
                onClick={() => onSelectItem('field', field.id)}
              >
                <div style={{ fontWeight: 'bold' }}>{field.label}</div>
                <div style={{ fontSize: '0.8rem', color: '#888' }}>{field.type}</div>
              </li>
            ))}
          </ul>
          <Button size="sm" variant="secondary" onClick={handleAddField} style={{ width: '100%' }}>+ Add Field</Button>
        </div>

        <div className="sidebar-section">
          <h3>Bindings</h3>
          <ul>
            {config.bindings.map((binding: Binding, index: number) => (
              <li
                key={`${binding.fieldId}-${index}`}
                className={editingType === 'binding' && selectedItemId === binding.fieldId ? 'selected' : ''}
                onClick={() => onSelectItem('binding', binding.fieldId)}
              >
                Binding for: <strong>{binding.fieldId}</strong>
              </li>
            ))}
          </ul>
          <Button size="sm" variant="secondary" onClick={handleAddBinding} style={{ width: '100%' }}>+ Add Binding</Button>
        </div>
      </div>
    </div>
  );
};