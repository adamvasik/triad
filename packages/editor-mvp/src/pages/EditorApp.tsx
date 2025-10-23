import React, { useEffect, useMemo, useRef } from 'react';
import { Sidebar } from '../components/Sidebar';
import { FieldEditor } from '../components/FieldEditor';
import { BindingEditor } from '../components/BindingEditor';
import { Preview3D } from '../components/Preview3D';
import { useConfigState } from '../hooks/useConfigState';
import { LiveFieldControls } from '../components/LiveFieldControls';
import { Config, BindingEngine, SceneAdapter, MockScene, PricingEngine } from '@triad/config';
import { PricingPanel } from '../components/PricingPanel';
import { pergolaConfig } from '../tests/PergolaIntegration.test';

interface EditorAppProps {
  initialConfig?: Config;
  sceneAdapter?: SceneAdapter;
}

const EditorApp: React.FC<EditorAppProps> = ({ initialConfig = pergolaConfig, sceneAdapter }) => {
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

  const engineRef = useRef<BindingEngine | null>(null);
  const localSceneAdapter = useMemo(() => sceneAdapter || new MockScene(), [sceneAdapter]);
  const pricingEngine = useMemo(() => new PricingEngine(config), [config]);

  useEffect(() => {
    if (!engineRef.current) {
      engineRef.current = new BindingEngine(config, localSceneAdapter);
    } else {
      engineRef.current.config = config;
    }
  }, [config, localSceneAdapter]);

  useEffect(() => {
    if (engineRef.current) {
      for (const [fieldId, value] of Object.entries(fieldValues)) {
        if (engineRef.current.fields[fieldId] !== value) {
          engineRef.current.updateField(fieldId, value);
        }
      }
    }
  }, [fieldValues, config]);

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
      <div>
        <Preview3D config={config} fieldValues={fieldValues} />
        {config.pricing && (
          <PricingPanel
            priceResult={pricingEngine.compute(
              fieldValues,
              engineRef.current?.derived || {}
            )}
            currency={config.pricing.currency}
          />
        )}
      </div>
    </div>
  );
};

export default EditorApp;