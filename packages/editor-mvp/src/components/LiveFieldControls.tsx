import React, { useMemo } from 'react';
import {
  Field,
  ScalarField as ScalarFieldType,
  DimensionField as DimensionFieldType,
  EnumField as EnumFieldType,
  BooleanField as BooleanFieldType,
  ColorField as ColorFieldType,
} from '@triad/config';
import {
  ScalarField,
  DimensionField,
  EnumField,
  BooleanField,
  ColorField,
} from './Field';
import { ResetIcon } from './Icons';

interface LiveFieldControlsProps {
  fields: Field[];
  fieldValues: Record<string, any>;
  onFieldValueChange: (fieldId: string, value: any) => void;
  onResetDefaults?: () => void;
}

export const LiveFieldControls: React.FC<LiveFieldControlsProps> = ({
  fields,
  fieldValues,
  onFieldValueChange,
  onResetDefaults,
}) => {
  const grouped = useMemo(() => {
    const hasGroups = fields.some((f) => Boolean(f.stepGroup && f.stepGroup.trim()));
    if (!hasGroups) {
      return [{ name: null as string | null, items: fields }];
    }
    const groups = new Map<string, Field[]>();
    fields.forEach((f) => {
      const key = f.stepGroup?.trim() || 'General';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(f);
    });
    return Array.from(groups.entries()).map(([name, items]) => ({ name, items }));
  }, [fields]);

  if (!fields || fields.length === 0) {
    return (
      <div className="studio-empty">
        <h3>No Live Controls</h3>
        <p>Add fields from the left Config explorer to test live 3D controls here.</p>
      </div>
    );
  }

  const renderControl = (field: Field) => {
    const value = fieldValues[field.id] ?? field.default;
    const handleChange = (val: any) => onFieldValueChange(field.id, val);

    switch (field.type) {
      case 'scalar':
        return (
          <ScalarField
            key={field.id}
            field={field as ScalarFieldType}
            value={value}
            onChange={handleChange}
          />
        );
      case 'dimension':
        return (
          <DimensionField
            key={field.id}
            field={field as DimensionFieldType}
            value={value}
            onChange={handleChange}
          />
        );
      case 'enum':
        return (
          <EnumField
            key={field.id}
            field={field as EnumFieldType}
            value={value}
            onChange={handleChange}
          />
        );
      case 'boolean':
        return (
          <BooleanField
            key={field.id}
            field={field as BooleanFieldType}
            value={value}
            onChange={handleChange}
          />
        );
      case 'color':
        return (
          <ColorField
            key={field.id}
            field={field as ColorFieldType}
            value={value}
            onChange={handleChange}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="studio-panel">
      <div className="studio-panel-header">
        <h3 className="studio-panel-title">Live Preview Controls</h3>
        {onResetDefaults && (
          <button
            type="button"
            className="studio-btn studio-btn--sm"
            onClick={onResetDefaults}
            title="Reset all controls to field defaults"
          >
            <ResetIcon size={12} />
            Reset
          </button>
        )}
      </div>

      {grouped.map((group) => (
        <div key={group.name || '__all__'} className="studio-section-card">
          {group.name && <h4 className="studio-section-card-title">{group.name}</h4>}
          {group.items.map(renderControl)}
        </div>
      ))}
    </div>
  );
};
