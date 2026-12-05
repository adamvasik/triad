import React, { useEffect, useState } from 'react';
import { Field } from '@triad/config';

interface ExpressionEditorProps {
  initialValue: string;
  onChange: (value: any) => void;
  fields?: Field[];
  currentFieldId?: string;
  placeholder?: string;
}

export const ExpressionEditor: React.FC<ExpressionEditorProps> = ({
  initialValue,
  onChange,
  fields = [],
  currentFieldId,
  placeholder = 'e.g. { "var": "fields.width" } or literal',
}) => {
  const [value, setValue] = useState(initialValue ?? '');
  const [focused, setFocused] = useState(false);
  const [jsonError, setJsonError] = useState('');

  useEffect(() => {
    if (!focused) {
      setValue(initialValue ?? '');
      setJsonError('');
    }
  }, [initialValue, focused]);

  const commitRawValue = (raw: string) => {
    setValue(raw);
    const trimmed = raw.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        setJsonError('');
        onChange(parsed);
        return;
      } catch {
        setJsonError('Incomplete or invalid JSON expression');
        return;
      }
    }
    setJsonError('');
    if (trimmed === 'true') {
      onChange(true);
    } else if (trimmed === 'false') {
      onChange(false);
    } else if (trimmed !== '' && !Number.isNaN(Number(trimmed))) {
      onChange(Number(trimmed));
    } else {
      onChange(raw);
    }
  };

  const applyPreset = (expr: any) => {
    const formatted = typeof expr === 'object' ? JSON.stringify(expr, null, 2) : String(expr);
    setValue(formatted);
    setJsonError('');
    onChange(expr);
  };

  const primaryFieldId = currentFieldId || fields[0]?.id;

  return (
    <div className="expression-editor">
      <textarea
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => commitRawValue(e.target.value)}
        placeholder={placeholder}
        rows={3}
        className={`studio-textarea studio-textarea--mono ${
          jsonError ? 'studio-input--error' : ''
        }`}
      />
      {jsonError && (
        <span style={{ color: 'var(--studio-danger)', fontSize: '11px' }}>{jsonError}</span>
      )}
      <div className="expression-chips">
        {primaryFieldId && (
          <>
            <button
              type="button"
              className="expression-chip"
              onClick={() => applyPreset({ var: `fields.${primaryFieldId}` })}
            >
              fields.{primaryFieldId}
            </button>
            <button
              type="button"
              className="expression-chip"
              onClick={() => applyPreset({ '/': [{ var: `fields.${primaryFieldId}` }, 2] })}
            >
              fields.{primaryFieldId} / 2
            </button>
          </>
        )}
        <button type="button" className="expression-chip" onClick={() => applyPreset(true)}>
          true
        </button>
        <button type="button" className="expression-chip" onClick={() => applyPreset(false)}>
          false
        </button>
      </div>
    </div>
  );
};
