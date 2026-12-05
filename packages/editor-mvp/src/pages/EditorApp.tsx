import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sidebar } from '../components/Sidebar';
import { FieldEditor } from '../components/FieldEditor';
import { BindingEditor, StageName } from '../components/BindingEditor';
import { BindingEditorLayout } from '../components/BindingEditorLayout';
import { Preview3D } from '../components/Preview3D';
import { LiveFieldControls } from '../components/LiveFieldControls';
import { useConfigState } from '../hooks/useConfigState';
import {
  Config,
  ConfigSchema,
  ConfigStyle,
  BindingEngine,
  SceneAdapter,
  MockScene,
  PricingEngine,
  Binding,
  Field,
} from '@triad/config';
import { PricingPanel } from '../components/PricingPanel';
import { Inspector } from '../components/Inspector';
import { StyleEditor } from '../components/StyleEditor';
import { EditorLayout } from '../layouts/EditorLayout';
import {
  ExternalLinkIcon,
  GitBranchIcon,
  PanelLeftIcon,
  PanelRightIcon,
  PlayIcon,
  RedoIcon,
  RocketIcon,
  SaveIcon,
  SlidersIcon,
  UndoIcon,
  UploadIcon,
} from '../components/Icons';
import * as THREE from 'three';

export interface AvailableAsset {
  id: string;
  fileName: string;
  url: string;
  assetType?: string;
}

export interface EditorNotification {
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface EditorAppProps {
  initialConfig?: Config;
  sceneAdapter?: SceneAdapter;
  onConfigChange?: (config: Config) => void;
  onDirtyChange?: (dirty: boolean) => void;
  onSave?: (config: Config) => Promise<void> | void;
  onPublish?: (config: Config) => Promise<void> | void;
  onUploadAsset?: (file: File) => Promise<AvailableAsset>;
  availableAssets?: AvailableAsset[];
  saving?: boolean;
  configStatus?: string;
  publicPreviewUrl?: string;
  height?: string;
  headerPrefix?: React.ReactNode;
  notification?: EditorNotification | null;
}

const VALID_STAGES: ReadonlySet<string> = new Set(['pre', 'scale', 'layout', 'finalize']);

function createDefaultBindingForField(field: Field, baseAssetId: string, nodes: string[]): Binding {
  const target = nodes.length > 0 ? [nodes[0]] : [];
  switch (field.type) {
    case 'color':
      return {
        fieldId: field.id,
        stages: [
          {
            name: 'finalize',
            actions: [{ type: 'setColor', target, color: { var: `fields.${field.id}` } }],
          },
        ],
      };
    case 'boolean':
      return {
        fieldId: field.id,
        stages: [
          {
            name: 'finalize',
            actions: [{ type: 'setVisibility', target, value: { var: `fields.${field.id}` } }],
          },
        ],
      };
    case 'dimension':
      return {
        fieldId: field.id,
        stages: [
          {
            name: 'scale',
            actions: [
              {
                type: 'scaleByDimension',
                target,
                baseAssetId,
                axes: field.axes.length > 0 ? field.axes : ['x'],
              },
            ],
          },
        ],
      };
    case 'scalar':
      return {
        fieldId: field.id,
        stages: [
          {
            name: 'layout',
            actions: [
              {
                type: 'transform',
                target,
                scale: [
                  { var: `fields.${field.id}` },
                  { var: `fields.${field.id}` },
                  { var: `fields.${field.id}` },
                ],
              },
            ],
          },
        ],
      };
    case 'enum':
    default:
      return {
        fieldId: field.id,
        stages: [{ name: 'finalize', actions: [{ type: 'setVisibility', target, value: true }] }],
      };
  }
}

const EditorApp: React.FC<EditorAppProps> = ({
  initialConfig,
  sceneAdapter,
  onConfigChange,
  onDirtyChange,
  onSave,
  onPublish,
  onUploadAsset,
  availableAssets,
  saving = false,
  configStatus,
  publicPreviewUrl,
  height = '100dvh',
  headerPrefix,
  notification,
}) => {
  const {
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
    canUndo,
    canRedo,
    isDirty,
    markClean,
  } = useConfigState(initialConfig);

  const engineRef = useRef<BindingEngine | null>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);
  const localToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localSceneAdapter = useMemo(() => sceneAdapter || new MockScene(), [sceneAdapter]);
  const pricingEngine = useMemo(() => new PricingEngine(config), [config]);

