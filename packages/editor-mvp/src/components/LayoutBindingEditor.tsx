import React from 'react';
import { ReflowLayoutAction } from '@triad/config';

interface LayoutBindingEditorProps {
    action: ReflowLayoutAction;
    onActionChange: (updatedAction: ReflowLayoutAction) => void;
}

export const LayoutBindingEditor: React.FC<LayoutBindingEditorProps> = ({ action, onActionChange }) => {

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        onActionChange({ ...action, [name]: value });
    };

    return (
        <div>
            <div>
                <label>Layout Mode:</label>
                <select name="layoutMode" value={action.layoutMode || 'linear'} onChange={handleInputChange}>
                    <option value="linear">Linear</option>
                    <option value="grid">Grid</option>
                    <option value="corners">Corners</option>
                </select>
            </div>
            <div>
                <label>Spacing:</label>
                <input
                    type="number"
                    name="spacing"
                    value={action.spacing || 0}
                    onChange={handleInputChange}
                />
            </div>
        </div>
    );
};
