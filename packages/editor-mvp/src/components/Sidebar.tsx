import React, { useMemo, useRef, useState } from 'react';
import { Config, Field, Binding, ConfigSchema } from '@triad/config';
import {
  BoxIcon,
  DownloadIcon,
  GitBranchIcon,
  LayersIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  TrashIcon,
  UploadIcon,
} from './Icons';

interface SidebarProps {
  config: Config;
  editingType: 'field' | 'binding' | null;
  selectedItemId: string | null | undefined;
  onSelectItem: (type: 'field' | 'binding', id: string) => void;
  onAddField: (field: Field) => void;
  onAddBinding: (binding: Binding) => void;
  onLoadConfig: (config: Config) => void;
  onGenerateConfig: () => void;
  inspectorContent?: React.ReactNode;
  selectedMeshCount?: number;
  onDeleteField?: (id: string) => void;
  onDeleteBinding?: (fieldId: string) => void;
  onNotify?: (msg: string, type?: 'info' | 'error' | 'success') => void;
  availableNodeNames?: string[];
}

type FieldTypeOption = Field['type'];

const STAGE_DOT_COLORS: Record<string, string> = {
  pre: '#9333ea',
  scale: '#3b82f6',
  layout: '#10b981',
  finalize: '#f59e0b',
};

function slugifyFieldId(label: string, existingIds: Set<string>): string {
  const base =
    label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'field';

  if (!existingIds.has(base)) return base;
  let counter = 2;
  while (existingIds.has(`${base}_${counter}`)) {
    counter += 1;
  }
  return `${base}_${counter}`;
}

function createFieldForType(id: string, label: string, type: FieldTypeOption): Field {
  switch (type) {
    case 'dimension':
      return {
        id,
        label,
        type: 'dimension',
        default: 3,
        min: 1,
        max: 10,
        step: 0.1,
        unit: 'm',
        axes: ['x'],
      };
    case 'scalar':
      return {
        id,
        label,
        type: 'scalar',
        default: 1,
        min: 0,
        max: 10,
        step: 0.1,
        control: 'input-slider',
      };
    case 'enum':
      return {
        id,
        label,
        type: 'enum',
        options: ['Option A', 'Option B'],
        default: 'Option A',
      };
    case 'boolean':
      return {
        id,
        label,
        type: 'boolean',
        default: true,
      };
    case 'color':
    default:
      return {
        id,
        label,
        type: 'color',
        default: '#3b82f6',
        control: 'picker',
      };
  }
}

