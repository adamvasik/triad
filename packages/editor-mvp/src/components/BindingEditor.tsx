import React, { useState, useEffect } from 'react';
import { z } from 'zod';
import {
    BindingSchema,
    FieldSchema,
    ScaleByDimensionAction,
    RepeatModuleAction,
    ReflowLayoutAction,
    Binding,
    BindingAction,
} from '@triad/config';
import { RepeatModuleBindingEditor } from './RepeatModuleBindingEditor';
import { LayoutBindingEditor } from './LayoutBindingEditor';
import { ExpressionEditor } from './ExpressionEditor';
import { FieldControl } from './FieldControl';

type Field = z.infer<typeof FieldSchema>;

interface BindingEditorProps {
    binding: Binding | null;
    fields: Field[];
    fieldValue?: any;
    availableNodes?: string[];
    onUpdateBinding: (fieldId: string, updatedBinding: Partial<Binding>) => void;
    onCreateBinding: (binding: Binding) => void;
    onFieldValueChange?: (value: any) => void;
}

const STAGES = ['pre', 'scale', 'layout', 'finalize'] as const;
type StageName = typeof STAGES[number];

const TargetSelector: React.FC<{
    value: string[];
    availableNodes: string[];
    onChange: (value: string[]) => void;
}> = ({ value, availableNodes, onChange }) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [isOpen, setIsOpen] = useState(false);

    const filteredNodes = availableNodes.filter(node =>
        node.toLowerCase().includes(searchTerm.toLowerCase()) && !value.includes(node)
    );

    const addNode = (node: string) => {
        onChange([...value, node]);
        setSearchTerm('');
    };

    const removeNode = (node: string) => {
        onChange(value.filter(v => v !== node));
    };

    return (
        <div style={{ border: '1px solid #ccc', padding: '0.5rem', borderRadius: '4px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', marginBottom: '0.5rem' }}>
                {value.map(node => (
                    <span key={node} style={{ background: '#e0e0e0', padding: '2px 6px', borderRadius: '4px', display: 'flex', alignItems: 'center' }}>
                        {node}
                        <button
                            onClick={() => removeNode(node)}
                            style={{ marginLeft: '4px', border: 'none', background: 'none', cursor: 'pointer', fontWeight: 'bold' }}
                        >
                            ×
                        </button>
                    </span>
                ))}
            </div>
            <div style={{ position: 'relative' }}>
                <input
                    type="text"
                    placeholder="Search nodes..."
                    value={searchTerm}
                    onChange={(e) => { setSearchTerm(e.target.value); setIsOpen(true); }}
                    onFocus={() => setIsOpen(true)}
                    style={{ width: '100%', padding: '4px' }}
                />
                {isOpen && searchTerm && (
                    <ul style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        background: 'white',
                        border: '1px solid #ccc',
                        maxHeight: '150px',
                        overflowY: 'auto',
                        zIndex: 10,
                        padding: 0,
                        margin: 0,
                        listStyle: 'none'
                    }}>
                        {filteredNodes.length > 0 ? (
                            filteredNodes.map(node => (
                                <li
                                    key={node}
                                    onClick={() => { addNode(node); setIsOpen(false); }}
                                    style={{ padding: '4px 8px', cursor: 'pointer', borderBottom: '1px solid #eee' }}
                                >
                                    {node}
                                </li>
                            ))
                        ) : (
                            <li style={{ padding: '4px 8px', color: '#999' }}>No matching nodes</li>
                        )}
                    </ul>
                )}
            </div>
        </div>
    );
};

