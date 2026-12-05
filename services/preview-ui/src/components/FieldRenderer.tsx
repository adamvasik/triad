import React, { useEffect, useMemo, useState } from 'react';
import { Field, evaluate } from '@triad/config';

interface FieldRendererProps {
  fields: Field[];
  values: Record<string, any>;
  layoutMode: 'sidebar' | 'stepper';
  accentColor?: string;
  unitSystem?: 'metric' | 'imperial';
  configKey?: string;
  t?: (key: string) => string;
  onChange: (fieldId: string, value: any) => void;
}

const DEFAULT_T = (key: string) => {
  const fallback: Record<string, string> = {
    enabled: 'Enabled',
    disabled: 'Disabled',
    previous: 'Previous',
    nextStep: 'Next Step',
  };
  return fallback[key] || key;
};

export const FieldRenderer: React.FC<FieldRendererProps> = ({
  fields,
  values,
  layoutMode,
  accentColor = '#2563eb',
  unitSystem = 'metric',
  configKey,
  t = DEFAULT_T,
  onChange,
}) => {
  const [activeStepIndex, setActiveStepIndex] = useState(0);

  useEffect(() => {
    setActiveStepIndex(0);
  }, [configKey]);

  const visibleFields = useMemo(() => {
    return fields.filter((field) => {
      const rule = (field as any).visibilityRule;
      if (!rule) return true;
      try {
        return Boolean(evaluate(rule, { fields: values }));
      } catch {
        return true;
      }
    });
  }, [fields, values]);

  const groups = useMemo(() => {
    const map = new Map<string, Field[]>();
    for (const f of visibleFields) {
      const groupName = (f as any).stepGroup || (f as any).section || 'Customization';
      if (!map.has(groupName)) map.set(groupName, []);
      map.get(groupName)!.push(f);
    }
    return Array.from(map.entries());
  }, [visibleFields]);

  const formatMetricOrImperial = (val: number, unit?: string) => {
    if (unitSystem === 'imperial' && unit === 'm' && typeof val === 'number' && Number.isFinite(val)) {
      return `${(val * 3.28084).toFixed(2)} ft`;
    }
    return `${val} ${unit || ''}`.trim();
  };

  const renderControl = (field: Field) => {
    const current = values[field.id] ?? field.default;
    const desc = (field as any).description as string | undefined;
    const scalarControl =
      field.type === 'scalar' ? ((field as any).control as 'slider' | 'input' | 'input-slider' | undefined) : undefined;

    return (
      <div key={field.id} className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor={`cfg-${field.id}`} className="text-sm font-semibold text-slate-800 min-w-0">
            {field.label}
          </label>
          {(field.type === 'dimension' || field.type === 'scalar') && (
            <span className="text-xs font-mono font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded shrink-0 whitespace-nowrap tabular-nums">
              {formatMetricOrImperial(Number(current), (field as any).unit)}
            </span>
          )}
        </div>
        {desc && <p className="text-xs text-slate-500">{desc}</p>}

        {(field.type === 'dimension' || field.type === 'scalar') && (
          <div className="flex items-center gap-2.5">
            {scalarControl !== 'input' && (
              <input
                id={`cfg-${field.id}`}
                type="range"
                min={field.min ?? 0}
                max={field.max ?? 10}
                step={(field as any).step ?? 0.1}
                value={current}
                onChange={(e) => onChange(field.id, parseFloat(e.target.value))}
                className="w-full cursor-pointer"
                style={{ accentColor }}
              />
            )}
            {(scalarControl === 'input' || scalarControl === 'input-slider') && (
              <input
                id={scalarControl === 'input' ? `cfg-${field.id}` : undefined}
                aria-label={`${field.label} numeric value`}
                type="number"
                min={field.min ?? 0}
                max={field.max ?? 10}
                step={(field as any).step ?? 0.1}
                value={current}
                onChange={(e) => {
                  const num = parseFloat(e.target.value);
                  if (Number.isFinite(num)) {
                    onChange(field.id, num);
                  }
                }}
                className="w-20 px-2 py-1 text-xs font-mono border border-slate-300 rounded-lg shrink-0"
              />
            )}
          </div>
        )}

        {field.type === 'enum' && (
          <div
            role="radiogroup"
            aria-label={field.label}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-1.5"
          >
            {field.options.map((opt) => {
              const selected = current === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChange(field.id, opt)}
                  className={`text-left px-3 py-2 min-h-[40px] rounded-lg border text-sm font-medium transition break-words ${
                    selected
                      ? 'text-slate-900 bg-slate-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                  style={
                    selected
                      ? {
                          borderColor: accentColor,
                          boxShadow: `inset 0 0 0 1px ${accentColor}`,
                        }
                      : undefined
                  }
                >
                  {opt.replace(/_/g, ' ')}
                </button>
              );
            })}
          </div>
        )}

        {field.type === 'boolean' && (
          <label className="inline-flex items-center gap-2.5 cursor-pointer py-1.5 min-h-[40px]">
            <input
              id={`cfg-${field.id}`}
              type="checkbox"
              checked={Boolean(current)}
              onChange={(e) => onChange(field.id, e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 shrink-0"
              style={{ accentColor }}
            />
            <span className="text-sm text-slate-700">
              {current ? t('enabled') : t('disabled')}
            </span>
          </label>
        )}

        {field.type === 'color' && (
          <div className="flex items-center gap-3">
            <input
              id={`cfg-${field.id}`}
              type="color"
              value={current}
              onChange={(e) => onChange(field.id, e.target.value)}
              className="w-10 h-10 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white shrink-0"
            />
            <input
              type="text"
              aria-label={`${field.label} hex code`}
              value={current}
              onChange={(e) => onChange(field.id, e.target.value)}
              className="min-w-0 flex-1 px-3 py-1.5 text-base sm:text-sm font-mono uppercase border border-slate-300 rounded-lg"
            />
          </div>
        )}
      </div>
    );
  };

  if (layoutMode === 'stepper' && groups.length > 0) {
    const safeIdx = Math.min(activeStepIndex, groups.length - 1);
    const [groupTitle, groupFields] = groups[safeIdx];

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1">
          {groups.map(([name], idx) => {
            const isActive = idx === safeIdx;
            return (
              <button
                key={name}
                type="button"
                aria-current={isActive ? 'step' : undefined}
                onClick={() => setActiveStepIndex(idx)}
                className={`shrink-0 px-3 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                  isActive
                    ? 'text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
                style={isActive ? { backgroundColor: accentColor } : undefined}
              >
                {idx + 1}. {name}
              </button>
            );
          })}
        </div>

        <div className="space-y-4">
          <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400">
            {groupTitle}
          </h3>
          {groupFields.map(renderControl)}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            disabled={safeIdx === 0}
            onClick={() => setActiveStepIndex((i) => Math.max(0, i - 1))}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 disabled:opacity-40"
          >
            {t('previous')}
          </button>
          <button
            type="button"
            disabled={safeIdx >= groups.length - 1}
            onClick={() => setActiveStepIndex((i) => Math.min(groups.length - 1, i + 1))}
            className="px-3.5 py-2 text-xs font-semibold rounded-lg text-white disabled:opacity-40"
            style={{ backgroundColor: accentColor }}
          >
            {t('nextStep')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {groups.map(([groupTitle, groupFields]) => (
        <div key={groupTitle} className="space-y-4">
          <h3 className="text-xs uppercase tracking-wider font-bold text-slate-400 border-b border-slate-100 pb-1">
            {groupTitle}
          </h3>
          {groupFields.map(renderControl)}
        </div>
      ))}
    </div>
  );
};