  const [scene, setScene] = useState<THREE.Object3D | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [showFlowGraph, setShowFlowGraph] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false,
  );
  const [leftCollapsed, setLeftCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false,
  );
  const [rightCollapsed, setRightCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false,
  );
  const [rightTab, setRightTab] = useState<'properties' | 'live' | 'style'>('live');
  const [activeBindingStage, setActiveBindingStage] = useState<StageName | undefined>(undefined);
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [localNotification, setLocalNotification] = useState<EditorNotification | null>(null);
  const [availableNodeNames, setAvailableNodeNames] = useState<string[]>([]);

  const showLocalNotice = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      setLocalNotification({ message, type });
      if (localToastTimerRef.current) clearTimeout(localToastTimerRef.current);
      localToastTimerRef.current = setTimeout(() => setLocalNotification(null), 3200);
    },
    [],
  );

  useEffect(() => {
    return () => {
      if (localToastTimerRef.current) clearTimeout(localToastTimerRef.current);
    };
  }, []);

  // Sync external initialConfig updates only when switching to a different config ID/version
  const initialConfigId = initialConfig?.meta?.id;
  const initialConfigVersion = initialConfig?.meta?.version;
  const lastExternalKeyRef = useRef<string>(`${initialConfigId ?? ''}:${initialConfigVersion ?? ''}`);
  useEffect(() => {
    const nextKey = `${initialConfigId ?? ''}:${initialConfigVersion ?? ''}`;
    if (nextKey === lastExternalKeyRef.current) {
      return;
    }
    lastExternalKeyRef.current = nextKey;
    if (initialConfig) {
      loadConfig(initialConfig);
      setShowFlowGraph(false);
      setIsFullScreen(false);
    }
  }, [initialConfigId, initialConfigVersion, initialConfig, loadConfig]);

  useEffect(() => {
    onConfigChange?.(config);
  }, [config, onConfigChange]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => {
      const compact = window.innerWidth < 1024;
      setIsCompactViewport((prev) => {
        if (prev !== compact && compact) {
          setLeftCollapsed(true);
          setRightCollapsed(true);
        }
        return compact;
      });
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (editingType === 'field' || editingType === 'binding') {
      setRightTab('properties');
      setRightCollapsed(false);
      if (isCompactViewport) {
        setLeftCollapsed(true);
      }
    }
    if (editingType !== 'binding') {
      setShowFlowGraph(false);
      setIsFullScreen(false);
    }
  }, [editingType, selectedField?.id, selectedBinding?.fieldId, isCompactViewport]);

  useEffect(() => {
    setActiveBindingStage(undefined);
  }, [selectedBinding?.fieldId]);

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

  const handleSaveClick = useCallback(async () => {
    if (!onSave || saving) return;
    try {
      await onSave(config);
      markClean();
    } catch {
      // Preserve dirty state when save fails
    }
  }, [onSave, saving, config, markClean]);

  const handlePublishClick = useCallback(async () => {
    if (!onPublish || saving) return;
    try {
      await onPublish(config);
      markClean();
    } catch {
      // Preserve dirty state when publish fails
    }
  }, [onPublish, saving, config, markClean]);

  // Studio keyboard shortcuts: Ctrl/Cmd+S, Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z / Ctrl+Y
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 's' && onSave) {
        e.preventDefault();
        handleSaveClick();
        return;
      }

      const target = e.target as HTMLElement | null;
      const isTextTarget =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isTextTarget) return;

      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onSave, handleSaveClick, undo, redo]);

  const handleUpdateBindings = (updatedFieldBindings: Binding[]) => {
    if (!selectedBinding) return;

    const otherBindings = config.bindings.filter((b) => b.fieldId !== selectedBinding.fieldId);
    const newBindings = [...otherBindings, ...updatedFieldBindings];

    setConfig({
      ...config,
      bindings: newBindings,
    });
  };

  const handleEditOrCreateBinding = (fieldId: string) => {
    const existing = config.bindings.find((b) => b.fieldId === fieldId);
    if (existing) {
      selectItem('binding', fieldId);
      return;
    }
    const field = config.fields.find((f) => f.id === fieldId);
    if (!field) return;
    const baseAssetId = config.assets?.[0]?.id || 'model';
    addBinding(createDefaultBindingForField(field, baseAssetId, availableNodeNames));
    selectItem('binding', fieldId);
  };

  const handleAssetFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadAsset) return;
    setUploadingAsset(true);
    setUploadError(null);
    try {
      const uploaded = await onUploadAsset(file);
      setConfig((prev) => {
        const existingAssets = prev.assets || [];
        const updatedAssets =
          existingAssets.length > 0
            ? [
                {
                  ...existingAssets[0],
                  id: uploaded.id,
                  url: uploaded.url,
                  type: 'glb',
                },
                ...existingAssets.slice(1),
              ]
            : [
                {
                  id: uploaded.id,
                  type: 'glb',
                  url: uploaded.url,
                },
              ];
        return { ...prev, assets: updatedAssets };
      });
    } catch (err: any) {
      setUploadError(err?.response?.data?.message || err?.message || 'Failed to upload asset.');
    } finally {
      setUploadingAsset(false);
      e.target.value = '';
    }
  };

  const handleSelectExistingAsset = (assetId: string) => {
    const asset = availableAssets?.find((a) => a.id === assetId);
    if (!asset) return;
    setConfig((prev) => {
      const existingAssets = prev.assets || [];
      const updatedAssets =
        existingAssets.length > 0
          ? [
              { ...existingAssets[0], id: asset.id, url: asset.url, type: 'glb' },
              ...existingAssets.slice(1),
            ]
          : [{ id: asset.id, type: 'glb', url: asset.url }];
      return { ...prev, assets: updatedAssets };
    });
  };

  const handleGenerateConfig = () => {
    if (availableNodeNames.length === 0) {
      showLocalNotice('No 3D model loaded or no nodes detected yet.', 'error');
      return;
    }

    const namedNodes = availableNodeNames.reduce(
      (acc, name) => {
        acc[name] = name;
        return acc;
      },
      {} as Record<string, string>,
    );

    const currentAssetUrl = config.assets?.[0]?.url || '/pergola.glb';
    const currentAssetId = config.assets?.[0]?.id || 'model';

    const newConfig: Config = {
      meta: {
        id: config.meta?.id || 'generated_config',
        name: config.meta?.name || 'Generated Config',
        version: config.meta?.version || '1.0',
      },
      assets: [
        {
          id: currentAssetId,
          type: 'gltf',
          url: currentAssetUrl,
          namedNodes,
        },
      ],
      fields: [
        { id: 'visible', type: 'boolean', label: 'Visible', default: true },
        { id: 'scale', type: 'scalar', label: 'Scale', default: 1, min: 0.5, max: 3, step: 0.1 },
      ],
      bindings: [
        {
          fieldId: 'visible',
          stages: [
            {
              name: 'finalize',
              actions: [
                {
                  type: 'setVisibility',
                  target: availableNodeNames,
                  value: { var: 'fields.visible' },
                },
              ],
            },
          ],
        },
        {
          fieldId: 'scale',
          stages: [
            {
              name: 'layout',
              actions: [
                {
                  type: 'transform',
                  target: availableNodeNames,
                  scale: [
                    { var: 'fields.scale' },
                    { var: 'fields.scale' },
                    { var: 'fields.scale' },
                  ],
                },
              ],
            },
          ],
        },
      ],
      pricing: config.pricing,
    };

    setConfig(newConfig);
    selectItem(null, null);
    showLocalNotice(`Generated controls for ${availableNodeNames.length} nodes`, 'success');
  };

  const schemaIssues = useMemo(() => {
    const parsed = ConfigSchema.safeParse(config);
    return parsed.success
      ? []
      : parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`);
  }, [config]);

  const handleUpdateStyle = useCallback(
    (patch: Partial<ConfigStyle>) => {
      setConfig((prev) => ({
        ...prev,
        style: { ...(prev.style || {}), ...patch },
      }));
    },
    [setConfig],
  );

  const handleUpdateSkuTemplate = useCallback(
    (sku_template: string) => {
      setConfig((prev) => ({
        ...prev,
        pricing: {
          base_price_cents: prev.pricing?.base_price_cents ?? 0,
          currency: prev.pricing?.currency ?? 'EUR',
          rules: prev.pricing?.rules ?? [],
          ...(prev.pricing || {}),
          sku_template: sku_template || undefined,
        },
      }));
    },
    [setConfig],
  );

  const handleViewportSelectNode = useCallback(
    (nodeName: string, multi: boolean) => {
      if (!multi) {
        clearMeshSelection();
      }
      toggleMeshSelection(nodeName);
    },
    [clearMeshSelection, toggleMeshSelection],
  );

  const renderPropertyPanel = () => {
    if (rightTab === 'style') {
      return (
        <StyleEditor
          config={config}
          onUpdateStyle={handleUpdateStyle}
          onUpdateSkuTemplate={handleUpdateSkuTemplate}
        />
      );
    }

    if (rightTab === 'live' || !editingType) {
      return (
        <LiveFieldControls
          fields={config.fields}
          fieldValues={fieldValues}
          onFieldValueChange={updateFieldValue}
          onResetDefaults={resetFieldValues}
        />
      );
    }

    switch (editingType) {
      case 'field':
        return (
          <FieldEditor
            key={selectedField?.id}
            field={selectedField}
            allFields={config.fields}
            onUpdateField={updateField}
            onDeleteField={deleteField}
            hasBinding={
              selectedField
                ? config.bindings.some((b) => b.fieldId === selectedField.id)
                : false
            }
            onEditOrCreateBinding={handleEditOrCreateBinding}
          />
        );
      case 'binding':
        return (
          <BindingEditor
            binding={selectedBinding}
            fields={config.fields}
            fieldValue={selectedBinding ? fieldValues[selectedBinding.fieldId] : undefined}
            availableNodes={availableNodeNames}
            selectedSceneNodes={selectedMeshIds}
            availableAssets={config.assets}
            activeStage={activeBindingStage}
            onActiveStageChange={setActiveBindingStage}
            showFlowGraph={showFlowGraph}
            onToggleFlowGraph={() => setShowFlowGraph((v) => !v)}
            onUpdateBinding={updateBinding}
            onCreateBinding={addBinding}
            onDeleteBinding={deleteBinding}
            onFieldValueChange={
              selectedBinding
                ? (val) => updateFieldValue(selectedBinding.fieldId, val)
                : undefined
            }
          />
        );
      default:
        return (
          <LiveFieldControls
            fields={config.fields}
            fieldValues={fieldValues}
            onFieldValueChange={updateFieldValue}
            onResetDefaults={resetFieldValues}
          />
        );
    }
  };

  const preview3D = (
    <Preview3D
      config={config}
      fieldValues={fieldValues}
      onUpdateAsset={updateAssetNamedNodes}
      onModelNodesDetected={setAvailableNodeNames}
      onSceneReady={setScene}
      onSelectNode={handleViewportSelectNode}
      selectedMeshIds={selectedMeshIds}
    />
  );

  const mainContent =
    editingType === 'binding' && selectedBinding && showFlowGraph ? (
      <BindingEditorLayout
        fieldId={selectedBinding.fieldId}
        bindings={config.bindings}
        fields={config.fields}
        preview3D={preview3D}
        isFullScreen={isFullScreen}
        onUpdateBindings={handleUpdateBindings}
        onToggleFullScreen={() => setIsFullScreen((v) => !v)}
        onClose={() => {
          setShowFlowGraph(false);
          setIsFullScreen(false);
        }}
        fieldValues={fieldValues}
        onFieldValueChange={updateFieldValue}
        onSelectStage={(stage) => {
          if (VALID_STAGES.has(stage)) {
            setActiveBindingStage(stage as StageName);
          }
        }}
      />
    ) : (
      preview3D
    );

  const activeToast: EditorNotification | null =
    (uploadError ? { type: 'error', message: uploadError } : null) ||
    notification ||
    localNotification;

  const topBar = (
    <>
      {/* Left: Switcher + Title + Status */}
      <div className="editor-topbar-group editor-topbar-left">
        <button
          type="button"
          className={`studio-btn studio-btn--icon ${!leftCollapsed ? 'studio-btn--active' : ''}`}
          onClick={() => {
            setLeftCollapsed((v) => {
              const next = !v;
              if (!next && isCompactViewport) {
                setRightCollapsed(true);
              }
              return next;
            });
          }}
          title={leftCollapsed ? 'Show left explorer' : 'Hide left explorer'}
          aria-label={leftCollapsed ? 'Show left explorer' : 'Hide left explorer'}
        >
          <PanelLeftIcon size={14} />
        </button>

        {headerPrefix}

        <input
          type="text"
          aria-label="Configurator Name"
          value={config.meta?.name || ''}
          onChange={(e) => updateMeta({ name: e.target.value })}
          className="studio-title-input"
          placeholder="Configurator Name"
        />

        {configStatus && (
          <span
            className={`studio-badge ${
              configStatus === 'PUBLISHED' ? 'studio-badge--published' : 'studio-badge--draft'
            }`}
          >
            {configStatus}
          </span>
        )}

        {isDirty && (onSave || onPublish) && (
          <span className="studio-badge studio-badge--dirty">Unsaved</span>
        )}
      </div>

      {/* Center / Right: History, Assets, Graph, Actions */}
      <div className="editor-topbar-group editor-topbar-right">
        {activeToast && (
          <span
            className={`studio-toast ${
              activeToast.type === 'error'
                ? 'studio-toast--error'
                : activeToast.type === 'success'
                  ? 'studio-toast--success'
                  : ''
            }`}
          >
            {activeToast.message}
          </span>
        )}

        <div style={{ display: 'inline-flex', gap: 3 }}>
          <button
            type="button"
            className="studio-btn studio-btn--icon"
            disabled={!canUndo}
            onClick={undo}
            title="Undo (Ctrl+Z)"
          >
            <UndoIcon size={13} />
          </button>
          <button
            type="button"
            className="studio-btn studio-btn--icon"
            disabled={!canRedo}
            onClick={redo}
            title="Redo (Ctrl+Y)"
          >
            <RedoIcon size={13} />
          </button>
        </div>

        {availableAssets && availableAssets.length > 0 && (
          <select
            aria-label="Select 3D Asset"
            value={config.assets?.[0]?.id || ''}
            onChange={(e) => handleSelectExistingAsset(e.target.value)}
            className="studio-select studio-asset-select"
          >
            <option value="" disabled>
              Select 3D Asset...
            </option>
            {availableAssets.map((asset) => (
              <option key={asset.id} value={asset.id}>
                {asset.fileName}
              </option>
            ))}
          </select>
        )}

        {onUploadAsset && (
          <>
            <input
              ref={assetInputRef}
              type="file"
              accept=".glb,.gltf"
              style={{ display: 'none' }}
              onChange={handleAssetFileSelected}
            />
            <button
              type="button"
              onClick={() => assetInputRef.current?.click()}
              disabled={uploadingAsset}
              className="studio-btn"
              title="Upload .GLB or .GLTF asset"
            >
              <UploadIcon size={13} />
              <span className="studio-btn-label-sm-hide">
                {uploadingAsset ? 'Uploading...' : 'Upload .GLB'}
              </span>
            </button>
          </>
        )}

        {editingType === 'binding' && selectedBinding && (
          <button
            type="button"
            className={`studio-btn ${showFlowGraph ? 'studio-btn--active' : ''}`}
            onClick={() => setShowFlowGraph((v) => !v)}
            title="Toggle visual binding flow graph"
          >
            <GitBranchIcon size={13} />
            <span className="studio-btn-label-sm-hide">Flow Graph</span>
          </button>
        )}

        {publicPreviewUrl && (
          <a
            href={publicPreviewUrl}
            target="_blank"
            rel="noreferrer"
            className="studio-btn"
            title="Open live customer view"
          >
            <ExternalLinkIcon size={13} />
            <span className="studio-btn-label-sm-hide">Customer View</span>
          </a>
        )}

        {schemaIssues.length > 0 && (
          <span
            title={schemaIssues.join('\n')}
            style={{
              fontSize: 11,
              fontWeight: 600,
              padding: '3px 8px',
              borderRadius: 999,
              backgroundColor: '#fee2e2',
              color: '#b91c1c',
            }}
          >
            {schemaIssues.length} schema issue{schemaIssues.length > 1 ? 's' : ''}
          </span>
        )}

        {onSave && (
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveClick}
            className="studio-btn studio-btn--outline-primary"
            title="Save Draft (Ctrl+S)"
          >
            <SaveIcon size={13} />
            {saving ? 'Saving...' : 'Save Draft'}
          </button>
        )}

        {onPublish && (
          <button
            type="button"
            disabled={saving}
            onClick={handlePublishClick}
            className="studio-btn studio-btn--primary"
          >
            <RocketIcon size={13} />
            Publish Live
          </button>
        )}

        <button
          type="button"
          className={`studio-btn studio-btn--icon ${!rightCollapsed ? 'studio-btn--active' : ''}`}
          onClick={() => {
            setRightCollapsed((v) => {
              const next = !v;
              if (!next && isCompactViewport) {
                setLeftCollapsed(true);
              }
              return next;
            });
          }}
          title={rightCollapsed ? 'Show right inspector' : 'Hide right inspector'}
          aria-label={rightCollapsed ? 'Show right inspector' : 'Hide right inspector'}
        >
          <PanelRightIcon size={14} />
        </button>
      </div>
    </>
  );

  const inspectorPanel = (
    <Inspector
      scene={scene}
      selectedNodes={selectedMeshIds}
      onToggleNode={toggleMeshSelection}
      onClearSelection={clearMeshSelection}
    />
  );

  return (
    <EditorLayout
      height={height}
      topBar={topBar}
      leftCollapsed={leftCollapsed}
      rightCollapsed={rightCollapsed}
      isCompactViewport={isCompactViewport}
      onCloseLeft={() => setLeftCollapsed(true)}
      onCloseRight={() => setRightCollapsed(true)}
      sidebar={
        <Sidebar
          config={config}
          onSelectItem={selectItem}
          onAddField={addField}
          onAddBinding={addBinding}
          onLoadConfig={(next) => {
            loadConfig(next);
          }}
          onGenerateConfig={handleGenerateConfig}
          editingType={editingType}
          selectedItemId={selectedField?.id || selectedBinding?.fieldId}
          inspectorContent={inspectorPanel}
          selectedMeshCount={selectedMeshIds.length}
          onDeleteField={deleteField}
          onDeleteBinding={deleteBinding}
          onNotify={showLocalNotice}
          availableNodeNames={availableNodeNames}
        />
      }
      main={mainContent}
      properties={
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
          <div className="studio-tabs">
            <button
              type="button"
              className={`studio-tab ${rightTab === 'live' ? 'active' : ''}`}
              onClick={() => setRightTab('live')}
            >
              <PlayIcon size={12} />
              Live Controls
            </button>
            <button
              type="button"
              className={`studio-tab ${rightTab === 'properties' ? 'active' : ''}`}
              onClick={() => setRightTab('properties')}
            >
              <SlidersIcon size={12} />
              Properties
            </button>
            <button
              type="button"
              className={`studio-tab ${rightTab === 'style' ? 'active' : ''}`}
              onClick={() => setRightTab('style')}
            >
              <RocketIcon size={12} />
              Style
            </button>
          </div>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>{renderPropertyPanel()}</div>
        </div>
      }
      bottomPanel={
        config.pricing ? (
          <PricingPanel
            priceResult={pricingEngine.compute(fieldValues, engineRef.current?.derived || {})}
            currency={config.pricing.currency}
          />
        ) : undefined
      }
    />
  );
};

export default EditorApp;
