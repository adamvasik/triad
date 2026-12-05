import dagre from 'dagre';
import { Node, Edge, Position } from '@xyflow/react';
import { Binding, Field, BindingAction } from '@triad/config';

export interface FlowNode extends Node {
    data: {
        label: string;
        type?: string;
        field?: Field;
        action?: BindingAction;
        stage?: string;
        fieldId?: string;
        when?: Binding['when'];
        targetDisplay?: string;
        value?: any;
        onChange?: (value: any) => void;
    };
}

export interface FlowEdge extends Edge {
    // Standard edge properties
}

const NODE_WIDTH = 250;
const NODE_HEIGHT = 100;

/**
 * Convert bindings to ReactFlow nodes
 * Creates a field node for each unique field, and action nodes for each action in the binding stages
 */
export function bindingsToNodes(
    bindings: Binding[],
    fields: Field[],
    fieldValues: Record<string, any> = {},
    onFieldValueChange?: (fieldId: string, value: any) => void
): FlowNode[] {
    const nodes: FlowNode[] = [];
    const fieldMap = new Map(fields.map(f => [f.id, f]));

    // Track which fields have been added
    const addedFields = new Set<string>();

    bindings.forEach((binding) => {
        const field = fieldMap.get(binding.fieldId);

        // Add field node if not already added
        if (!addedFields.has(binding.fieldId)) {
            nodes.push({
                id: `field-${binding.fieldId}`,
                type: 'fieldNode',
                position: { x: 0, y: 0 }, // Will be set by layout algorithm
                data: {
                    label: field?.label || binding.fieldId,
                    type: field?.type || 'unknown',
                    field: field,
                    fieldId: binding.fieldId,
                    value: fieldValues[binding.fieldId],
                    onChange: onFieldValueChange ? (val) => onFieldValueChange(binding.fieldId, val) : undefined,
                },
                sourcePosition: Position.Right,
            });
            addedFields.add(binding.fieldId);
        }

        // Add action nodes for each stage
        binding.stages?.forEach((stage, stageIndex) => {
            stage.actions.forEach((action, actionIndex) => {
                const actionId = `action-${binding.fieldId}-${stage.name}-${stageIndex}-${actionIndex}`;

                // Determine target display
                let targetDisplay = '';
                if ('target' in action && Array.isArray(action.target)) {
                    targetDisplay = action.target.length > 3
                        ? `${action.target.slice(0, 3).join(', ')}... (+${action.target.length - 3})`
                        : action.target.join(', ');
                }

                nodes.push({
                    id: actionId,
                    type: 'actionNode',
                    position: { x: 0, y: 0 }, // Will be set by layout algorithm
                    data: {
                        label: action.type,
                        type: action.type,
                        action: action,
                        stage: stage.name,
                        fieldId: binding.fieldId,
                        when: binding.when,
                        targetDisplay,
                    },
                    targetPosition: Position.Left,
                });
            });
        });
    });

    return nodes;
}

/**
 * Convert bindings to ReactFlow edges
 * Creates edges from field nodes to their corresponding action nodes
 */
export function bindingsToEdges(bindings: Binding[]): FlowEdge[] {
    const edges: FlowEdge[] = [];

    bindings.forEach((binding) => {
        // Create edges from field to actions
        binding.stages?.forEach((stage, stageIndex) => {
            stage.actions.forEach((action, actionIndex) => {
                const actionId = `action-${binding.fieldId}-${stage.name}-${stageIndex}-${actionIndex}`;
                edges.push({
                    id: `edge-${binding.fieldId}-to-${actionId}`,
                    source: `field-${binding.fieldId}`,
                    target: actionId,
                    type: 'smoothstep',
                    animated: false,
                    style: { stroke: getStageColor(stage.name), strokeWidth: 2 },
                    label: stage.name,
                });
            });
        });
    });

    return edges;
}

/**
 * Get color for stage
 */
function getStageColor(stage: string): string {
    const colors: Record<string, string> = {
        pre: '#9333ea',
        scale: '#3b82f6',
        layout: '#10b981',
        finalize: '#f59e0b',
    };
    return colors[stage] || '#6b7280';
}

