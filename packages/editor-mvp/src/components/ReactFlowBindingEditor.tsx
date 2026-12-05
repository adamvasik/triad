import React, { useCallback, useMemo, useEffect } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  addEdge,
  applyNodeChanges,
  applyEdgeChanges,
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
  fieldValues?: Record<string, any>;
  onFieldValueChange?: (fieldId: string, value: any) => void;
  onSelectStage?: (stage: string) => void;
}

const nodeTypes: NodeTypes = {
  fieldNode: FieldNode,
  actionNode: ActionNode,
};

export const ReactFlowBindingEditor: React.FC<ReactFlowBindingEditorProps> = ({
  fieldId,
  bindings,
  fields,
  onUpdateBindings,
  fieldValues = {},
  onFieldValueChange,
  onSelectStage,
}) => {
  const initialData = useMemo(
    () => getNodesAndEdgesForField(fieldId, bindings, fields, fieldValues, onFieldValueChange),
    [fieldId, bindings, fields],
  );

  const [nodes, setNodes] = useNodesState<FlowNode>(initialData.nodes);
  const [edges, setEdges] = useEdgesState<FlowEdge>(initialData.edges);

  // Sync nodes & edges when switching selected fieldId or external bindings
  useEffect(() => {
    setNodes(initialData.nodes);
    setEdges(initialData.edges);
  }, [initialData, setNodes, setEdges]);

  // Update fieldNode live values without resetting layout
  useEffect(() => {
    setNodes((nds) =>
      nds.map((node) => {
        if (node.type === 'fieldNode' && node.data.fieldId) {
          return {
            ...node,
            data: {
              ...node.data,
              value: fieldValues[node.data.fieldId],
              onChange: onFieldValueChange
                ? (val: any) => onFieldValueChange(node.data.fieldId!, val)
                : undefined,
            },
          };
        }
        return node;
      }),
    );
  }, [fieldValues, onFieldValueChange, setNodes]);

  const onConnect = useCallback(
    (connection: Connection) => {
      const nextEdges = addEdge(connection, edges) as FlowEdge[];
      setEdges(nextEdges);
      const updatedBindings = reactFlowToBindings(nodes, nextEdges, bindings);
      onUpdateBindings(updatedBindings);
    },
    [nodes, edges, bindings, onUpdateBindings, setEdges],
  );

  const handleNodesChange = useCallback(
    (changes: any) => {
      const nextNodes = applyNodeChanges(changes, nodes) as FlowNode[];
      setNodes(nextNodes);
      if (changes.some((c: any) => c.type === 'position' && c.dragging === false)) {
        const updatedBindings = reactFlowToBindings(nextNodes, edges, bindings);
        onUpdateBindings(updatedBindings);
      }
    },
    [nodes, edges, bindings, setNodes, onUpdateBindings],
  );

  const handleEdgesChange = useCallback(
    (changes: any) => {
      const nextEdges = applyEdgeChanges(changes, edges) as FlowEdge[];
      setEdges(nextEdges);
      if (changes.some((c: any) => c.type === 'remove')) {
        const updatedBindings = reactFlowToBindings(nodes, nextEdges, bindings);
        onUpdateBindings(updatedBindings);
      }
    },
    [nodes, edges, bindings, setEdges, onUpdateBindings],
  );

  const handleNodeClick = useCallback(
    (_event: React.MouseEvent, node: FlowNode) => {
      if (node.type === 'actionNode' && node.data.stage) {
        onSelectStage?.(node.data.stage);
      }
    },
    [onSelectStage],
  );

  return (
    <div style={{ width: '100%', height: '100%', background: '#f8fafc' }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={handleNodesChange}
        onEdgesChange={handleEdgesChange}
        onConnect={onConnect}
        onNodeClick={handleNodeClick}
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
        <Background color="#e2e8f0" gap={16} />
        <Controls />
        <MiniMap nodeStrokeWidth={3} zoomable pannable />
      </ReactFlow>
    </div>
  );
};
