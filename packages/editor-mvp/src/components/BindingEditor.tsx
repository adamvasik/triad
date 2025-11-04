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

type Field = z.infer<typeof FieldSchema>;

interface BindingEditorProps {
    binding: Binding | null;
    fields: Field[];
    onUpdateBinding: (fieldId: string, updatedBinding: Partial<Binding>) => void;
    onCreateBinding: (binding: Binding) => void;
}

const STAGES = ['pre', 'scale', 'layout', 'finalize'] as const;
type StageName = typeof STAGES[number];

export const BindingEditor: React.FC<BindingEditorProps> = ({ binding, fields, onUpdateBinding, onCreateBinding }) => {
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
        updatedActions[actionIndex] = { ...currentAction, ...newActionData };
    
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
        <div style={{ padding: '1rem', borderLeft: '1px solid #ccc' }}>
            <h2>Edit Binding for: {binding.fieldId}</h2>
            <form>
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
                            <div>
                                <label htmlFor={targetId}>Target Node(s) (comma-separated):</label>
                                <input
                                    id={targetId}
                                    type="text"
                                    name="target"
                                    value={(action.target || []).join(', ')}
                                    onChange={(e) => updateAction(index, { target: e.target.value.split(',').map(s => s.trim()) })}
                                />
                            </div>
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