import React from 'react';
import { Handle, Position } from '@xyflow/react';
import { Field } from '@triad/config';
import { ScalarField, BooleanField, ColorField, DimensionField, EnumField } from '../Field';
import '../../styles/reactflow-nodes.css';

interface FieldNodeProps {
  data: {
    label: string;
    type?: string;
    field?: Field;
    fieldId: string;
    value?: any;
    onChange?: (value: any) => void;
  };
  selected?: boolean;
}

export const FieldNode: React.FC<FieldNodeProps> = ({ data, selected }) => {
  const { field, value, onChange } = data;

  if (!field) {
    return (
      <div className={`field-node field-node--error ${selected ? 'selected' : ''}`}>
        Missing field definition
      </div>
    );
  }

  const renderField = () => {
    const props = { field, value, onChange: onChange || (() => {}) };

    switch (field.type) {
      case 'scalar':
        return <ScalarField {...props} />;
      case 'boolean':
        return <BooleanField {...props} />;
      case 'color':
        return <ColorField {...props} />;
      case 'dimension':
        return <DimensionField {...props} />;
      case 'enum':
        return <EnumField {...props} />;
      default:
        return (
          <div style={{ fontSize: 12, color: '#64748b' }}>
            Unsupported field type: {(field as any).type}
          </div>
        );
    }
  };

  return (
    <div className={`field-node ${selected ? 'selected' : ''}`}>
      <div className="field-node-header">
        <span className="field-node-title">{data.label}</span>
        <span className="field-node-type-badge">{field.type}</span>
      </div>
      <div className="field-node-body">{renderField()}</div>
      <Handle
        type="source"
        position={Position.Right}
        className="field-node-handle"
        id="field-output"
      />
    </div>
  );
};
