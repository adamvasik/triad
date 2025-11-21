import React, { useState } from 'react';
import { Handle, Position } from '@xyflow/react';
import { BindingAction } from '@triad/config';
import '../styles/reactflow-nodes.css';

interface ActionNodeProps {
    data: {
        label: string;
        type: string;
        action: BindingAction;
        stage: string;
        fieldId: string;
        targetDisplay?: string;
    };
    selected?: boolean;
}

export const ActionNode: React.FC<ActionNodeProps> = ({ data, selected }) => {
    const [expanded, setExpanded] = useState(false);

    const getActionTypeColor = (type: string) => {
        switch (type) {
            case 'setColor':
                return '#ec4899';
            case 'setVisibility':
                return '#8b5cf6';
            case 'transform':
                return '#3b82f6';
            case 'scaleByDimension':
                return '#10b981';
            case 'moveWithAnchor':
                return '#f59e0b';
            case 'repeatModule':
                return '#ef4444';
            case 'reflowLayout':
                return '#06b6d4';
            default:
                return '#6b7280';
        }
    };

    const getStageColor = (stage: string) => {
        const colors: Record<string, string> = {
            pre: '#9333ea',
            scale: '#3b82f6',
            layout: '#10b981',
            finalize: '#f59e0b',
        };
        return colors[stage] || '#6b7280';
    };

    const backgroundColor = getActionTypeColor(data.type);
    const stageBadgeColor = getStageColor(data.stage);

    return (
        <div className={`action-node ${selected ? 'selected' : ''}`}>
            <Handle
                type="target"
                position={Position.Left}
                className="action-node-handle"
                id="action-input"
            />

            <div className="action-node-header" style={{ backgroundColor }}>
                <span className="action-node-title">{data.label}</span>
                <button
                    className="action-node-expand"
                    onClick={() => setExpanded(!expanded)}
                    title={expanded ? 'Collapse' : 'Expand'}
                >
                    {expanded ? '−' : '+'}
                </button>
            </div>

            <div className="action-node-body">
                <div className="action-node-stage" style={{ backgroundColor: stageBadgeColor }}>
                    {data.stage}
                </div>

                {data.targetDisplay && (
                    <div className="action-node-target">
                        🎯 {data.targetDisplay}
                    </div>
                )}

                {expanded && (
                    <div className="action-node-details">
                        <pre>{JSON.stringify(data.action, null, 2)}</pre>
                    </div>
                )}
            </div>
        </div>
    );
};
