import React, { useCallback, useMemo } from 'react';
import {
    ReactFlow,
    Background,
    Controls,
    MiniMap,
    useNodesState,
    useEdgesState,
    addEdge,
    Connection,
    NodeTypes,
} from '@xyflow/react';
import { Binding, Field } from '@triad/config';
import { FieldNode } from './ReactFlow/FieldNode';
import { ActionNode } from './ReactFlow/ActionNode';
import {
    getNodesAndEdgesForField,
    reactFlowToBindings,
    FlowNode,
    FlowEdge,
} from '../utils/bindingToReactFlow';
import '../styles/reactflow-nodes.css';

interface ReactFlowBindingEditorProps {
    fieldId: string;
    bindings: Binding[];
    fields: Field[];
    onUpdateBindings: (bindings: Binding[]) => void;
}

// Define custom node types
const nodeTypes: NodeTypes = {
    fieldNode: FieldNode,
    actionNode: ActionNode,
};

export const ReactFlowBindingEditor: React.FC<ReactFlowBindingEditorProps> = ({
    fieldId,
    bindings,
    fields,
    onUpdateBindings,
}) => {
    // Initialize nodes and edges from bindings
    const initialData = useMemo(
        () => getNodesAndEdgesForField(fieldId, bindings, fields),
        [fieldId, bindings, fields]
    );

    const [nodes, setNodes, onNodesChange] = useNodesState<FlowNode>(initialData.nodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState<FlowEdge>(initialData.edges);

    // Handle new connections (field to action)
    const onConnect = useCallback(
        (connection: Connection) => {
            setEdges((eds) => addEdge(connection, eds));

            // Sync to bindings
            const updatedBindings = reactFlowToBindings(nodes, edges);
            onUpdateBindings(updatedBindings);
        },
        [nodes, edges, onUpdateBindings, setEdges]
    );

    // Sync node/edge changes back to bindings
    const handleNodesChange = useCallback(
        (changes: any) => {
            onNodesChange(changes);

            // Debounce updates or update on specific change types
            // For now, we'll update immediately for position changes
            if (changes.some((c: any) => c.type === 'position' && c.dragging === false)) {
                const updatedBindings = reactFlowToBindings(nodes, edges);
                onUpdateBindings(updatedBindings);
            }
        },
        [onNodesChange, nodes, edges, onUpdateBindings]
    );

    const handleEdgesChange = useCallback(
        (changes: any) => {
            onEdgesChange(changes);

            // Update bindings when edges are removed
            if (changes.some((c: any) => c.type === 'remove')) {
                const updatedBindings = reactFlowToBindings(nodes, edges);
                onUpdateBindings(updatedBindings);
            }
        },
        [onEdgesChange, nodes, edges, onUpdateBindings]
    );

    return (
        <div style={{ width: '100%', height: '100%', background: '#f9fafb' }}>
            <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={handleNodesChange}
                onEdgesChange={handleEdgesChange}
                onConnect={onConnect}
                nodeTypes={nodeTypes}
                fitView
                attributionPosition="bottom-left"
                minZoom={0.2}
                maxZoom={2}
                defaultEdgeOptions={{
                    type: 'smoothstep',
                    animated: false,
                }}
            >
                <Background color="#e5e7eb" gap={16} />
                <Controls />
                <MiniMap
                    nodeStrokeWidth={3}
                    zoomable
                    pannable
                />
            </ReactFlow>
        </div>
    );
};
