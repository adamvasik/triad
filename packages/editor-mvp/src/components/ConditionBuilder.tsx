import React from 'react';
import { Expression, Field } from '@triad/config';

interface ConditionBuilderProps {
  currentFieldId: string;
  allFields: Field[];
  value?: Expression;
  onChange: (expr: Expression | undefined) => void;
}

const OPERATORS = ['==', '!=', '>', '>=', '<', '<='] as const;
type Op = (typeof OPERATORS)[number];

function parseSimpleCondition(
  expr: Expression | undefined,
): { op: Op; targetFieldId: string; literal: any } | null {
  if (!expr || typeof expr !== 'object' || Array.isArray(expr)) return null;
  for (const op of OPERATORS) {
    const args = (expr as any)[op];
    if (
      Array.isArray(args) &&
      args.length === 2 &&
      args[0] &&
      typeof args[0] === 'object' &&
      typeof args[0].var === 'string' &&
      args[0].var.startsWith('fields.')
    ) {
      return {
        op,
        targetFieldId: args[0].var.slice('fields.'.length),
        literal: args[1],
      };
    }
  }
  return null;
}

export const ConditionBuilder: React.FC<ConditionBuilderProps> = ({
  currentFieldId,
  allFields,
  value,
  onChange,
}) => {
  const candidates = allFields.filter((f) => f.id !== currentFieldId);
  const parsed = parseSimpleCondition(value);
  const isComplex = Boolean(value && !parsed);

  const selectedField =
    candidates.find((f) => f.id === parsed?.targetFieldId) || candidates[0];

  const emitCondition = (targetField: Field, op: Op, rawLiteral: any) => {
    let literal = rawLiteral;
    if (targetField.type === 'boolean') {
      literal = Boolean(rawLiteral);
    } else if (targetField.type === 'dimension' || targetField.type === 'scalar') {
      const num = Number(rawLiteral);
      literal = Number.isFinite(num) ? num : targetField.default;
    } else if (targetField.type === 'enum') {
      literal = String(rawLiteral || targetField.options[0] || '');
    } else {
      literal = String(rawLiteral ?? '');
    }

    onChange({
      [op]: [{ var: `fields.${targetField.id}` }, literal],
    } as Expression);
  };

  if (candidates.length === 0) {
    return (
      <p style={{ fontSize: 11.5, color: 'var(--studio-text-muted)', margin: 0 }}>
        Add another field to create visibility conditions.
      </p>
    );
  }

  return (
    <div className="studio-field" style={{ gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="studio-field-label">Visibility Condition</span>
        {value !== undefined && (
          <button
            type="button"
            className="studio-btn studio-btn--sm studio-btn--ghost"
            onClick={() => onChange(undefined)}
          >
            Always Show
          </button>
        )}
      </div>

      {isComplex ? (
        <div style={{ fontSize: 11.5, color: 'var(--studio-text-secondary)' }}>
          Custom JSONLogic expression active. Click &ldquo;Always Show&rdquo; to reset.
        </div>
      ) : !parsed ? (
        <button
          type="button"
          className="studio-btn studio-btn--sm"
          onClick={() => {
            if (!selectedField) return;
            emitCondition(selectedField, '==', selectedField.default);
          }}
        >
          + Add Visibility Condition
        </button>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <select
            aria-label="Condition trigger field"
            value={parsed.targetFieldId}
            onChange={(e) => {
              const nextField = candidates.find((f) => f.id === e.target.value);
              if (nextField) {
                emitCondition(nextField, parsed.op, nextField.default);
              }
            }}
            className="studio-select"
          >
            {candidates.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label} ({f.id})
              </option>
            ))}
          </select>

          <div className="studio-grid-2">
            <select
              aria-label="Condition operator"
              value={parsed.op}
              onChange={(e) => {
                if (selectedField) {
                  emitCondition(selectedField, e.target.value as Op, parsed.literal);
                }
              }}
              className="studio-select"
            >
              {OPERATORS.map((op) => (
                <option key={op} value={op}>
                  {op}
                </option>
              ))}
            </select>

            {selectedField?.type === 'boolean' ? (
              <select
                aria-label="Condition boolean value"
                value={String(Boolean(parsed.literal))}
                onChange={(e) =>
                  emitCondition(selectedField, parsed.op, e.target.value === 'true')
                }
                className="studio-select"
              >
                <option value="true">true</option>
                <option value="false">false</option>
              </select>
            ) : selectedField?.type === 'enum' ? (
              <select
                aria-label="Condition enum value"
                value={String(parsed.literal ?? '')}
                onChange={(e) =>
                  emitCondition(selectedField, parsed.op, e.target.value)
                }
                className="studio-select"
              >
                {selectedField.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            ) : (
              <input
                aria-label="Condition value"
                type={
                  selectedField?.type === 'dimension' || selectedField?.type === 'scalar'
                    ? 'number'
                    : 'text'
                }
                step="any"
                value={parsed.literal ?? ''}
                onChange={(e) => {
                  if (selectedField) {
                    emitCondition(selectedField, parsed.op, e.target.value);
                  }
                }}
                className="studio-input"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
