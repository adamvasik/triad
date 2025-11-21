import React from 'react';
import { Handle, Position } from '@xyflow/react';
import { Field } from '@triad/config';
import '../styles/reactflow-nodes.css';

interface FieldNodeProps {
    data: {
        label: string;
        type?: string;
        field?: Field;
        fieldId: string;
    };
    selected?: boolean;
}

export const FieldNode: React.FC<FieldNodeProps> = ({ data, selected }) => {
    const getFieldTypeIcon = (type: string) => {
        switch (type) {
            case 'color':
                return '🎨';
            case 'boolean':
                return '☑';
            case 'scalar':
                return '#';
            case 'dimension':
                return '📏';
            case 'enum':
                return '📋';
            default:
                return '•';
        }
    };

    const getFieldTypeColor = (type: string) => {
        switch (type) {
            case 'color':
                return '#ec4899';
            case 'boolean':
                return '#8b5cf6';
            case 'scalar':
                return '#3b82f6';
            case 'dimension':
                return '#10b981';
            case 'enum':
                return '#f59e0b';
            default:
                return '#6b7280';
        }
    };

    const fieldType = data.type || 'unknown';
    const backgroundColor = getFieldTypeColor(fieldType);

    return (
        <div className={`field-node ${selected ? 'selected' : ''}`}>
            <div className="field-node-header" style={{ backgroundColor }}>
                <span className="field-node-icon">{getFieldTypeIcon(fieldType)}</span>
                <span className="field-node-title">{data.label}</span>
            </div>
            <div className="field-node-body">
                <div className="field-node-type">{fieldType}</div>
                {data.field && (
                    <div className="field-node-default">
                        Default: {JSON.stringify(data.field.default)}
                    </div>
                )}
            </div>
            <Handle
                type="source"
                position={Position.Right}
                className="field-node-handle"
                id="field-output"
            />
        </div>
    );
};