export const BindingEditor: React.FC<BindingEditorProps> = ({
    binding,
    fields,
    fieldValue,
    availableNodes = [],
    onUpdateBinding,
    onCreateBinding,
    onFieldValueChange
}) => {
    const [formData, setFormData] = useState<Partial<Binding> | null>(null);
    const [selectedStage, setSelectedStage] = useState<StageName>('scale');

    useEffect(() => {
        setFormData(binding);
    }, [binding]);

    if (!binding) {
        return (
            <div style={{ padding: '1rem' }}>
                <h2>Binding Editor</h2>
                <p>Select a binding to edit, or create a new one.</p>
            </div>
        );
    }

    const currentField = fields.find(f => f.id === binding.fieldId);

    const updateAction = (actionIndex: number, newActionData: Partial<BindingAction>) => {
        if (!formData || !binding) return;

        const updatedStages = [...(formData.stages || [])];
        let stageIndex = updatedStages.findIndex((s) => s.name === selectedStage);

        if (stageIndex === -1) {
            updatedStages.push({ name: selectedStage, actions: [] });
            stageIndex = updatedStages.length - 1;
        }

        const updatedActions = [...updatedStages[stageIndex].actions];
        const currentAction = updatedActions[actionIndex] || {};
        // Cast to any to avoid discriminated union spread issues
        updatedActions[actionIndex] = { ...currentAction, ...newActionData } as BindingAction;

        updatedStages[stageIndex] = {
            ...updatedStages[stageIndex],
            actions: updatedActions,
        };

        const updatedBinding = { ...formData, stages: updatedStages };
        setFormData(updatedBinding);
        onUpdateBinding(binding.fieldId, { stages: updatedStages });
    }

    const handleSubActionChange = (updatedAction: any, actionIndex: number) => {
        updateAction(actionIndex, updatedAction);
    }

    const handleAxisChange = (axis: 'x' | 'y' | 'z', actionIndex: number) => {
        const action = (formData?.stages?.find(s => s.name === selectedStage)?.actions?.[actionIndex]) as ScaleByDimensionAction | undefined;
        if (action?.type !== 'scaleByDimension') return;

        const currentAxes = action.axes || [];
        const newAxes = currentAxes.includes(axis)
            ? currentAxes.filter((a) => a !== axis)
            : [...currentAxes, axis];

        updateAction(actionIndex, { axes: newAxes });
    }

    const fieldIdInput = `${binding.fieldId}-trigger`;
    const actionsForSelectedStage = formData?.stages?.find(s => s.name === selectedStage)?.actions || [];

    return (
        <div style={{ padding: '1rem', borderLeft: '1px solid #ccc', display: 'flex', flexDirection: 'column', height: '100%' }}>
            <h2>Edit Binding for: {binding.fieldId}</h2>

            {/* Test Binding Section */}
            {currentField && onFieldValueChange && (
                <div style={{ marginBottom: '1rem', padding: '1rem', background: '#f0f8ff', borderRadius: '4px', border: '1px solid #cceeff' }}>
                    <h4 style={{ marginTop: 0 }}>Test Binding</h4>
                    <FieldControl
                        field={currentField}
                        value={fieldValue}
                        onChange={onFieldValueChange}
                    />
                </div>
            )}

            <form style={{ flex: 1, overflowY: 'auto' }}>
                <div>
                    <label htmlFor={fieldIdInput}>Field Trigger:</label>
                    <input id={fieldIdInput} type="text" value={binding.fieldId} readOnly disabled />
                </div>

                <div style={{ marginTop: '1rem' }}>
                    <label htmlFor={`${fieldIdInput}-stage`}>Stage:</label>
                    <select id={`${fieldIdInput}-stage`} value={selectedStage} onChange={(e) => setSelectedStage(e.target.value as StageName)}>
                        {STAGES.map(stage => <option key={stage} value={stage}>{stage}</option>)}
                    </select>
                </div>

                {actionsForSelectedStage.map((action, index) => {
                    const typeId = `${binding.fieldId}-${selectedStage}-${index}-type`;
                    const targetId = `${binding.fieldId}-${selectedStage}-${index}-target`;

                    // Check if action has target property
                    const hasTarget = 'target' in action;

                    return (
                        <div key={index} style={{ border: '1px solid #eee', padding: '1rem', marginTop: '1rem' }}>
                            <h4>Action #{index + 1}</h4>
                            <div>
                                <label htmlFor={typeId}>Action Type:</label>
                                <select id={typeId} name="type" value={action.type} onChange={(e) => updateAction(index, { type: e.target.value as any })}>
                                    <option value="setColor">Set Color</option>
                                    <option value="setVisibility">Set Visibility</option>
                                    <option value="scaleByDimension">Scale by Dimension</option>
                                    <option value="transform">Transform</option>
                                    <option value="moveWithAnchor">Move with Anchor</option>
                                    <option value="repeatModule">Repeat Module</option>
                                    <option value="reflowLayout">Reflow Layout</option>
                                </select>
                            </div>
                            {hasTarget && (
                                <div style={{ marginTop: '0.5rem' }}>
                                    <label htmlFor={targetId}>Target Node(s):</label>
                                    <TargetSelector
                                        value={(action as any).target || []}
                                        availableNodes={availableNodes}
                                        onChange={(newTargets) => updateAction(index, { target: newTargets })}
                                    />
                                </div>
                            )}
                            {action.type === 'setColor' && (
                                <div>
                                    <label>Color Expression:</label>
                                    <ExpressionEditor
                                        initialValue={typeof (action as any).color === 'object' ? JSON.stringify((action as any).color, null, 2) : (action as any).color}
                                        onChange={(value) => updateAction(index, { color: value })}
                                    />
                                </div>
                            )}
                            {action.type === 'setVisibility' && (
                                <div>
                                    <label>Visibility Expression:</label>
                                    <ExpressionEditor
                                        initialValue={typeof (action as any).value === 'object' ? JSON.stringify((action as any).value, null, 2) : (action as any).value}
                                        onChange={(value) => updateAction(index, { value: value })}
                                    />
                                </div>
                            )}
                            {action.type === 'scaleByDimension' && (
                                <>
                                    <div>
                                        <label>Base Asset ID:</label>
                                        <input
                                            type="text"
                                            name="baseAssetId"
                                            value={(action as ScaleByDimensionAction).baseAssetId || ''}
                                            onChange={(e) => updateAction(index, { baseAssetId: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label>Axes:</label>
                                        <div>
                                            {['x', 'y', 'z'].map((axis) => (
                                                <label key={axis} style={{ marginRight: '10px' }}>
                                                    <input
                                                        type="checkbox"
                                                        checked={((action as ScaleByDimensionAction).axes || []).includes(axis as any)}
                                                        onChange={() => handleAxisChange(axis as 'x' | 'y' | 'z', index)}
                                                    />
                                                    {axis.toUpperCase()}
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                    <div>
                                        <label>Anchor:</label>
                                        <input
                                            type="text"
                                            name="anchor"
                                            value={(action as ScaleByDimensionAction).anchor || ''}
                                            onChange={(e) => updateAction(index, { anchor: e.target.value })}
                                        />
                                    </div>
                                </>
                            )}
                            {action.type === 'transform' && (
                                <>
                                    <div>
                                        <label>Translate (JSON):</label>
                                        <input
                                            type="text"
                                            name="translate"
                                            value={(action as any).translate ? JSON.stringify((action as any).translate) : ''}
                                            onChange={(e) => updateAction(index, { translate: JSON.parse(e.target.value) })}
                                        />
                                    </div>
                                    <div>
                                        <label>Rotate (JSON):</label>
                                        <input
                                            type="text"
                                            name="rotate"
                                            value={(action as any).rotate ? JSON.stringify((action as any).rotate) : ''}
                                            onChange={(e) => updateAction(index, { rotate: JSON.parse(e.target.value) })}
                                        />
                                    </div>
                                    <div>
                                        <label>Scale (JSON):</label>
                                        <input
                                            type="text"
                                            name="scale"
                                            value={(action as any).scale ? JSON.stringify((action as any).scale) : ''}
                                            onChange={(e) => updateAction(index, { scale: JSON.parse(e.target.value) })}
                                        />
                                    </div>
                                </>
                            )}
                            {action.type === 'moveWithAnchor' && (
                                <>
                                    <div>
                                        <label>From Anchor:</label>
                                        <input
                                            type="text"
                                            name="fromAnchor"
                                            value={(action as any).fromAnchor || ''}
                                            onChange={(e) => updateAction(index, { fromAnchor: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label>To Anchor:</label>
                                        <input
                                            type="text"
                                            name="toAnchor"
                                            value={(action as any).toAnchor || ''}
                                            onChange={(e) => updateAction(index, { toAnchor: e.target.value })}
                                        />
                                    </div>
                                    <div>
                                        <label>Offset (JSON):</label>
                                        <input
                                            type="text"
                                            name="offset"
                                            value={(action as any).offset ? JSON.stringify((action as any).offset) : ''}
                                            onChange={(e) => updateAction(index, { offset: JSON.parse(e.target.value) })}
                                        />
                                    </div>
                                </>
                            )}
                            {action.type === 'repeatModule' && (
                                <RepeatModuleBindingEditor
                                    action={action as RepeatModuleAction}
                                    onActionChange={(updatedAction) => handleSubActionChange(updatedAction, index)}
                                />
                            )}
                            {action.type === 'reflowLayout' && (
                                <LayoutBindingEditor
                                    action={action as ReflowLayoutAction}
                                    onActionChange={(updatedAction) => handleSubActionChange(updatedAction, index)}
                                />
                            )}
                        </div>
                    )
                })}
            </form>
        </div>
    );
};