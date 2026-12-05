import React, { useState, useEffect, useRef } from 'react';
import { z } from 'zod';
import {
  FieldSchema,
  ScaleByDimensionAction,
  RepeatModuleAction,
  ReflowLayoutAction,
  StretchGeometryAction,
  Binding,
  BindingAction,
  ScalarField as ScalarFieldType,
  BooleanField as BooleanFieldType,
  ColorField as ColorFieldType,
  DimensionField as DimensionFieldType,
  EnumField as EnumFieldType,
} from '@triad/config';
import { RepeatModuleBindingEditor } from './RepeatModuleBindingEditor';
import { LayoutBindingEditor } from './LayoutBindingEditor';
import { ExpressionEditor } from './ExpressionEditor';
import { ScalarField, BooleanField, ColorField, DimensionField, EnumField } from './Field';
import { CopyIcon, GitBranchIcon, PlusIcon, TrashIcon } from './Icons';

type Field = z.infer<typeof FieldSchema>;

const STAGES = ['pre', 'scale', 'layout', 'finalize'] as const;
export type StageName = (typeof STAGES)[number];

interface BindingEditorProps {
  binding: Binding | null;
  fields: Field[];
  fieldValue?: any;
  availableNodes?: string[];
  onUpdateBinding: (fieldId: string, updatedBinding: Partial<Binding>) => void;
  onCreateBinding: (binding: Binding) => void;
  onFieldValueChange?: (value: any) => void;
  selectedSceneNodes?: string[];
  onDeleteBinding?: (fieldId: string) => void;
  activeStage?: StageName;
  onActiveStageChange?: (stage: StageName) => void;
  availableAssets?: { id: string }[];
  showFlowGraph?: boolean;
  onToggleFlowGraph?: () => void;
}

function getDefaultActionForType(
  type: BindingAction['type'],
  fieldId: string,
  existingTarget: string[] = [],
  baseAssetId = 'model',
): BindingAction {
  switch (type) {
    case 'setColor':
      return {
        type: 'setColor',
        target: existingTarget,
        color: { var: `fields.${fieldId}` },
      };
    case 'setVisibility':
      return {
        type: 'setVisibility',
        target: existingTarget,
        value: { var: `fields.${fieldId}` },
      };
    case 'scaleByDimension':
      return {
        type: 'scaleByDimension',
        target: existingTarget,
        baseAssetId,
        axes: ['x'],
      };
    case 'transform':
      return {
        type: 'transform',
        target: existingTarget,
        scale: [{ var: `fields.${fieldId}` }, 1, 1],
      };
    case 'moveWithAnchor':
      return {
        type: 'moveWithAnchor',
        target: existingTarget,
        fromAnchor: 'anchor_bottom',
        toAnchor: 'anchor_top',
      };
    case 'repeatModule':
      return {
        type: 'repeatModule',
        prefabId: existingTarget[0] || 'module',
        targetContainer: 'root',
        axis: 'x',
        mode: 'fit',
        moduleLength: 0.2,
      };
    case 'reflowLayout':
      return {
        type: 'reflowLayout',
        target: existingTarget,
        layoutMode: 'linear',
        spacing: 0.5,
      };
    case 'stretchGeometry':
      return {
        type: 'stretchGeometry',
        target: existingTarget,
        axis: 'y',
        scaleExpr: { var: `fields.${fieldId}` },
      };
  }
}

const JsonFieldInput: React.FC<{
  name: string;
  value: any;
  onCommit: (parsed: any) => void;
  placeholder?: string;
}> = ({ name, value, onCommit, placeholder }) => {
  const [text, setText] = useState(() => (value !== undefined ? JSON.stringify(value) : ''));
  const [focused, setFocused] = useState(false);
  const [jsonError, setJsonError] = useState('');

  useEffect(() => {
    if (!focused) {
      setText(value !== undefined ? JSON.stringify(value) : '');
      setJsonError('');
    }
  }, [value, focused]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <input
        type="text"
        name={name}
        value={text}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const raw = e.target.value;
          setText(raw);
          if (!raw.trim()) {
            setJsonError('');
            onCommit(undefined);
            return;
          }
          try {
            const parsed = JSON.parse(raw);
            setJsonError('');
            onCommit(parsed);
          } catch {
            setJsonError('Invalid JSON');
          }
        }}
        className={`studio-input studio-input--mono ${jsonError ? 'studio-input--error' : ''}`}
      />
      {jsonError && (
        <span style={{ color: 'var(--studio-danger)', fontSize: '11px' }}>{jsonError}</span>
      )}
    </div>
  );
};

