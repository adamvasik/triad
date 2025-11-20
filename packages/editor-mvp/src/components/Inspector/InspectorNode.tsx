import React, { useState } from 'react';
import * as THREE from 'three';

interface InspectorNodeProps {
    node: THREE.Object3D;
    selectedNodes: string[];
    onToggleNode: (nodeId: string) => void;
    depth?: number;
}

export const InspectorNode: React.FC<InspectorNodeProps> = ({
    node,
    selectedNodes,
    onToggleNode,
    depth = 0,
}) => {
    const [expanded, setExpanded] = useState(true);
    const hasChildren = node.children.length > 0;
    const isSelected = selectedNodes.includes(node.name);

    const handleToggle = (e: React.MouseEvent) => {
        e.stopPropagation();
        onToggleNode(node.name);
    };

    const handleExpand = (e: React.MouseEvent) => {
        e.stopPropagation();
        setExpanded(!expanded);
    };

    return (
        <div className="inspector-node" style={{ paddingLeft: `${depth * 12}px` }}>
            <div
                className={`inspector-node-content ${isSelected ? 'selected' : ''}`}
                onClick={handleToggle}
            >
                <span
                    onClick={hasChildren ? handleExpand : undefined}
                    style={{
                        width: '16px',
                        display: 'inline-block',
                        cursor: hasChildren ? 'pointer' : 'default',
                        userSelect: 'none',
                        color: '#666'
                    }}
                >
                    {hasChildren ? (expanded ? '▼' : '▶') : '•'}
                </span>
                <span style={{ marginLeft: '4px', fontSize: '14px' }}>
                    {node.name || `<${node.type}>`}
                </span>
                <span style={{ marginLeft: 'auto', fontSize: '10px', color: '#999' }}>
                    {node.type}
                </span>
            </div>
            {expanded && hasChildren && (
                <div>
                    {node.children.map((child) => (
                        <InspectorNode
                            key={child.uuid}
                            node={child}
                            selectedNodes={selectedNodes}
                            onToggleNode={onToggleNode}
                            depth={depth + 1}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};
