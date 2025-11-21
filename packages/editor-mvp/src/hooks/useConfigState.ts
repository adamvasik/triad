import { useState, useEffect } from 'react';
import { z } from 'zod';
import { ConfigSchema, FieldSchema, BindingSchema } from '@triad/config';

type Config = z.infer<typeof ConfigSchema>;
type Field = z.infer<typeof FieldSchema>;
type Binding = z.infer<typeof BindingSchema>;

const initialConfig: Config = {
  meta: { id: 'new-config', name: 'New Configurator', version: '1.0' },
  assets: [],
  fields: [],
  bindings: [],
};

export const useConfigState = (defaultConfig: Config = initialConfig) => {
  const [config, setConfig] = useState<Config>(defaultConfig);
  const [fieldValues, setFieldValues] = useState<Record<string, any>>({});
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [editingType, setEditingType] = useState<'field' | 'binding' | null>(null);
  const [selectedMeshIds, setSelectedMeshIds] = useState<string[]>([]);

  // ReactFlow editor state
  const [reactFlowEditorVisible, setReactFlowEditorVisible] = useState(false);
  const [editingFieldForBindings, setEditingFieldForBindings] = useState<string | null>(null);
  const [isReactFlowFullScreen, setIsReactFlowFullScreen] = useState(false);

  // Initialize field values from config defaults
  useEffect(() => {
    const initialValues: Record<string, any> = {};
    for (const field of config.fields) {
      initialValues[field.id] = field.default;
    }
    setFieldValues(initialValues);
  }, [config.fields]);

  const selectItem = (type: 'field' | 'binding' | null, id: string | null) => {
    setEditingType(type);
    setSelectedItemId(id);
  };

  const addField = (field: Field) => {
    setConfig((prevConfig) => ({
      ...prevConfig,
      fields: [...prevConfig.fields, field],
    }));
  };

  const updateField = (fieldId: string, updatedField: Partial<Field>) => {
    setConfig((prevConfig) => ({
      ...prevConfig,
      fields: prevConfig.fields.map((f) =>
        f.id === fieldId ? ({ ...f, ...updatedField } as Field) : f
      ),
    }));
  };

  const updateFieldValue = (fieldId: string, value: any) => {
    setFieldValues((prev) => ({ ...prev, [fieldId]: value }));
    // Also update the default in the config for persistence
    updateField(fieldId, { default: value });
  };

  const addBinding = (binding: Binding) => {
    setConfig((prevConfig) => ({
      ...prevConfig,
      bindings: [...prevConfig.bindings, { ...binding, stages: [] }],
    }));
  };

  const updateBinding = (fieldId: string, updatedBinding: Partial<Binding>) => {
    setConfig((prevConfig) => ({
      ...prevConfig,
      bindings: prevConfig.bindings.map((b) =>
        b.fieldId === fieldId ? { ...b, ...updatedBinding } : b
      ),
    }));
  };

  const updateAssetNamedNodes = (assetId: string, nodeNames: string[]) => {
    setConfig(prevConfig => ({
      ...prevConfig,
      assets: (prevConfig.assets || []).map(asset => {
        if (asset.id === assetId) {
          const namedNodes = nodeNames.reduce((acc, name) => {
            acc[name] = name;
            return acc;
          }, {} as Record<string, string>);
          return { ...asset, namedNodes };
        }
        return asset;
      }),
    }));
  };

  const toggleMeshSelection = (meshId: string) => {
    setSelectedMeshIds(prev =>
      prev.includes(meshId)
        ? prev.filter(id => id !== meshId)
        : [...prev, meshId]
    );
  };

  // ReactFlow editor functions
  const showReactFlowEditor = (fieldId: string) => {
    setEditingFieldForBindings(fieldId);
    setReactFlowEditorVisible(true);
    setIsReactFlowFullScreen(false);
  };

  const hideReactFlowEditor = () => {
    setReactFlowEditorVisible(false);
    setEditingFieldForBindings(null);
    setIsReactFlowFullScreen(false);
  };

  const toggleReactFlowFullScreen = () => {
    setIsReactFlowFullScreen(prev => !prev);
  };

  const getBindingsForField = (fieldId: string): Binding[] => {
    return config.bindings.filter(b => b.fieldId === fieldId);
  };

  const updateBindingsForField = (fieldId: string, newBindings: Binding[]) => {
    setConfig(prevConfig => ({
      ...prevConfig,
      bindings: [
        ...prevConfig.bindings.filter(b => b.fieldId !== fieldId),
        ...newBindings,
      ],
    }));
  };

  const selectedField = editingType === 'field' ? config.fields.find((f) => f.id === selectedItemId) || null : null;
  const selectedBinding = editingType === 'binding' ? config.bindings.find((b) => b.fieldId === selectedItemId) || null : null;

  return {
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
    // ReactFlow editor
    reactFlowEditorVisible,
    editingFieldForBindings,
    isReactFlowFullScreen,
    showReactFlowEditor,
    hideReactFlowEditor,
    toggleReactFlowFullScreen,
    getBindingsForField,
    updateBindingsForField,
  };
};