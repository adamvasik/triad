import React from 'react';
import { Sidebar } from '../components/Sidebar';
import { FieldEditor } from '../components/FieldEditor';
import { BindingEditor } from '../components/BindingEditor';
import { Preview3D } from '../components/Preview3D';
import { useConfigState } from '../hooks/useConfigState';
import { LiveFieldControls } from '../components/LiveFieldControls';
import { Config } from '@triad/config';

interface EditorAppProps {
  initialConfig?: Config;
}

const EditorApp: React.FC<EditorAppProps> = ({ initialConfig }) => {
  const {
    config,
    setConfig,
    fieldValues,
    selectedField,
    selectedBinding,
    editingType,
    selectItem,
    addField,
    updateField,
    updateFieldValue,
    addBinding,
    updateBinding,
  } = useConfigState(initialConfig);

  const renderPropertyPanel = () => {
    switch (editingType) {
      case 'field':
        return <FieldEditor key={selectedField?.id} field={selectedField} onUpdateField={updateField} />;
      case 'binding':
        return (
          <BindingEditor
            key={selectedBinding?.fieldId}
            binding={selectedBinding}
            fields={config.fields}
            onUpdateBinding={updateBinding}
            onCreateBinding={addBinding}
          />
        );
      default:
        return (
          <div style={{ padding: '1rem' }}>
            <h2>Properties</h2>
            <p>Select an item from the sidebar to edit its properties.</p>
          </div>
        );
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr 350px', height: '100vh', gap: '1rem' }}>
      <Sidebar
        config={config}
        onSelectItem={selectItem}
        onAddField={addField}
        onAddBinding={addBinding}
        onLoadConfig={setConfig}
        editingType={editingType}
        selectedItemId={selectedField?.id || selectedBinding?.fieldId}
      />
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '1rem', borderBottom: '1px solid #ccc' }}>
            <h2>Live Controls</h2>
            <LiveFieldControls fields={config.fields} fieldValues={fieldValues} onUpdateFieldValue={updateFieldValue} />
        </div>
        <div style={{ flex: 1, overflowY: 'auto' }}>
            {renderPropertyPanel()}
        </div>
      </div>
      <Preview3D config={config} fieldValues={fieldValues} />
    </div>
  );
};

export default EditorApp;