import React, { useState, useEffect } from 'react';
import { Field, DimensionField, ScalarField } from '@triad/config';
import { CheckIcon, CopyIcon, GitBranchIcon, TrashIcon } from './Icons';
import { ConditionBuilder } from './ConditionBuilder';

interface FieldEditorProps {
  field: Field | null;
  allFields?: Field[];
  onUpdateField: (fieldId: string, updatedField: Partial<Field>) => void;
  onDeleteField?: (fieldId: string) => void;
  hasBinding?: boolean;
  onEditOrCreateBinding?: (fieldId: string) => void;
}

function buildTypeConversionPatch(
  current: Partial<Field>,
  nextType: Field['type'],
): Partial<Field> {
  const numDefault = typeof current.default === 'number' ? current.default : 1;
  switch (nextType) {
    case 'color':
      return {
        type: 'color',
        default:
          typeof current.default === 'string' && /^#[0-9a-fA-F]{6}$/.test(current.default)
            ? current.default
            : '#3b82f6',
        control: 'picker',
      };
    case 'boolean':
      return {
        type: 'boolean',
        default: Boolean(current.default),
      };
    case 'enum': {
      const existingOpts = (current as any).options;
      const options =
        Array.isArray(existingOpts) && existingOpts.length > 0
          ? existingOpts
          : ['Option A', 'Option B'];
      return {
        type: 'enum',
        options,
        default: options.includes(String(current.default)) ? String(current.default) : options[0],
      };
    }
    case 'dimension':
      return {
        type: 'dimension',
        default: numDefault,
        min: (current as any).min ?? 0.5,
        max: (current as any).max ?? 10,
        step: (current as any).step ?? 0.1,
        unit: (current as any).unit ?? 'm',
        axes: Array.isArray((current as any).axes) && (current as any).axes.length > 0
          ? (current as any).axes
          : ['x'],
      };
    case 'scalar':
    default:
      return {
        type: 'scalar',
        default: numDefault,
        min: (current as any).min ?? 0,
        max: (current as any).max ?? 10,
        step: (current as any).step ?? 0.1,
        control: (current as any).control ?? 'input-slider',
      };
  }
}

