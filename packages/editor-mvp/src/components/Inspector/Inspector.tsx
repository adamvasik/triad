import React from 'react';
import * as THREE from 'three';
import { InspectorNode } from './InspectorNode';

interface InspectorProps {
    scene: THREE.Object3D | null;
    selectedNodes: string[];
    onToggleNode: (nodeId: string) => void;
}

export const Inspector: React.FC<InspectorProps> = ({
    scene,
    selectedNodes,
    onToggleNode,
}) => {
    if (!scene) {
        return (
            <div style={{ padding: '1rem', color: '#666' }}>
                No scene loaded.
            </div>
        );
    }

    return (
        <div style={{ height: '100%', overflowY: 'auto', padding: '0.5rem' }}>
            <h3 style={{
                margin: '0 0 0.5rem 0',
                fontSize: '14px',
                textTransform: 'uppercase',
                color: '#666',
                borderBottom: '1px solid #eee',
                paddingBottom: '0.5rem'
            }}>
                Scene Hierarchy
            </h3>
            <InspectorNode
                node={scene}
                selectedNodes={selectedNodes}
                onToggleNode={onToggleNode}
            />
        </div>
    );
};
