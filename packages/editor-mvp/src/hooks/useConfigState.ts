import { useState, useEffect, useCallback, SetStateAction } from 'react';
import { z } from 'zod';
import { ConfigSchema, FieldSchema, BindingSchema } from '@triad/config';

type Config = z.infer<typeof ConfigSchema>;
type Field = z.infer<typeof FieldSchema>;
type Binding = z.infer<typeof BindingSchema>;

const MAX_HISTORY = 40;

const initialConfig: Config = {
  meta: { id: 'new-config', name: 'New Configurator', version: '1.0' },
  assets: [],
  fields: [],
  bindings: [],
};

function buildDefaults(fields: Field[]): Record<string, any> {
  const values: Record<string, any> = {};
  for (const field of fields) {
    values[field.id] = field.default;
  }
  return values;
}

export interface SetConfigOptions {
  recordHistory?: boolean;
  resetHistory?: boolean;
  resetFieldValues?: boolean;
}

export const useConfigState = (defaultConfig: Config = initialConfig) => {
  const [config, setConfigRaw] = useState<Config>(defaultConfig);
  const [past, setPast] = useState<Config[]>([]);
  const [future, setFuture] = useState<Config[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, any>>(() =>
    buildDefaults(defaultConfig.fields || []),
  );
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [editingType, setEditingType] = useState<'field' | 'binding' | null>(null);
  const [selectedMeshIds, setSelectedMeshIds] = useState<string[]>([]);
  const [isDirty, setIsDirty] = useState(false);

  // ReactFlow editor state
  const [reactFlowEditorVisible, setReactFlowEditorVisible] = useState(false);
  const [editingFieldForBindings, setEditingFieldForBindings] = useState<string | null>(null);
  const [isReactFlowFullScreen, setIsReactFlowFullScreen] = useState(false);

  // Merge defaults when fields are added/removed without wiping active slider values
  useEffect(() => {
    setFieldValues((prev) => {
      const prevKeys = Object.keys(prev);
      const allPresent =
        prevKeys.length === config.fields.length &&
        config.fields.every((field) => prev[field.id] !== undefined);
      if (allPresent) return prev;

      const next: Record<string, any> = {};
      for (const field of config.fields) {
        next[field.id] = prev[field.id] !== undefined ? prev[field.id] : field.default;
      }
      return next;
    });
  }, [config.fields]);

  const markClean = useCallback(() => {
    setIsDirty(false);
  }, []);

  const setConfig = useCallback(
    (action: SetStateAction<Config>, options: SetConfigOptions = {}) => {
      const { recordHistory = true, resetHistory: shouldResetHistory = false, resetFieldValues: shouldResetValues = false } = options;

      setConfigRaw((prev) => {
        const next = typeof action === 'function' ? action(prev) : action;
        if (next === prev) return prev;

        if (shouldResetHistory) {
          setPast([]);
          setFuture([]);
          setIsDirty(false);
        } else if (recordHistory) {
          setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), prev]);
          setFuture([]);
          setIsDirty(true);
        }

        if (shouldResetValues) {
          setFieldValues(buildDefaults(next.fields || []));
        }

        return next;
      });
    },
    [],
  );

  const loadConfig = useCallback(
    (nextConfig: Config) => {
      setConfig(nextConfig, { resetHistory: true, resetFieldValues: true });
      setIsDirty(false);
      setSelectedItemId(null);
      setEditingType(null);
      setSelectedMeshIds([]);
    },
    [setConfig],
  );

  const resetHistory = useCallback(() => {
    setPast([]);
    setFuture([]);
  }, []);

  const undo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setConfigRaw((current) => {
        setFuture((f) => [current, ...f.slice(0, MAX_HISTORY - 1)]);
        return previous;
      });
      setIsDirty(true);
      return prevPast.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setConfigRaw((current) => {
        setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), current]);
        return next;
      });
      setIsDirty(true);
      return prevFuture.slice(1);
    });
  }, []);

  const selectItem = useCallback((type: 'field' | 'binding' | null, id: string | null) => {
    setEditingType(type);
    setSelectedItemId(id);
  }, []);

  const addField = useCallback(
    (field: Field) => {
      setConfig((prevConfig) => ({
        ...prevConfig,
        fields: [...prevConfig.fields, field],
      }));
    },
    [setConfig],
  );

  const updateField = useCallback(
    (fieldId: string, updatedField: Partial<Field>) => {
      setConfig((prevConfig) => ({
        ...prevConfig,
        fields: prevConfig.fields.map((f) =>
          f.id === fieldId ? ({ ...f, ...updatedField } as Field) : f,
        ),
      }));
    },
    [setConfig],
  );

  const deleteField = useCallback(
    (fieldId: string) => {
      setConfig((prevConfig) => ({
        ...prevConfig,
        fields: prevConfig.fields.filter((f) => f.id !== fieldId),
        bindings: prevConfig.bindings.filter((b) => b.fieldId !== fieldId),
      }));
      setSelectedItemId((curr) => {
        if (curr === fieldId) {
          setEditingType(null);
          return null;
        }
        return curr;
      });
    },
    [setConfig],
  );

  const updateFieldValue = useCallback((fieldId: string, value: any) => {
    setFieldValues((prev) => ({ ...prev, [fieldId]: value }));
  }, []);

  const resetFieldValues = useCallback(() => {
    setFieldValues(buildDefaults(config.fields));
  }, [config.fields]);

  const addBinding = useCallback(
    (binding: Binding) => {
      setConfig((prevConfig) => ({
        ...prevConfig,
        bindings: [...prevConfig.bindings, { ...binding, stages: binding.stages || [] }],
      }));
    },
    [setConfig],
  );

  const updateBinding = useCallback(
    (fieldId: string, updatedBinding: Partial<Binding>) => {
      setConfig((prevConfig) => ({
        ...prevConfig,
        bindings: prevConfig.bindings.map((b) =>
          b.fieldId === fieldId ? { ...b, ...updatedBinding } : b,
        ),
      }));
    },
    [setConfig],
  );

  const deleteBinding = useCallback(
    (fieldId: string) => {
      setConfig((prevConfig) => ({
        ...prevConfig,
        bindings: prevConfig.bindings.filter((b) => b.fieldId !== fieldId),
      }));
      setSelectedItemId((curr) => {
        if (curr === fieldId && editingType === 'binding') {
          setEditingType(null);
          return null;
        }
        return curr;
      });
    },
    [setConfig, editingType],
  );

  const updateMeta = useCallback(
    (patch: Partial<Config['meta']>) => {
      setConfig((prevConfig) => ({
        ...prevConfig,
        meta: { ...prevConfig.meta, ...patch },
      }));
    },
    [setConfig],
  );

  const updateAssetNamedNodes = useCallback(
    (assetId: string, nodeNames: string[]) => {
      setConfig(
        (prevConfig) => {
          const assets = prevConfig.assets || [];
          const targetAsset = assets.find((a) => a.id === assetId);
          if (!targetAsset) return prevConfig;

          const existingNamedNodes = targetAsset.namedNodes;
          const uniqueNames = Array.from(new Set(nodeNames));
          if (
            existingNamedNodes &&
            Object.keys(existingNamedNodes).length === uniqueNames.length &&
            uniqueNames.every((name) => existingNamedNodes[name] === name)
          ) {
            return prevConfig;
          }

          return {
            ...prevConfig,
            assets: assets.map((asset) => {
              if (asset.id === assetId) {
                const namedNodes = uniqueNames.reduce(
                  (acc, name) => {
                    acc[name] = name;
                    return acc;
                  },
                  {} as Record<string, string>,
                );
                return { ...asset, namedNodes };
              }
              return asset;
            }),
          };
        },
        { recordHistory: false },
      );
    },
    [setConfig],
  );

  const toggleMeshSelection = useCallback((meshId: string) => {
    setSelectedMeshIds((prev) =>
      prev.includes(meshId) ? prev.filter((id) => id !== meshId) : [...prev, meshId],
    );
  }, []);

  const clearMeshSelection = useCallback(() => {
    setSelectedMeshIds([]);
  }, []);

  // ReactFlow editor functions
  const showReactFlowEditor = useCallback((fieldId: string) => {
    setEditingFieldForBindings(fieldId);
    setReactFlowEditorVisible(true);
    setIsReactFlowFullScreen(false);
  }, []);

  const hideReactFlowEditor = useCallback(() => {
    setReactFlowEditorVisible(false);
    setEditingFieldForBindings(null);
    setIsReactFlowFullScreen(false);
  }, []);

  const toggleReactFlowFullScreen = useCallback(() => {
    setIsReactFlowFullScreen((prev) => !prev);
  }, []);

  const getBindingsForField = useCallback(
    (fieldId: string): Binding[] => {
      return config.bindings.filter((b) => b.fieldId === fieldId);
    },
    [config.bindings],
  );

  const updateBindingsForField = useCallback(
    (fieldId: string, newBindings: Binding[]) => {
      setConfig((prevConfig) => ({
        ...prevConfig,
        bindings: [
          ...prevConfig.bindings.filter((b) => b.fieldId !== fieldId),
          ...newBindings,
        ],
      }));
    },
    [setConfig],
  );

  const selectedField =
    editingType === 'field' ? config.fields.find((f) => f.id === selectedItemId) || null : null;
  const selectedBinding =
    editingType === 'binding'
      ? config.bindings.find((b) => b.fieldId === selectedItemId) || null
      : null;

  return {
    config,
    setConfig,
    loadConfig,
    fieldValues,
    selectedField,
    selectedBinding,
    editingType,
    selectItem,
    addField,
    updateField,
    deleteField,
    updateFieldValue,
    resetFieldValues,
    addBinding,
    updateBinding,
    deleteBinding,
    updateMeta,
    updateAssetNamedNodes,
    selectedMeshIds,
    toggleMeshSelection,
    clearMeshSelection,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    resetHistory,
    isDirty,
    markClean,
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
