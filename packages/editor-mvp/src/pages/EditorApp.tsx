import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sidebar } from '../components/Sidebar';
import { FieldEditor } from '../components/FieldEditor';
import { BindingEditor } from '../components/BindingEditor';
import { Preview3D } from '../components/Preview3D';
import { useConfigState } from '../hooks/useConfigState';
import { LiveFieldControls } from '../components/LiveFieldControls';
import { Config, BindingEngine, SceneAdapter, MockScene, PricingEngine } from '@triad/config';
import { PricingPanel } from '../components/PricingPanel';
import { Inspector } from '../components/Inspector';
import { EditorLayout } from '../layouts/EditorLayout';
import * as THREE from 'three';

interface EditorAppProps {
  initialConfig?: Config;
  sceneAdapter?: SceneAdapter;
}

const EditorApp: React.FC<EditorAppProps> = ({ initialConfig, sceneAdapter }) => {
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
    updateAssetNamedNodes,
    selectedMeshIds,
    toggleMeshSelection,
  } = useConfigState(initialConfig);

  const engineRef = useRef<BindingEngine | null>(null);
  const localSceneAdapter = useMemo(() => sceneAdapter || new MockScene(), [sceneAdapter]);
  const pricingEngine = useMemo(() => new PricingEngine(config), [config]);

  const [scene, setScene] = useState<THREE.Object3D | null>(null);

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

  const [availableNodeNames, setAvailableNodeNames] = React.useState<string[]>([]);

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
            fieldValue={selectedBinding ? fieldValues[selectedBinding.fieldId] : undefined}
            availableNodes={availableNodeNames}
            onUpdateBinding={updateBinding}
            onCreateBinding={addBinding}
            onFieldValueChange={selectedBinding ? (value) => updateFieldValue(selectedBinding.fieldId, value) : undefined}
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

  const handleGenerateConfig = () => {
    if (availableNodeNames.length === 0) {
      alert('No model loaded or no nodes detected yet.');
      return;
    }

    const namedNodes = availableNodeNames.reduce((acc, name) => {
      acc[name] = name;
      return acc;
    }, {} as Record<string, string>);

    const newConfig: Config = {
      meta: {
        id: 'generated_config',
        name: 'Generated Config',
        version: '1.0',
      },
      assets: [
        {
          id: 'model',
          type: 'gltf',
          url: '/pergola.glb', // Using the hardcoded URL from Preview3D for now
          namedNodes: namedNodes,
        },
      ],
      fields: [
        { id: 'visible', type: 'boolean', label: 'Visible', default: true },
        { id: 'scale', type: 'scalar', label: 'Scale', default: 1 },
      ],
      bindings: [
        {
          fieldId: 'visible',
          stages: [{
            name: 'finalize',
            actions: [
              { type: 'setVisibility', target: availableNodeNames, value: { var: 'fields.visible' } }
            ]
          }]
        },
        {
          fieldId: 'scale',
          stages: [{
            name: 'layout', // Changed from 'transform' to 'layout' to match allowed values
            actions: [
              {
                type: 'transform',
                target: availableNodeNames,
                scale: [{ var: 'fields.scale' }, { var: 'fields.scale' }, { var: 'fields.scale' }]
              }
            ]
          }]
        }
      ],
    };

    setConfig(newConfig);
  };

  return (
    <EditorLayout
      sidebar={
        <Sidebar
          config={config}
          onSelectItem={selectItem}
          onAddField={addField}
          onAddBinding={addBinding}
          onLoadConfig={setConfig}
          onGenerateConfig={handleGenerateConfig}
          editingType={editingType}
          selectedItemId={selectedField?.id || selectedBinding?.fieldId}
        />
      }
      main={
        <Preview3D
          config={config}
          fieldValues={fieldValues}
          onUpdateAsset={updateAssetNamedNodes}
          onModelNodesDetected={setAvailableNodeNames}
          onSceneReady={setScene}
        />
      }
      properties={
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <div style={{ padding: '1rem', borderBottom: '1px solid #ccc' }}>
            <h2>Live Controls</h2>
            <LiveFieldControls fields={config.fields} fieldValues={fieldValues} onUpdateFieldValue={updateFieldValue} />
          </div>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {renderPropertyPanel()}
          </div>
        </div>
      }
      inspector={
        <Inspector
          scene={scene}
          selectedNodes={selectedMeshIds}
          onToggleNode={toggleMeshSelection}
        />
      }
      bottomPanel={
        config.pricing ? (
          <PricingPanel
            priceResult={pricingEngine.compute(
              fieldValues,
              engineRef.current?.derived || {}
            )}
            currency={config.pricing.currency}
          />
        ) : undefined
      }
    />
  );
};

export default EditorApp;