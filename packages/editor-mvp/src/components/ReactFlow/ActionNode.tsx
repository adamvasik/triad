import React, { useState } from 'react';
import { Handle, Position } from '@xyflow/react';
import { BindingAction } from '@triad/config';
import { BoxIcon } from '../Icons';
import '../../styles/reactflow-nodes.css';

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
      case 'stretchGeometry':
        return '#14b8a6';
      case 'moveWithAnchor':
        return '#f59e0b';
      case 'repeatModule':
        return '#ef4444';
      case 'reflowLayout':
        return '#06b6d4';
      default:
        return '#64748b';
    }
  };

  const getStageColor = (stage: string) => {
    const colors: Record<string, string> = {
      pre: '#9333ea',
      scale: '#3b82f6',
      layout: '#10b981',
      finalize: '#f59e0b',
    };
    return colors[stage] || '#64748b';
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
          type="button"
          className="action-node-expand"
          onClick={(e) => {
            e.stopPropagation();
            setExpanded((v) => !v);
          }}
          title={expanded ? 'Collapse JSON' : 'Inspect JSON'}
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
            <BoxIcon size={12} />
            <span>{data.targetDisplay}</span>
          </div>
        )}

        {expanded && (
          <div className="action-node-details nowheel">
            <pre>{JSON.stringify(data.action, null, 2)}</pre>
          </div>
        )}
      </div>
    </div>
  );
};