function createDefaultBindingForField(
  field: Field,
  baseAssetId: string,
  defaultTargets: string[],
): Binding {
  switch (field.type) {
    case 'color':
      return {
        fieldId: field.id,
        stages: [
          {
            name: 'finalize',
            actions: [
              {
                type: 'setColor',
                target: defaultTargets,
                color: { var: `fields.${field.id}` },
              },
            ],
          },
        ],
      };
    case 'boolean':
      return {
        fieldId: field.id,
        stages: [
          {
            name: 'finalize',
            actions: [
              {
                type: 'setVisibility',
                target: defaultTargets,
                value: { var: `fields.${field.id}` },
              },
            ],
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
                target: defaultTargets,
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
                target: defaultTargets,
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
        stages: [
          {
            name: 'finalize',
            actions: [
              {
                type: 'setVisibility',
                target: defaultTargets,
                value: true,
              },
            ],
          },
        ],
      };
  }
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
  inspectorContent,
  selectedMeshCount = 0,
  onDeleteField,
  onDeleteBinding,
  onNotify,
  availableNodeNames = [],
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<'config' | 'scene'>('config');
  const [searchQuery, setSearchQuery] = useState('');

  // Inline Field Creator
  const [creatingField, setCreatingField] = useState(false);
  const [newFieldLabel, setNewFieldLabel] = useState('');
  const [newFieldType, setNewFieldType] = useState<FieldTypeOption>('dimension');

  // Inline Binding Creator
  const [creatingBinding, setCreatingBinding] = useState(false);
  const [newBindingFieldId, setNewBindingFieldId] = useState('');

  // Generate Confirmation
  const [confirmGenerate, setConfirmGenerate] = useState(false);

  const fieldMap = useMemo(() => {
    const map = new Map<string, Field>();
    config.fields.forEach((f) => map.set(f.id, f));
    return map;
  }, [config.fields]);

  const boundFieldIds = useMemo(
    () => new Set(config.bindings.map((b) => b.fieldId)),
    [config.bindings],
  );

  const query = searchQuery.trim().toLowerCase();
  const filteredFields = useMemo(
    () =>
      config.fields.filter(
        (f) =>
          !query ||
          f.label.toLowerCase().includes(query) ||
          f.id.toLowerCase().includes(query) ||
          f.type.toLowerCase().includes(query),
      ),
    [config.fields, query],
  );

  const filteredBindings = useMemo(
    () =>
      config.bindings.filter((b) => {
        if (!query) return true;
        const field = fieldMap.get(b.fieldId);
        return (
          b.fieldId.toLowerCase().includes(query) ||
          (field?.label || '').toLowerCase().includes(query)
        );
      }),
    [config.bindings, fieldMap, query],
  );

  const notify = (msg: string, type: 'info' | 'error' | 'success' = 'info') => {
    if (onNotify) {
      onNotify(msg, type);
    }
  };

  const handleOpenCreateField = () => {
    setNewFieldLabel('');
    setNewFieldType('dimension');
    setCreatingField(true);
    setCreatingBinding(false);
  };

  const handleSubmitNewField = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newFieldLabel.trim() || 'New Field';
    const existingIds = new Set(config.fields.map((f) => f.id));
    const id = slugifyFieldId(label, existingIds);
    const field = createFieldForType(id, label, newFieldType);
    onAddField(field);
    onSelectItem('field', field.id);
    setCreatingField(false);
    setNewFieldLabel('');
  };

  const handleOpenCreateBinding = () => {
    if (config.fields.length === 0) {
      notify('Create a field before adding a 3D binding.', 'error');
      return;
    }
    const unbound = config.fields.find((f) => !boundFieldIds.has(f.id));
    setNewBindingFieldId((unbound || config.fields[0]).id);
    setCreatingBinding(true);
    setCreatingField(false);
  };

  const handleSubmitNewBinding = (e: React.FormEvent) => {
    e.preventDefault();
    const targetField = fieldMap.get(newBindingFieldId) || config.fields[0];
    if (!targetField) return;
    if (boundFieldIds.has(targetField.id)) {
      onSelectItem('binding', targetField.id);
      setCreatingBinding(false);
      return;
    }
    const baseAssetId = config.assets?.[0]?.id || 'model';
    const defaultTargets = availableNodeNames.length > 0 ? [availableNodeNames[0]] : [];
    const newBinding = createDefaultBindingForField(targetField, baseAssetId, defaultTargets);
    onAddBinding(newBinding);
    onSelectItem('binding', targetField.id);
    setCreatingBinding(false);
  };

  const handleQuickJumpToBinding = (e: React.MouseEvent, field: Field) => {
    e.stopPropagation();
    if (boundFieldIds.has(field.id)) {
      onSelectItem('binding', field.id);
      return;
    }
    const baseAssetId = config.assets?.[0]?.id || 'model';
    const defaultTargets = availableNodeNames.length > 0 ? [availableNodeNames[0]] : [];
    onAddBinding(createDefaultBindingForField(field, baseAssetId, defaultTargets));
    onSelectItem('binding', field.id);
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
    notify('Exported configuration JSON', 'success');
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
          notify(`Loaded ${file.name}`, 'success');
        } else {
          notify(`Invalid configuration: ${validationResult.error.issues[0]?.message || 'Schema error'}`, 'error');
        }
      } catch (error) {
        notify(
          `Error reading file: ${error instanceof Error ? error.message : 'Unknown error'}`,
          'error',
        );
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const renderFieldSummary = (field: Field) => {
    if (field.type === 'color') {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span
            style={{
              width: 9,
              height: 9,
              borderRadius: '50%',
              background: field.default,
              border: '1px solid #cbd5e1',
              display: 'inline-block',
            }}
          />
          {field.default}
        </span>
      );
    }
    if (field.type === 'dimension' || field.type === 'scalar') {
      const unit = field.unit ? ` ${field.unit}` : '';
      return `${field.min ?? 0}–${field.max ?? '∞'}${unit}`;
    }
    if (field.type === 'enum') {
      return `${field.options.length} options`;
    }
    return field.default ? 'Default: On' : 'Default: Off';
  };

  const sortedFieldsForBinding = useMemo(() => {
    return [...config.fields].sort((a, b) => {
      const aBound = boundFieldIds.has(a.id) ? 1 : 0;
      const bBound = boundFieldIds.has(b.id) ? 1 : 0;
      return aBound - bBound;
    });
  }, [config.fields, boundFieldIds]);

  return (
    <div className="sidebar">
      {inspectorContent && (
        <div className="studio-tabs">
          <button
            type="button"
            className={`studio-tab ${activeTab === 'config' ? 'active' : ''}`}
            onClick={() => setActiveTab('config')}
          >
            <LayersIcon size={13} />
            Config
          </button>
          <button
            type="button"
            className={`studio-tab ${activeTab === 'scene' ? 'active' : ''}`}
            onClick={() => setActiveTab('scene')}
          >
            <BoxIcon size={13} />
            Scene
            {selectedMeshCount > 0 && (
              <span className="studio-badge studio-badge--dirty">{selectedMeshCount}</span>
            )}
          </button>
        </div>
      )}

      {activeTab === 'scene' && inspectorContent ? (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          {inspectorContent}
        </div>
      ) : (
        <>
          <div className="sidebar-search-bar">
            <div className="sidebar-search-wrap">
              <span className="sidebar-search-icon">
                <SearchIcon size={13} />
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter fields & bindings..."
                className="studio-input sidebar-search-input"
              />
            </div>
          </div>

          <div className="sidebar-content">
            {/* Fields Section */}
            <section>
              <div className="sidebar-section-header">
                <h3 className="sidebar-section-title">
                  Fields ({config.fields.length})
                </h3>
                <button
                  type="button"
                  className="studio-btn studio-btn--sm studio-btn--outline-primary"
                  onClick={handleOpenCreateField}
                >
                  <PlusIcon size={12} />
                  Add Field
                </button>
              </div>

              {creatingField && (
                <form className="sidebar-inline-card" onSubmit={handleSubmitNewField}>
                  <div className="studio-field">
                    <label className="studio-field-label" htmlFor="new-field-label">
                      Label
                    </label>
                    <input
                      id="new-field-label"
                      type="text"
                      autoFocus
                      placeholder="e.g. Roof Width"
                      value={newFieldLabel}
                      onChange={(e) => setNewFieldLabel(e.target.value)}
                      className="studio-input"
                    />
                  </div>
                  <div className="studio-field">
                    <label className="studio-field-label" htmlFor="new-field-type">
                      Type
                    </label>
                    <select
                      id="new-field-type"
                      value={newFieldType}
                      onChange={(e) => setNewFieldType(e.target.value as FieldTypeOption)}
                      className="studio-select"
                    >
                      <option value="dimension">Dimension (mm / m)</option>
                      <option value="scalar">Scalar Number</option>
                      <option value="enum">Dropdown Options</option>
                      <option value="color">Color / Material</option>
                      <option value="boolean">Toggle (Yes / No)</option>
                    </select>
                  </div>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="studio-btn studio-btn--sm"
                      onClick={() => setCreatingField(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="studio-btn studio-btn--sm studio-btn--primary">
                      Create
                    </button>
                  </div>
                </form>
              )}

              {filteredFields.length === 0 ? (
                <div
                  style={{
                    padding: '10px',
                    fontSize: '11.5px',
                    color: 'var(--studio-text-muted)',
                    border: '1px dashed var(--studio-border)',
                    borderRadius: 'var(--studio-radius)',
                    textAlign: 'center',
                  }}
                >
                  {config.fields.length === 0
                    ? 'No fields yet. Add one to expose customer controls.'
                    : 'No fields match your filter.'}
                </div>
              ) : (
                <ul className="sidebar-list" style={{ marginTop: creatingField ? 8 : 0 }}>
                  {filteredFields.map((field) => {
                    const isSelected = editingType === 'field' && selectedItemId === field.id;
                    const hasBinding = boundFieldIds.has(field.id);
                    return (
                      <li
                        key={field.id}
                        className={`sidebar-item ${isSelected ? 'selected' : ''}`}
                        onClick={() => onSelectItem('field', field.id)}
                      >
                        <div className="sidebar-item-main">
                          <div className="sidebar-item-title">{field.label}</div>
                          <div className="sidebar-item-meta">
                            <span className="studio-badge studio-badge--neutral">{field.type}</span>
                            <span>{renderFieldSummary(field)}</span>
                          </div>
                        </div>
                        <div className="sidebar-item-actions">
                          <button
                            type="button"
                            className={`studio-btn studio-btn--icon studio-btn--ghost ${
                              hasBinding ? 'studio-btn--active' : ''
                            }`}
                            title={hasBinding ? 'Edit 3D binding' : 'Create 3D binding'}
                            onClick={(e) => handleQuickJumpToBinding(e, field)}
                          >
                            <GitBranchIcon size={13} />
                          </button>
                          {onDeleteField && (
                            <button
                              type="button"
                              className="studio-btn studio-btn--icon studio-btn--ghost"
                              title={`Delete ${field.label}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteField(field.id);
                              }}
                            >
                              <TrashIcon size={13} />
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Bindings Section */}
            <section>
              <div className="sidebar-section-header">
                <h3 className="sidebar-section-title">
                  3D Bindings ({config.bindings.length})
                </h3>
                <button
                  type="button"
                  className="studio-btn studio-btn--sm studio-btn--outline-primary"
                  onClick={handleOpenCreateBinding}
                >
                  <PlusIcon size={12} />
                  Add Binding
                </button>
              </div>

              {creatingBinding && (
                <form className="sidebar-inline-card" onSubmit={handleSubmitNewBinding}>
                  <div className="studio-field">
                    <label className="studio-field-label" htmlFor="new-binding-field">
                      Bind to Field
                    </label>
                    <select
                      id="new-binding-field"
                      value={newBindingFieldId}
                      onChange={(e) => setNewBindingFieldId(e.target.value)}
                      className="studio-select"
                    >
                      {sortedFieldsForBinding.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label} ({f.type}){boundFieldIds.has(f.id) ? ' — existing' : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="studio-btn studio-btn--sm"
                      onClick={() => setCreatingBinding(false)}
                    >
                      Cancel
                    </button>
                    <button type="submit" className="studio-btn studio-btn--sm studio-btn--primary">
                      Bind
                    </button>
                  </div>
                </form>
              )}

              {filteredBindings.length === 0 ? (
                <div
                  style={{
                    padding: '10px',
                    fontSize: '11.5px',
                    color: 'var(--studio-text-muted)',
                    border: '1px dashed var(--studio-border)',
                    borderRadius: 'var(--studio-radius)',
                    textAlign: 'center',
                  }}
                >
                  {config.bindings.length === 0
                    ? 'No 3D bindings yet. Connect a field to 3D nodes.'
                    : 'No bindings match your filter.'}
                </div>
              ) : (
                <ul className="sidebar-list" style={{ marginTop: creatingBinding ? 8 : 0 }}>
                  {filteredBindings.map((binding, index) => {
                    const isSelected =
                      editingType === 'binding' && selectedItemId === binding.fieldId;
                    const linkedField = fieldMap.get(binding.fieldId);
                    const totalActions = (binding.stages || []).reduce(
                      (sum, st) => sum + st.actions.length,
                      0,
                    );
                    const nonEmptyStages = (binding.stages || []).filter(
                      (st) => st.actions.length > 0,
                    );
                    return (
                      <li
                        key={`${binding.fieldId}-${index}`}
                        className={`sidebar-item ${isSelected ? 'selected' : ''}`}
                        onClick={() => onSelectItem('binding', binding.fieldId)}
                      >
                        <div className="sidebar-item-main">
                          <div className="sidebar-item-title">
                            {linkedField?.label || binding.fieldId}
                          </div>
                          <div className="sidebar-item-meta">
                            <span>
                              {totalActions} {totalActions === 1 ? 'action' : 'actions'}
                            </span>
                            {nonEmptyStages.length > 0 && (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                {nonEmptyStages.map((st) => (
                                  <span
                                    key={st.name}
                                    title={`${st.name}: ${st.actions.length}`}
                                    style={{
                                      width: 7,
                                      height: 7,
                                      borderRadius: '50%',
                                      background: STAGE_DOT_COLORS[st.name] || '#64748b',
                                      display: 'inline-block',
                                    }}
                                  />
                                ))}
                              </span>
                            )}
                          </div>
                        </div>
                        {onDeleteBinding && (
                          <div className="sidebar-item-actions">
                            <button
                              type="button"
                              className="studio-btn studio-btn--icon studio-btn--ghost"
                              title={`Delete binding for ${linkedField?.label || binding.fieldId}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteBinding(binding.fieldId);
                              }}
                            >
                              <TrashIcon size={13} />
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Footer Utilities */}
          <div className="sidebar-footer">
            {confirmGenerate ? (
              <div className="sidebar-inline-card" style={{ marginTop: 0 }}>
                <span style={{ fontSize: '11.5px', fontWeight: 600 }}>
                  Replace fields &amp; bindings from 3D nodes?
                </span>
                <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="studio-btn studio-btn--sm"
                    onClick={() => setConfirmGenerate(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="studio-btn studio-btn--sm studio-btn--primary"
                    onClick={() => {
                      setConfirmGenerate(false);
                      onGenerateConfig();
                    }}
                  >
                    Confirm
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="sidebar-footer-row">
                  <button
                    type="button"
                    className="studio-btn studio-btn--sm"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <UploadIcon size={12} />
                    Import
                  </button>
                  <button type="button" className="studio-btn studio-btn--sm" onClick={handleExport}>
                    <DownloadIcon size={12} />
                    Export
                  </button>
                </div>
                <button
                  type="button"
                  className="studio-btn studio-btn--sm"
                  onClick={() => setConfirmGenerate(true)}
                  style={{ width: '100%' }}
                >
                  <SparklesIcon size={12} />
                  Auto-Generate from 3D Nodes
                </button>
              </>
            )}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              style={{ display: 'none' }}
              accept=".json"
            />
          </div>
        </>
      )}
    </div>
  );
};
