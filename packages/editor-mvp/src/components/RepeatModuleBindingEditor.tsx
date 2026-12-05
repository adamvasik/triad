import React, { useEffect, useState } from 'react';
import { RepeatModuleAction } from '@triad/config';

interface RepeatModuleBindingEditorProps {
  action: RepeatModuleAction;
  onActionChange: (updatedAction: RepeatModuleAction) => void;
}

const formatExprValue = (v: unknown): string => {
  if (v === undefined || v === null) return '';
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
};

export const RepeatModuleBindingEditor: React.FC<RepeatModuleBindingEditorProps> = ({
  action,
  onActionChange,
}) => {
  const [moduleLengthDraft, setModuleLengthDraft] = useState(() =>
    formatExprValue(action.moduleLength),
  );
  const [spacingDraft, setSpacingDraft] = useState(() => formatExprValue(action.spacing));
  const [countExprDraft, setCountExprDraft] = useState(() => formatExprValue(action.countExpr));
  const [countError, setCountError] = useState('');

  useEffect(() => {
    setModuleLengthDraft(formatExprValue(action.moduleLength));
    setSpacingDraft(formatExprValue(action.spacing));
    setCountExprDraft(formatExprValue(action.countExpr));
    setCountError('');
  }, [action]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    onActionChange({ ...action, [name]: value });
  };

  const handleExprOrNumberChange = (
    field: 'moduleLength' | 'spacing',
    raw: string,
    setDraft: (v: string) => void,
  ) => {
    setDraft(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      onActionChange({ ...action, [field]: undefined });
      return;
    }
    if (trimmed.startsWith('{')) {
      try {
        onActionChange({ ...action, [field]: JSON.parse(trimmed) });
      } catch {
        // allow typing incomplete JSON
      }
      return;
    }
    const num = Number(trimmed);
    if (Number.isFinite(num)) {
      onActionChange({ ...action, [field]: num });
    }
  };

  const handleCountExprChange = (raw: string) => {
    setCountExprDraft(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setCountError('');
      onActionChange({ ...action, countExpr: undefined });
      return;
    }
    try {
      const parsedValue = JSON.parse(trimmed);
      setCountError('');
      onActionChange({ ...action, countExpr: parsedValue });
    } catch {
      setCountError('Invalid JSON');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="studio-grid-2">
        <div className="studio-field">
          <label className="studio-field-label">Prefab ID:</label>
          <input
            type="text"
            name="prefabId"
            value={action.prefabId || ''}
            onChange={handleInputChange}
            className="studio-input studio-input--mono"
          />
        </div>
        <div className="studio-field">
          <label className="studio-field-label">Target Container:</label>
          <input
            type="text"
            name="targetContainer"
            value={action.targetContainer || ''}
            onChange={handleInputChange}
            className="studio-input studio-input--mono"
          />
        </div>
      </div>

      <div className="studio-grid-2">
        <div className="studio-field">
          <label className="studio-field-label">Axis:</label>
          <select
            name="axis"
            value={action.axis || 'x'}
            onChange={handleInputChange}
            className="studio-select"
          >
            <option value="x">X</option>
            <option value="y">Y</option>
            <option value="z">Z</option>
          </select>
        </div>
        <div className="studio-field">
          <label className="studio-field-label">Mode:</label>
          <select
            name="mode"
            value={action.mode || 'fit'}
            onChange={handleInputChange}
            className="studio-select"
          >
            <option value="fit">Fit</option>
            <option value="fixed">Fixed</option>
          </select>
        </div>
      </div>

      <div className="studio-grid-2">
        <div className="studio-field">
          <label className="studio-field-label">Module Length:</label>
          <input
            type="text"
            name="moduleLength"
            value={moduleLengthDraft}
            onChange={(e) =>
              handleExprOrNumberChange('moduleLength', e.target.value, setModuleLengthDraft)
            }
            className="studio-input studio-input--mono"
          />
        </div>
        <div className="studio-field">
          <label className="studio-field-label">Spacing:</label>
          <input
            type="text"
            name="spacing"
            value={spacingDraft}
            onChange={(e) => handleExprOrNumberChange('spacing', e.target.value, setSpacingDraft)}
            className="studio-input studio-input--mono"
          />
        </div>
      </div>

      <div className="studio-field">
        <label className="studio-field-label">Count Expression (JSON):</label>
        <input
          type="text"
          name="countExpr"
          value={countExprDraft}
          onChange={(e) => handleCountExprChange(e.target.value)}
          className={`studio-input studio-input--mono ${countError ? 'studio-input--error' : ''}`}
        />
        {countError && (
          <span style={{ color: 'var(--studio-danger)', fontSize: '11px' }}>{countError}</span>
        )}
      </div>
    </div>
  );
};
