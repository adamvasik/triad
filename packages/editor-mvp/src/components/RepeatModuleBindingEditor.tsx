import React from 'react';
import { RepeatModuleAction } from '@triad/config';

interface RepeatModuleBindingEditorProps {
    action: RepeatModuleAction;
    onActionChange: (updatedAction: RepeatModuleAction) => void;
}

export const RepeatModuleBindingEditor: React.FC<RepeatModuleBindingEditorProps> = ({ action, onActionChange }) => {

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        if (name === 'countExpr') {
            try {
                const parsedValue = JSON.parse(value);
                onActionChange({ ...action, [name]: parsedValue });
            } catch (error) {
                // Handle invalid JSON
                console.error("Invalid JSON in countExpr:", error);
            }
        } else {
            onActionChange({ ...action, [name]: value });
        }
    };

    return (
        <div>
            <div>
                <label>Prefab ID:</label>
                <input
                    type="text"
                    name="prefabId"
                    value={action.prefabId || ''}
                    onChange={handleInputChange}
                />
            </div>
            <div>
                <label>Target Container:</label>
                <input
                    type="text"
                    name="targetContainer"
                    value={action.targetContainer || ''}
                    onChange={handleInputChange}
                />
            </div>
            <div>
                <label>Axis:</label>
                <select name="axis" value={action.axis || 'x'} onChange={handleInputChange}>
                    <option value="x">X</option>
                    <option value="y">Y</option>
                    <option value="z">Z</option>
                </select>
            </div>
            <div>
                <label>Mode:</label>
                <select name="mode" value={action.mode || 'fit'} onChange={handleInputChange}>
                    <option value="fit">Fit</option>
                    <option value="fixed">Fixed</option>
                </select>
            </div>
            <div>
                <label>Module Length:</label>
                <input
                    type="text"
                    name="moduleLength"
                    value={typeof action.moduleLength === 'object' ? JSON.stringify(action.moduleLength) : String(action.moduleLength ?? '')}
                    onChange={handleInputChange}
                />
            </div>
            <div>
                <label>Spacing:</label>
                <input
                    type="text"
                    name="spacing"
                    value={typeof action.spacing === 'object' ? JSON.stringify(action.spacing) : String(action.spacing ?? '')}
                    onChange={handleInputChange}
                />
            </div>
            <div>
                <label>Count Expression (JSON):</label>
                <input
                    type="text"
                    name="countExpr"
                    value={action.countExpr ? JSON.stringify(action.countExpr) : ''}
                    onChange={handleInputChange}
                />
            </div>
        </div>
    );
};
