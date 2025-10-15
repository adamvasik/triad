import React, { useState, useEffect } from 'react';
import { z } from 'zod';
import {
    BindingSchema,
    FieldSchema,
    ScaleByDimensionAction,
    RepeatModuleAction,
    ReflowLayoutAction,
} from '@triad/config';
import { RepeatModuleBindingEditor } from './RepeatModuleBindingEditor';
import { LayoutBindingEditor } from './LayoutBindingEditor';

type Binding = z.infer<typeof BindingSchema>;
type Field = z.infer<typeof FieldSchema>;

interface BindingEditorProps {
    binding: Binding | null;
    fields: Field[];
    onUpdateBinding: (fieldId: string, updatedBinding: Partial<Binding>) => void;
    onCreateBinding: (binding: Binding) => void;
}

export const BindingEditor: React.FC<BindingEditorProps> = ({ binding, fields, onUpdateBinding, onCreateBinding }) => {
    const [formData, setFormData] = useState<Partial<Binding> | null>(null);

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

    const handleActionChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>, actionIndex: number) => {
        if (!formData?.actions) return;

        const { name, value } = e.target;
        const updatedActions = [...formData.actions];

        let actionToUpdate;
        if (typeof value === 'object' && value !== null) {
            actionToUpdate = { ...updatedActions[actionIndex], ...value };
        } else {
            actionToUpdate = { ...updatedActions[actionIndex], [name]: value };
        }

        if (name === 'target' && typeof value === 'string') {
            actionToUpdate.target = value.split(',').map(s => s.trim());
        }

        updatedActions[actionIndex] = actionToUpdate;
        const updatedBinding = { ...formData, actions: updatedActions };
        setFormData(updatedBinding);
        onUpdateBinding(binding.fieldId, { actions: updatedActions });
    };

    const handleSubActionChange = (updatedAction: any, actionIndex: number) => {
        if (!formData?.actions) return;

        const updatedActions = [...formData.actions];
        updatedActions[actionIndex] = updatedAction;

        const updatedBinding = { ...formData, actions: updatedActions };
        setFormData(updatedBinding);
        onUpdateBinding(binding!.fieldId, { actions: updatedActions });
    }

    const handleAxisChange = (axis: 'x' | 'y' | 'z', actionIndex: number) => {
        if (!formData?.actions) return;
        const action = formData.actions[actionIndex] as ScaleByDimensionAction;
        if (action.type !== 'scaleByDimension') return;

        const currentAxes = action.axes || [];
        const newAxes = currentAxes.includes(axis)
            ? currentAxes.filter((a) => a !== axis)
            : [...currentAxes, axis];

        const updatedActions = [...formData.actions];
        updatedActions[actionIndex] = { ...action, axes: newAxes };

        const updatedBinding = { ...formData, actions: updatedActions };
        setFormData(updatedBinding);
        onUpdateBinding(binding!.fieldId, { actions: updatedActions });
    }

    const fieldIdInput = `${binding.fieldId}-trigger`;

    return (
        <div style={{ padding: '1rem', borderLeft: '1px solid #ccc' }}>
            <h2>Edit Binding for: {binding.fieldId}</h2>
            <form>
                <div>
                    <label htmlFor={fieldIdInput}>Field Trigger:</label>
                    <input id={fieldIdInput} type="text" value={binding.fieldId} readOnly disabled />
                </div>

                {formData?.actions?.map((action, index) => {
                    const typeId = `${binding.fieldId}-${index}-type`;
                    const targetId = `${binding.fieldId}-${index}-target`;
                    return (
                        <div key={index} style={{ border: '1px solid #eee', padding: '1rem', marginTop: '1rem' }}>
                            <h4>Action #{index + 1}</h4>
                            <div>
                                <label htmlFor={typeId}>Action Type:</label>
                                <select id={typeId} name="type" value={action.type} onChange={(e) => handleActionChange(e, index)}>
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
                                    onChange={(e) => handleActionChange(e, index)}
                                />
                            </div>
                            {action.type === 'setColor' && (
                                <div>
                                    <label>Color Expression:</label>
                                    <input
                                        type="text"
                                        name="color"
                                        // @ts-ignore
                                        value={typeof action.color === 'object' ? JSON.stringify(action.color) : action.color}
                                        onChange={(e) => handleActionChange(e, index)}
                                    />
                                </div>
                            )}
                            {action.type === 'setVisibility' && (
                                <div>
                                    <label>Visibility Expression:</label>
                                    <input
                                        type="text"
                                        name="value"
                                        // @ts-ignore
                                        value={typeof action.value === 'object' ? JSON.stringify(action.value) : action.value}
                                        onChange={(e) => handleActionChange(e, index)}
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
                                            // @ts-ignore
                                            value={action.baseAssetId || ''}
                                            onChange={(e) => handleActionChange(e, index)}
                                        />
                                    </div>
                                    <div>
                                        <label>Axes:</label>
                                        <div>
                                            {['x', 'y', 'z'].map((axis) => (
                                                <label key={axis} style={{ marginRight: '10px' }}>
                                                    <input
                                                        type="checkbox"
                                                        // @ts-ignore
                                                        checked={(action.axes || []).includes(axis)}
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
                                            // @ts-ignore
                                            value={action.anchor || ''}
                                            onChange={(e) => handleActionChange(e, index)}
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
                                            // @ts-ignore
                                            value={action.translate ? JSON.stringify(action.translate) : ''}
                                            onChange={(e) => handleActionChange(e, index)}
                                        />
                                    </div>
                                    <div>
                                        <label>Rotate (JSON):</label>
                                        <input
                                            type="text"
                                            name="rotate"
                                            // @ts-ignore
                                            value={action.rotate ? JSON.stringify(action.rotate) : ''}
                                            onChange={(e) => handleActionChange(e, index)}
                                        />
                                    </div>
                                    <div>
                                        <label>Scale (JSON):</label>
                                        <input
                                            type="text"
                                            name="scale"
                                            // @ts-ignore
                                            value={action.scale ? JSON.stringify(action.scale) : ''}
                                            onChange={(e) => handleActionChange(e, index)}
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
                                            // @ts-ignore
                                            value={action.fromAnchor || ''}
                                            onChange={(e) => handleActionChange(e, index)}
                                        />
                                    </div>
                                    <div>
                                        <label>To Anchor:</label>
                                        <input
                                            type="text"
                                            name="toAnchor"
                                            // @ts-ignore
                                            value={action.toAnchor || ''}
                                            onChange={(e) => handleActionChange(e, index)}
                                        />
                                    </div>
                                    <div>
                                        <label>Offset (JSON):</label>
                                        <input
                                            type="text"
                                            name="offset"
                                            // @ts-ignore
                                            value={action.offset ? JSON.stringify(action.offset) : ''}
                                            onChange={(e) => handleActionChange(e, index)}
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