export const FieldEditor: React.FC<FieldEditorProps> = ({
  field,
  allFields = [],
  onUpdateField,
  onDeleteField,
  hasBinding,
  onEditOrCreateBinding,
}) => {
  const [formData, setFormData] = useState<Partial<Field> | null>(null);
  const [enumDraft, setEnumDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    if (field) {
      setFormData(field);
      if (field.type === 'enum') {
        setEnumDraft((field.options || []).join(', '));
      } else {
        setEnumDraft('');
      }
    } else {
      setFormData(null);
      setEnumDraft('');
    }
  }, [field]);

  if (!field) {
    return (
      <div className="studio-empty">
        <h3>Property Panel</h3>
        <p>Select a field to edit its properties.</p>
      </div>
    );
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    const isCheckbox = type === 'checkbox';
    const isNumber = type === 'number';
    let finalValue: any = value;
    if (isCheckbox) {
      finalValue = (e.target as HTMLInputElement).checked;
    } else if (isNumber) {
      finalValue = value === '' ? undefined : parseFloat(value);
    }

    const updatedField = { ...formData, [name]: finalValue };
    setFormData(updatedField);
    onUpdateField(field.id, { [name]: finalValue });
  };

  const handleUpdate = (updated: Partial<Field>) => {
    const updatedData = { ...formData, ...updated } as Partial<Field>;
    setFormData(updatedData);
    onUpdateField(field.id, updated);
  };

  const handleTypeChange = (nextType: Field['type']) => {
    if (!formData || nextType === formData.type) return;
    const patch = buildTypeConversionPatch(formData, nextType);
    handleUpdate(patch);
  };

  const handleAxisToggle = (axis: 'x' | 'y' | 'z') => {
    const currentAxes = ((formData as Partial<DimensionField>)?.axes || []) as ('x' | 'y' | 'z')[];
    const nextAxes = currentAxes.includes(axis)
      ? currentAxes.filter((a) => a !== axis)
      : [...currentAxes, axis];
    handleUpdate({ axes: nextAxes } as Partial<DimensionField>);
  };

  const handleCopyId = () => {
    navigator.clipboard?.writeText(field.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1600);
  };

  const renderFieldInputs = () => {
    const defaultInputId = `${field.id}-default`;
    switch (formData?.type) {
      case 'color': {
        const colorVal = (formData.default as string) || '#ffffff';
        return (
          <>
            <div className="studio-field">
              <label htmlFor={defaultInputId} className="studio-field-label">
                Default Value:
              </label>
              <div className="studio-color-row">
                <div className="studio-color-swatch">
                  <input
                    id={defaultInputId}
                    type="color"
                    name="default"
                    value={colorVal}
                    onChange={handleChange}
                  />
                </div>
                <input
                  type="text"
                  aria-label="Default hex color"
                  value={colorVal}
                  onChange={(e) => handleUpdate({ default: e.target.value })}
                  className="studio-input studio-input--mono"
                  style={{ textTransform: 'uppercase' }}
                />
              </div>
            </div>
            <div className="studio-field">
              <label htmlFor={`${field.id}-color-control`} className="studio-field-label">
                Control Style:
              </label>
              <select
                id={`${field.id}-color-control`}
                name="control"
                value={(formData as any).control ?? 'picker'}
                onChange={handleChange}
                className="studio-select"
              >
                <option value="picker">Color Picker</option>
                <option value="texture">Material Swatches</option>
              </select>
            </div>
          </>
        );
      }
      case 'boolean':
        return (
          <div className="studio-field">
            <label htmlFor={defaultInputId} className="studio-field-label">
              Default Value:
            </label>
            <label className="studio-switch-row" htmlFor={defaultInputId}>
              <input
                id={defaultInputId}
                type="checkbox"
                name="default"
                checked={!!formData.default}
                onChange={handleChange}
                className="studio-checkbox"
              />
              <span style={{ fontSize: 12, color: 'var(--studio-text-secondary)' }}>
                {formData.default ? 'Enabled by default' : 'Disabled by default'}
              </span>
            </label>
          </div>
        );
      case 'enum': {
        const optionsId = `${field.id}-options`;
        const enumData = formData as Partial<Extract<Field, { type: 'enum' }>>;
        const commitEnumDraft = (raw: string) => {
          const options = raw
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const nextDefault = options.includes(enumData.default || '')
            ? enumData.default
            : options[0] || '';
          setFormData({ ...formData, options, default: nextDefault });
          onUpdateField(field.id, { options, default: nextDefault });
        };
        return (
          <>
            <div className="studio-field">
              <label htmlFor={optionsId} className="studio-field-label">
                Options (comma-separated):
              </label>
              <input
                id={optionsId}
                type="text"
                name="options"
                value={enumDraft}
                onChange={(e) => setEnumDraft(e.target.value)}
                onBlur={() => commitEnumDraft(enumDraft)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitEnumDraft(enumDraft);
                  }
                }}
                className="studio-input"
              />
            </div>
            <div className="studio-field">
              <label htmlFor={defaultInputId} className="studio-field-label">
                Default Value:
              </label>
              <select
                id={defaultInputId}
                name="default"
                value={enumData.default || ''}
                onChange={handleChange}
                className="studio-select"
              >
                {(enumData.options || []).map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </>
        );
      }
      case 'scalar': {
        const scalarData = formData as Partial<ScalarField>;
        return (
          <>
            <div className="studio-grid-2">
              <div className="studio-field">
                <label htmlFor={defaultInputId} className="studio-field-label">
                  Default Value:
                </label>
                <input
                  id={defaultInputId}
                  type="number"
                  step="any"
                  name="default"
                  value={scalarData.default ?? 0}
                  onChange={handleChange}
                  className="studio-input"
                />
              </div>
              <div className="studio-field">
                <label htmlFor={`${field.id}-unit`} className="studio-field-label">
                  Unit:
                </label>
                <input
                  id={`${field.id}-unit`}
                  type="text"
                  name="unit"
                  placeholder="e.g. m, cm, %"
                  value={scalarData.unit ?? ''}
                  onChange={handleChange}
                  className="studio-input"
                />
              </div>
            </div>
            <div className="studio-grid-2">
              <div className="studio-field">
                <label htmlFor={`${field.id}-min`} className="studio-field-label">
                  Min:
                </label>
                <input
                  id={`${field.id}-min`}
                  type="number"
                  step="any"
                  name="min"
                  value={scalarData.min ?? ''}
                  onChange={handleChange}
                  className="studio-input"
                />
              </div>
              <div className="studio-field">
                <label htmlFor={`${field.id}-max`} className="studio-field-label">
                  Max:
                </label>
                <input
                  id={`${field.id}-max`}
                  type="number"
                  step="any"
                  name="max"
                  value={scalarData.max ?? ''}
                  onChange={handleChange}
                  className="studio-input"
                />
              </div>
            </div>
            <div className="studio-grid-2">
              <div className="studio-field">
                <label htmlFor={`${field.id}-step`} className="studio-field-label">
                  Step:
                </label>
                <input
                  id={`${field.id}-step`}
                  type="number"
                  step="any"
                  name="step"
                  value={scalarData.step ?? ''}
                  onChange={handleChange}
                  className="studio-input"
                />
              </div>
              <div className="studio-field">
                <label htmlFor={`${field.id}-control`} className="studio-field-label">
                  Control:
                </label>
                <select
                  id={`${field.id}-control`}
                  name="control"
                  value={scalarData.control ?? 'input-slider'}
                  onChange={handleChange}
                  className="studio-select"
                >
                  <option value="input-slider">Input + Slider</option>
                  <option value="slider">Slider</option>
                  <option value="input">Input</option>
                </select>
              </div>
            </div>
          </>
        );
      }
      case 'dimension': {
        const dimData = formData as Partial<DimensionField>;
        return (
          <>
            <div className="studio-grid-2">
              <div className="studio-field">
                <label htmlFor={defaultInputId} className="studio-field-label">
                  Default Value:
                </label>
                <input
                  id={defaultInputId}
                  type="number"
                  step="any"
                  name="default"
                  value={dimData.default ?? 0}
                  onChange={handleChange}
                  className="studio-input"
                />
              </div>
              <div className="studio-field">
                <label htmlFor={`${field.id}-unit`} className="studio-field-label">
                  Unit:
                </label>
                <input
                  id={`${field.id}-unit`}
                  type="text"
                  name="unit"
                  placeholder="e.g. m, mm"
                  value={dimData.unit ?? ''}
                  onChange={handleChange}
                  className="studio-input"
                />
              </div>
            </div>
            <div className="studio-grid-2">
              <div className="studio-field">
                <label htmlFor={`${field.id}-min`} className="studio-field-label">
                  Min:
                </label>
                <input
                  id={`${field.id}-min`}
                  type="number"
                  step="any"
                  name="min"
                  value={dimData.min ?? ''}
                  onChange={handleChange}
                  className="studio-input"
                />
              </div>
              <div className="studio-field">
                <label htmlFor={`${field.id}-max`} className="studio-field-label">
                  Max:
                </label>
                <input
                  id={`${field.id}-max`}
                  type="number"
                  step="any"
                  name="max"
                  value={dimData.max ?? ''}
                  onChange={handleChange}
                  className="studio-input"
                />
              </div>
            </div>
            <div className="studio-field">
              <label htmlFor={`${field.id}-step`} className="studio-field-label">
                Step:
              </label>
              <input
                id={`${field.id}-step`}
                type="number"
                step="any"
                name="step"
                value={dimData.step ?? ''}
                onChange={handleChange}
                className="studio-input"
              />
            </div>
            <div className="studio-field">
              <span className="studio-field-label">Target Axes:</span>
              <div className="studio-axis-pills">
                {(['x', 'y', 'z'] as const).map((axis) => {
                  const active = (dimData.axes || []).includes(axis);
                  return (
                    <button
                      key={axis}
                      type="button"
                      className={`studio-axis-pill ${active ? 'active' : ''}`}
                      onClick={() => handleAxisToggle(axis)}
                    >
                      {axis.toUpperCase()}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        );
      }
      default:
        return null;
    }
  };

  const idInputId = `${field.id}-id`;
  const labelInputId = `${field.id}-label`;
  const typeInputId = `${field.id}-type`;

  return (
    <div className="studio-panel">
      <div className="studio-panel-header">
        <div style={{ minWidth: 0 }}>
          <h2 className="studio-panel-title">{field.label}</h2>
          <span className="studio-badge studio-badge--neutral" style={{ marginTop: 4 }}>
            {field.type} field
          </span>
        </div>
        {onDeleteField && (
          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
            {confirmDelete ? (
              <>
                <button
                  type="button"
                  className="studio-btn studio-btn--sm"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="studio-btn studio-btn--sm studio-btn--danger"
                  onClick={() => onDeleteField(field.id)}
                >
                  Confirm
                </button>
              </>
            ) : (
              <button
                type="button"
                className="studio-btn studio-btn--sm studio-btn--danger"
                onClick={() => setConfirmDelete(true)}
                title="Delete field"
              >
                <TrashIcon size={12} />
                Delete
              </button>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => e.preventDefault()}
        style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        <div className="studio-section-card">
          <h4 className="studio-section-card-title">General</h4>
          <div className="studio-field">
            <label htmlFor={idInputId} className="studio-field-label">
              ID:
            </label>
            <div style={{ display: 'flex', gap: 4 }}>
              <input
                id={idInputId}
                type="text"
                name="id"
                value={formData?.id || ''}
                readOnly
                disabled
                className="studio-input studio-input--mono"
                style={{ minWidth: 0, flex: 1 }}
              />
              <button
                type="button"
                className="studio-btn studio-btn--icon"
                onClick={handleCopyId}
                title="Copy field ID"
              >
                {copiedId ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
              </button>
            </div>
          </div>

          <div className="studio-field">
            <label htmlFor={labelInputId} className="studio-field-label">
              Label:
            </label>
            <input
              id={labelInputId}
              type="text"
              name="label"
              value={formData?.label || ''}
              onChange={handleChange}
              className="studio-input"
            />
          </div>

          <div className="studio-field">
            <label htmlFor={typeInputId} className="studio-field-label">
              Field Type:
            </label>
            <select
              id={typeInputId}
              value={formData?.type || field.type}
              onChange={(e) => handleTypeChange(e.target.value as Field['type'])}
              className="studio-select"
            >
              <option value="dimension">Dimension</option>
              <option value="scalar">Scalar</option>
              <option value="enum">Enum</option>
              <option value="color">Color</option>
              <option value="boolean">Boolean</option>
            </select>
          </div>
        </div>

        <div className="studio-section-card">
          <h4 className="studio-section-card-title">Value &amp; Constraints</h4>
          {renderFieldInputs()}
        </div>

        <div className="studio-section-card">
          <h4 className="studio-section-card-title">Customer Storefront</h4>
          <div className="studio-field">
            <label htmlFor={`${field.id}-stepGroup`} className="studio-field-label">
              Step Group (Wizard):
            </label>
            <input
              id={`${field.id}-stepGroup`}
              type="text"
              name="stepGroup"
              placeholder="e.g. Dimensions, Roof, Finish"
              value={(formData as any)?.stepGroup || ''}
              onChange={handleChange}
              className="studio-input"
            />
          </div>
          <div className="studio-field">
            <label htmlFor={`${field.id}-description`} className="studio-field-label">
              Description:
            </label>
            <input
              id={`${field.id}-description`}
              type="text"
              name="description"
              placeholder="Helper text for customers"
              value={(formData as any)?.description || ''}
              onChange={handleChange}
              className="studio-input"
            />
          </div>
          <ConditionBuilder
            currentFieldId={field.id}
            allFields={allFields}
            value={(formData as any)?.visibilityRule}
            onChange={(visibilityRule) => handleUpdate({ visibilityRule } as any)}
          />
        </div>

        {onEditOrCreateBinding && (
          <button
            type="button"
            className="studio-btn studio-btn--outline-primary"
            onClick={() => onEditOrCreateBinding(field.id)}
            style={{ width: '100%', padding: '7px 12px' }}
          >
            <GitBranchIcon size={13} />
            {hasBinding ? 'Edit 3D Binding →' : '+ Create 3D Binding'}
          </button>
        )}
      </form>
    </div>
  );
};