const TargetSelector: React.FC<{
  value: string[];
  availableNodes: string[];
  selectedSceneNodes?: string[];
  onChange: (value: string[]) => void;
}> = ({ value, availableNodes, selectedSceneNodes = [], onChange }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, []);

  const filteredNodes = availableNodes.filter(
    (node) => node.toLowerCase().includes(searchTerm.toLowerCase()) && !value.includes(node),
  );

  const addNode = (node: string) => {
    if (!value.includes(node)) {
      onChange([...value, node]);
    }
    setSearchTerm('');
  };

  const removeNode = (node: string) => {
    onChange(value.filter((v) => v !== node));
  };

  const unusedSelectedSceneNodes = selectedSceneNodes.filter((id) => id && !value.includes(id));

  return (
    <div ref={containerRef} className="target-selector">
      {value.length > 0 && (
        <div className="target-chips">
          {value.map((node) => (
            <span key={node} className="target-chip">
              {node}
              <button
                type="button"
                className="target-chip-remove"
                onClick={() => removeNode(node)}
                aria-label={`Remove ${node}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 4, alignItems: 'center', position: 'relative' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <input
            type="text"
            placeholder="Search nodes..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            className="studio-input"
          />
          {isOpen && (availableNodes.length > 0 || searchTerm) && (
            <ul className="target-dropdown">
              {filteredNodes.length > 0 ? (
                filteredNodes.map((node) => (
                  <li
                    key={node}
                    className="target-dropdown-item"
                    onClick={() => {
                      addNode(node);
                      setIsOpen(false);
                    }}
                  >
                    {node}
                  </li>
                ))
              ) : (
                <li
                  style={{
                    padding: '6px 8px',
                    color: 'var(--studio-text-muted)',
                    fontSize: '11.5px',
                  }}
                >
                  {availableNodes.length === 0 ? 'No 3D nodes detected yet' : 'No matching nodes'}
                </li>
              )}
            </ul>
          )}
        </div>

        {value.length > 0 && (
          <button
            type="button"
            className="studio-btn studio-btn--sm"
            onClick={() => onChange([])}
            title="Clear targets"
          >
            Clear
          </button>
        )}
      </div>

      {unusedSelectedSceneNodes.length > 0 && (
        <button
          type="button"
          className="studio-btn studio-btn--sm studio-btn--outline-primary"
          onClick={() => onChange([...value, ...unusedSelectedSceneNodes])}
        >
          + Use Selected Scene Nodes ({unusedSelectedSceneNodes.length})
        </button>
      )}
    </div>
  );
};

export const BindingEditor: React.FC<BindingEditorProps> = ({
  binding,
  fields,
  fieldValue,
  availableNodes = [],
  onUpdateBinding,
  onCreateBinding: _onCreateBinding,
  onFieldValueChange,
  selectedSceneNodes = [],
  onDeleteBinding,
  activeStage,
  onActiveStageChange,
  availableAssets = [],
  showFlowGraph,
  onToggleFlowGraph,
}) => {
  const [formData, setFormData] = useState<Partial<Binding> | null>(null);
  const [selectedStage, setSelectedStage] = useState<StageName>('finalize');
  const [confirmDeleteBinding, setConfirmDeleteBinding] = useState(false);

  useEffect(() => {
    setFormData(binding);
    setConfirmDeleteBinding(false);
  }, [binding]);

  // Auto-select first non-empty stage when switching bindings
  useEffect(() => {
    if (!binding) return;
    if (activeStage) {
      setSelectedStage(activeStage);
      return;
    }
    const firstNonEmpty = STAGES.find((stageName) =>
      binding.stages?.some((s) => s.name === stageName && s.actions.length > 0),
    );
    setSelectedStage(firstNonEmpty || 'finalize');
  }, [binding?.fieldId, activeStage]);

  const handleStageSelect = (stage: StageName) => {
    setSelectedStage(stage);
    onActiveStageChange?.(stage);
  };

  if (!binding) {
    return (
      <div className="studio-empty">
        <h3>Binding Editor</h3>
        <p>Select a binding to edit, or create a new one.</p>
      </div>
    );
  }

  const currentField = fields.find((f) => f.id === binding.fieldId);
  const defaultAssetId = availableAssets[0]?.id || 'model';

  const commitStages = (updatedStages: NonNullable<Binding['stages']>) => {
    const updatedBinding = { ...formData, stages: updatedStages };
    setFormData(updatedBinding);
    onUpdateBinding(binding.fieldId, { stages: updatedStages });
  };

  const updateAction = (actionIndex: number, newActionData: Partial<BindingAction>) => {
    if (!formData || !binding) return;

    const updatedStages = [...(formData.stages || [])];
    let stageIndex = updatedStages.findIndex((s) => s.name === selectedStage);

    if (stageIndex === -1) {
      updatedStages.push({ name: selectedStage, actions: [] });
      stageIndex = updatedStages.length - 1;
    }

    const updatedActions = [...updatedStages[stageIndex].actions];
    const currentAction = updatedActions[actionIndex] || {};

    if (newActionData.type && newActionData.type !== currentAction.type) {
      const existingTarget =
        'target' in currentAction && Array.isArray(currentAction.target)
          ? currentAction.target
          : [];
      updatedActions[actionIndex] = getDefaultActionForType(
        newActionData.type,
        binding.fieldId,
        existingTarget,
        defaultAssetId,
      );
    } else {
      updatedActions[actionIndex] = { ...currentAction, ...newActionData } as BindingAction;
    }

    updatedStages[stageIndex] = {
      ...updatedStages[stageIndex],
      actions: updatedActions,
    };

    commitStages(updatedStages);
  };

  const handleAddAction = () => {
    const updatedStages = [...(formData?.stages || [])];
    let stageIndex = updatedStages.findIndex((s) => s.name === selectedStage);
    if (stageIndex === -1) {
      updatedStages.push({ name: selectedStage, actions: [] });
      stageIndex = updatedStages.length - 1;
    }

    const initialType: BindingAction['type'] =
      currentField?.type === 'boolean'
        ? 'setVisibility'
        : currentField?.type === 'dimension'
          ? 'scaleByDimension'
          : currentField?.type === 'scalar'
            ? 'transform'
            : 'setColor';

    const defaultTargets =
      selectedSceneNodes.length > 0
        ? selectedSceneNodes
        : availableNodes.length > 0
          ? [availableNodes[0]]
          : [];

    const defaultAction = getDefaultActionForType(
      initialType,
      binding.fieldId,
      defaultTargets,
      defaultAssetId,
    );

    updatedStages[stageIndex] = {
      ...updatedStages[stageIndex],
      actions: [...updatedStages[stageIndex].actions, defaultAction],
    };

    commitStages(updatedStages);
  };

  const handleDuplicateAction = (actionIndex: number) => {
    const updatedStages = [...(formData?.stages || [])];
    const stageIndex = updatedStages.findIndex((s) => s.name === selectedStage);
    if (stageIndex === -1) return;
    const actions = [...updatedStages[stageIndex].actions];
    const cloned = JSON.parse(JSON.stringify(actions[actionIndex])) as BindingAction;
    actions.splice(actionIndex + 1, 0, cloned);
    updatedStages[stageIndex] = { ...updatedStages[stageIndex], actions };
    commitStages(updatedStages);
  };

  const handleDeleteAction = (actionIndex: number) => {
    const updatedStages = [...(formData?.stages || [])];
    const stageIndex = updatedStages.findIndex((s) => s.name === selectedStage);
    if (stageIndex === -1) return;
    const actions = updatedStages[stageIndex].actions.filter((_, i) => i !== actionIndex);
    updatedStages[stageIndex] = { ...updatedStages[stageIndex], actions };
    commitStages(updatedStages);
  };

  const handleAxisChange = (axis: 'x' | 'y' | 'z', actionIndex: number) => {
    const action = formData?.stages
      ?.find((s) => s.name === selectedStage)
      ?.actions?.[actionIndex] as ScaleByDimensionAction | undefined;
    if (action?.type !== 'scaleByDimension') return;

    const currentAxes = action.axes || [];
    const newAxes = currentAxes.includes(axis)
      ? currentAxes.filter((a) => a !== axis)
      : [...currentAxes, axis];

    updateAction(actionIndex, { axes: newAxes });
  };

  const fieldIdInput = `${binding.fieldId}-trigger`;
  const stageSelectId = `${fieldIdInput}-stage`;
  const actionsForSelectedStage =
    formData?.stages?.find((s) => s.name === selectedStage)?.actions || [];

  const getStageCount = (stageName: StageName) =>
    formData?.stages?.find((s) => s.name === stageName)?.actions?.length || 0;

  const renderFieldControl = () => {
    if (!currentField || !onFieldValueChange) return null;

    const commonProps = {
      value: fieldValue,
      onChange: onFieldValueChange,
    };

    switch (currentField.type) {
      case 'scalar':
        return <ScalarField field={currentField as ScalarFieldType} {...commonProps} />;
      case 'boolean':
        return <BooleanField field={currentField as BooleanFieldType} {...commonProps} />;
      case 'color':
        return <ColorField field={currentField as ColorFieldType} {...commonProps} />;
      case 'dimension':
        return <DimensionField field={currentField as DimensionFieldType} {...commonProps} />;
      case 'enum':
        return <EnumField field={currentField as EnumFieldType} {...commonProps} />;
      default:
        return <div>Unsupported field type: {(currentField as any).type}</div>;
    }
  };

  return (
    <div className="studio-panel">
      <div className="studio-panel-header">
        <div style={{ minWidth: 0 }}>
          <h2 className="studio-panel-title">
            Binding: {currentField?.label || binding.fieldId}
          </h2>
          <span
            style={{
              fontSize: '11px',
              color: 'var(--studio-text-muted)',
              fontFamily: 'monospace',
            }}
          >
            {binding.fieldId}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {onToggleFlowGraph && (
            <button
              type="button"
              className={`studio-btn studio-btn--sm ${showFlowGraph ? 'studio-btn--active' : ''}`}
              onClick={onToggleFlowGraph}
              title={showFlowGraph ? 'Hide flow graph' : 'Open visual flow graph'}
            >
              <GitBranchIcon size={12} />
              Graph
            </button>
          )}
          {onDeleteBinding &&
            (confirmDeleteBinding ? (
              <>
                <button
                  type="button"
                  className="studio-btn studio-btn--sm"
                  onClick={() => setConfirmDeleteBinding(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="studio-btn studio-btn--sm studio-btn--danger"
                  onClick={() => onDeleteBinding(binding.fieldId)}
                >
                  Confirm
                </button>
              </>
            ) : (
              <button
                type="button"
                className="studio-btn studio-btn--sm studio-btn--danger"
                onClick={() => setConfirmDeleteBinding(true)}
                title="Delete binding"
              >
                <TrashIcon size={12} />
              </button>
            ))}
        </div>
      </div>

      {/* Live Test Control */}
      {currentField && onFieldValueChange && (
        <div
          className="studio-section-card"
          style={{ background: '#f8fbff', borderColor: '#bfdbfe' }}
        >
          <h4 className="studio-section-card-title" style={{ color: '#1d4ed8' }}>
            Live Test Control
          </h4>
          {renderFieldControl()}
        </div>
      )}

      <form
        onSubmit={(e) => e.preventDefault()}
        style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        <div className="studio-field">
          <label htmlFor={fieldIdInput} className="studio-field-label">
            Field Trigger:
          </label>
          <input
            id={fieldIdInput}
            type="text"
            value={binding.fieldId}
            readOnly
            disabled
            className="studio-input studio-input--mono"
          />
        </div>

        <div className="studio-section-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <label htmlFor={stageSelectId} className="studio-field-label">
              Stage:
            </label>
            <select
              id={stageSelectId}
              value={selectedStage}
              onChange={(e) => handleStageSelect(e.target.value as StageName)}
              className="studio-select"
              style={{ width: 'auto', minWidth: 110 }}
            >
              {STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </select>
          </div>

          <div className="stage-pills">
            {STAGES.map((stage) => {
              const count = getStageCount(stage);
              const isActive = selectedStage === stage;
              return (
                <button
                  key={stage}
                  type="button"
                  className={`stage-pill ${isActive ? 'active' : ''}`}
                  onClick={() => handleStageSelect(stage)}
                >
                  <span>{stage}</span>
                  <span className="stage-pill-count">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        {actionsForSelectedStage.length === 0 ? (
          <div
            style={{
              padding: '14px 10px',
              textAlign: 'center',
              fontSize: '12px',
              color: 'var(--studio-text-muted)',
              border: '1px dashed var(--studio-border)',
              borderRadius: 'var(--studio-radius-lg)',
            }}
          >
            No actions in the <strong>{selectedStage}</strong> stage yet.
          </div>
        ) : (
          actionsForSelectedStage.map((action, index) => {
            const typeId = `${binding.fieldId}-${selectedStage}-${index}-type`;
            const targetId = `${binding.fieldId}-${selectedStage}-${index}-target`;
            const hasTarget = 'target' in action;

            return (
              <div key={index} className="action-card">
                <div className="action-card-header">
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--studio-text)' }}>
                    Action #{index + 1}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className="studio-btn studio-btn--sm studio-btn--icon studio-btn--ghost"
                      onClick={() => handleDuplicateAction(index)}
                      title="Duplicate action"
                    >
                      <CopyIcon size={12} />
                    </button>
                    <button
                      type="button"
                      className="studio-btn studio-btn--sm studio-btn--icon studio-btn--ghost"
                      onClick={() => handleDeleteAction(index)}
                      title="Delete action"
                    >
                      <TrashIcon size={12} />
                    </button>
                  </div>
                </div>

                <div className="action-card-body">
                  <div className="studio-field">
                    <label htmlFor={typeId} className="studio-field-label">
                      Action Type:
                    </label>
                    <select
                      id={typeId}
                      name="type"
                      value={action.type}
                      onChange={(e) => updateAction(index, { type: e.target.value as any })}
                      className="studio-select"
                    >
                      <option value="setColor">Set Color</option>
                      <option value="setVisibility">Set Visibility</option>
                      <option value="scaleByDimension">Scale by Dimension</option>
                      <option value="stretchGeometry">Stretch Geometry</option>
                      <option value="transform">Transform</option>
                      <option value="moveWithAnchor">Move with Anchor</option>
                      <option value="repeatModule">Repeat Module</option>
                      <option value="reflowLayout">Reflow Layout</option>
                    </select>
                  </div>

                  {hasTarget && (
                    <div className="studio-field">
                      <label htmlFor={targetId} className="studio-field-label">
                        Target Node(s):
                      </label>
                      <TargetSelector
                        value={(action as any).target || []}
                        availableNodes={availableNodes}
                        selectedSceneNodes={selectedSceneNodes}
                        onChange={(newTargets) => updateAction(index, { target: newTargets })}
                      />
                    </div>
                  )}

                  {action.type === 'setColor' && (
                    <div className="studio-field">
                      <label className="studio-field-label">Color Expression:</label>
                      <ExpressionEditor
                        initialValue={
                          typeof (action as any).color === 'object'
                            ? JSON.stringify((action as any).color, null, 2)
                            : (action as any).color
                        }
                        fields={fields}
                        currentFieldId={binding.fieldId}
                        onChange={(value) => updateAction(index, { color: value })}
                      />
                    </div>
                  )}

                  {action.type === 'setVisibility' && (
                    <div className="studio-field">
                      <label className="studio-field-label">Visibility Expression:</label>
                      <ExpressionEditor
                        initialValue={
                          typeof (action as any).value === 'object'
                            ? JSON.stringify((action as any).value, null, 2)
                            : String((action as any).value ?? '')
                        }
                        fields={fields}
                        currentFieldId={binding.fieldId}
                        onChange={(value) => updateAction(index, { value })}
                      />
                    </div>
                  )}

                  {action.type === 'scaleByDimension' && (
                    <>
                      <div className="studio-field">
                        <label className="studio-field-label">Base Asset ID:</label>
                        <input
                          type="text"
                          name="baseAssetId"
                          value={(action as ScaleByDimensionAction).baseAssetId || ''}
                          onChange={(e) => updateAction(index, { baseAssetId: e.target.value })}
                          className="studio-input studio-input--mono"
                        />
                      </div>
                      <div className="studio-field">
                        <span className="studio-field-label">Axes:</span>
                        <div className="studio-axis-pills">
                          {(['x', 'y', 'z'] as const).map((axis) => {
                            const active = (
                              (action as ScaleByDimensionAction).axes || []
                            ).includes(axis);
                            return (
                              <button
                                key={axis}
                                type="button"
                                className={`studio-axis-pill ${active ? 'active' : ''}`}
                                onClick={() => handleAxisChange(axis, index)}
                              >
                                {axis.toUpperCase()}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="studio-field">
                        <label className="studio-field-label">Anchor:</label>
                        <input
                          type="text"
                          name="anchor"
                          value={(action as ScaleByDimensionAction).anchor || ''}
                          onChange={(e) => updateAction(index, { anchor: e.target.value })}
                          className="studio-input"
                        />
                      </div>
                    </>
                  )}

                  {action.type === 'stretchGeometry' && (
                    <>
                      <div className="studio-field">
                        <span className="studio-field-label">Stretch Axis:</span>
                        <div className="studio-axis-pills">
                          {(['x', 'y', 'z'] as const).map((axis) => {
                            const active = (action as StretchGeometryAction).axis === axis;
                            return (
                              <button
                                key={axis}
                                type="button"
                                className={`studio-axis-pill ${active ? 'active' : ''}`}
                                onClick={() => updateAction(index, { axis })}
                              >
                                {axis.toUpperCase()}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="studio-field">
                        <label className="studio-field-label">Scale Expression:</label>
                        <ExpressionEditor
                          initialValue={
                            typeof (action as StretchGeometryAction).scaleExpr === 'object'
                              ? JSON.stringify((action as StretchGeometryAction).scaleExpr, null, 2)
                              : String((action as StretchGeometryAction).scaleExpr ?? '')
                          }
                          fields={fields}
                          currentFieldId={binding.fieldId}
                          onChange={(scaleExpr) => updateAction(index, { scaleExpr })}
                        />
                      </div>
                    </>
                  )}

                  {action.type === 'transform' && (
                    <>
                      <div className="studio-field">
                        <label className="studio-field-label">Translate [X, Y, Z] (JSON):</label>
                        <JsonFieldInput
                          name="translate"
                          value={(action as any).translate}
                          placeholder='[0, 0, 0]'
                          onCommit={(parsed) => updateAction(index, { translate: parsed })}
                        />
                      </div>
                      <div className="studio-field">
                        <label className="studio-field-label">Rotate [X, Y, Z] (JSON):</label>
                        <JsonFieldInput
                          name="rotate"
                          value={(action as any).rotate}
                          placeholder='[0, 0, 0]'
                          onCommit={(parsed) => updateAction(index, { rotate: parsed })}
                        />
                      </div>
                      <div className="studio-field">
                        <label className="studio-field-label">Scale [X, Y, Z] (JSON):</label>
                        <JsonFieldInput
                          name="scale"
                          value={(action as any).scale}
                          placeholder='[1, 1, 1]'
                          onCommit={(parsed) => updateAction(index, { scale: parsed })}
                        />
                      </div>
                    </>
                  )}

                  {action.type === 'moveWithAnchor' && (
                    <>
                      <div className="studio-grid-2">
                        <div className="studio-field">
                          <label className="studio-field-label">From Anchor:</label>
                          <input
                            type="text"
                            name="fromAnchor"
                            value={(action as any).fromAnchor || ''}
                            onChange={(e) => updateAction(index, { fromAnchor: e.target.value })}
                            className="studio-input"
                          />
                        </div>
                        <div className="studio-field">
                          <label className="studio-field-label">To Anchor:</label>
                          <input
                            type="text"
                            name="toAnchor"
                            value={(action as any).toAnchor || ''}
                            onChange={(e) => updateAction(index, { toAnchor: e.target.value })}
                            className="studio-input"
                          />
                        </div>
                      </div>
                      <div className="studio-field">
                        <label className="studio-field-label">Offset [X, Y, Z] (JSON):</label>
                        <JsonFieldInput
                          name="offset"
                          value={(action as any).offset}
                          placeholder='[0, 0, 0]'
                          onCommit={(parsed) => updateAction(index, { offset: parsed })}
                        />
                      </div>
                    </>
                  )}

                  {action.type === 'repeatModule' && (
                    <RepeatModuleBindingEditor
                      action={action as RepeatModuleAction}
                      onActionChange={(updatedAction) => updateAction(index, updatedAction)}
                    />
                  )}

                  {action.type === 'reflowLayout' && (
                    <LayoutBindingEditor
                      action={action as ReflowLayoutAction}
                      onActionChange={(updatedAction) => updateAction(index, updatedAction)}
                    />
                  )}
                </div>
              </div>
            );
          })
        )}

        <button
          type="button"
          onClick={handleAddAction}
          className="studio-btn studio-btn--outline-primary"
          style={{ width: '100%', padding: '7px 12px', borderStyle: 'dashed' }}
        >
          <PlusIcon size={13} />
          Add Action to {selectedStage}
        </button>
      </form>
    </div>
  );
};