/**
 * Apply auto-layout using dagre
 */
export function applyAutoLayout(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[] {
    const dagreGraph = new dagre.graphlib.Graph();
    dagreGraph.setDefaultEdgeLabel(() => ({}));

    // Configure the layout
    dagreGraph.setGraph({
        rankdir: 'LR', // Left to right
        nodesep: 100,
        ranksep: 200,
        edgesep: 50,
    });

    // Add nodes to dagre
    nodes.forEach((node) => {
        dagreGraph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
    });

    // Add edges to dagre
    edges.forEach((edge) => {
        dagreGraph.setEdge(edge.source, edge.target);
    });

    // Calculate layout
    dagre.layout(dagreGraph);

    // Apply calculated positions to nodes
    return nodes.map((node) => {
        const nodeWithPosition = dagreGraph.node(node.id);
        return {
            ...node,
            position: {
                x: nodeWithPosition.x - NODE_WIDTH / 2,
                y: nodeWithPosition.y - NODE_HEIGHT / 2,
            },
        };
    });
}

/**
 * Convert ReactFlow nodes and edges back to bindings
 * This is used when the user modifies the graph
 */
export function reactFlowToBindings(
    nodes: FlowNode[],
    edges: FlowEdge[],
    existingBindings: Binding[] = [],
): Binding[] {
    const bindings: Map<string, Binding> = new Map();
    const existingWhenByField = new Map<string, Binding['when']>();
    existingBindings.forEach((b) => {
        if (b.when !== undefined && !existingWhenByField.has(b.fieldId)) {
            existingWhenByField.set(b.fieldId, b.when);
        }
    });

    const connectedTargets = new Set(edges.map((e) => e.target));

    // Group action nodes by field
    const actionNodesByField = new Map<string, FlowNode[]>();

    nodes.forEach((node) => {
        if (node.type === 'actionNode' && node.data.fieldId) {
            if (edges.length > 0 && !connectedTargets.has(node.id)) {
                return;
            }
            const fieldId = node.data.fieldId;
            if (!actionNodesByField.has(fieldId)) {
                actionNodesByField.set(fieldId, []);
            }
            actionNodesByField.get(fieldId)!.push(node);
        }
    });

    // Build bindings from action nodes grouped by field
    actionNodesByField.forEach((actionNodes, fieldId) => {
        const stageMap = new Map<string, BindingAction[]>();
        let whenExpr: Binding['when'] = existingWhenByField.get(fieldId);

        actionNodes.forEach((node) => {
            if (whenExpr === undefined && node.data.when !== undefined) {
                whenExpr = node.data.when;
            }
            const stage = node.data.stage || 'finalize';
            if (!stageMap.has(stage)) {
                stageMap.set(stage, []);
            }
            if (node.data.action) {
                stageMap.get(stage)!.push(node.data.action);
            }
        });

        const stages = Array.from(stageMap.entries()).map(([name, actions]) => ({
            name: name as 'pre' | 'scale' | 'layout' | 'finalize',
            actions,
        }));

        bindings.set(fieldId, {
            fieldId,
            ...(whenExpr !== undefined ? { when: whenExpr } : {}),
            stages,
        });
    });

    return Array.from(bindings.values());
}

/**
 * Get initial nodes and edges for a specific field's bindings
 */
export function getNodesAndEdgesForField(
    fieldId: string,
    bindings: Binding[],
    fields: Field[],
    fieldValues: Record<string, any> = {},
    onFieldValueChange?: (fieldId: string, value: any) => void
): { nodes: FlowNode[]; edges: FlowEdge[] } {
    const fieldBindings = bindings.filter(b => b.fieldId === fieldId);
    const relevantFields = fields.filter(f => f.id === fieldId);

    const nodes = bindingsToNodes(fieldBindings, relevantFields, fieldValues, onFieldValueChange);
    const edges = bindingsToEdges(fieldBindings);

    const layoutedNodes = applyAutoLayout(nodes, edges);

    return { nodes: layoutedNodes, edges };
}
