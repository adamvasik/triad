import React from 'react';
import { z } from 'zod';
import { FieldSchema, DimensionFieldSchema, ColorFieldSchema, ScalarFieldSchema } from '@triad/config';
import { Input } from '../lib/ui/Input';
import { Dropdown } from '../lib/ui/Dropdown';

type Field = z.infer<typeof FieldSchema>;
type ScalarField = z.infer<typeof ScalarFieldSchema>;
type ColorField = z.infer<typeof ColorFieldSchema>;
type DimensionField = z.infer<typeof DimensionFieldSchema>;

interface FieldControlProps {
    field: Field;
    value: any;
    onChange: (value: any) => void;
}

export const FieldControl: React.FC<FieldControlProps> = ({ field, value, onChange }) => {
    const inputId = `control-${field.id}`;
    const currentValue = value ?? field.default;

    const renderScalar = (f: ScalarField) => {
        const min = f.min ?? 0;
        const max = f.max ?? 100;
        const step = 0.1; // Default step, could be configurable

        const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            onChange(parseFloat(e.target.value));
        };

        const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
            onChange(parseFloat(e.target.value));
        };

        if (f.control === 'slider') {
            return (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <input
                        id={inputId}
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={currentValue}
                        onChange={handleSliderChange}
                        style={{ flex: 1 }}
                    />
                    <span>{currentValue}</span>
                </div>
            );
        } else if (f.control === 'input-slider') {
            return (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <input
                        type="range"
                        min={min}
                        max={max}
                        step={step}
                        value={currentValue}
                        onChange={handleSliderChange}
                        style={{ flex: 1 }}
                    />
                    <Input
                        id={inputId}
                        type="number"
                        value={currentValue}
                        onChange={handleInputChange}
                        style={{ width: '80px' }}
                    />
                </div>
            );
        } else {
            // Default to input
            return (
                <Input
                    id={inputId}
                    type="number"
                    value={currentValue}
                    onChange={handleInputChange}
                    style={{ width: '100%' }}
                />
            );
        }
    };

    const renderColor = (f: ColorField) => {
        if (f.control === 'texture') {
            const isMinified = f.textureSettings?.minified;
            const isCircle = f.textureSettings?.swatchStyle === 'circle';

            // Mock texture options
            const textures = [
                { name: 'Wood', color: '#8B4513' },
                { name: 'Metal', color: '#C0C0C0' },
                { name: 'Plastic', color: '#FF0000' },
            ];

            return (
                <div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        {textures.map((tex) => (
                            <div
                                key={tex.name}
                                onClick={() => onChange(tex.color)}
                                style={{
                                    width: isMinified ? '20px' : '40px',
                                    height: isMinified ? '20px' : '40px',
                                    backgroundColor: tex.color,
                                    borderRadius: isCircle ? '50%' : '4px',
                                    cursor: 'pointer',
                                    border: currentValue === tex.color ? '2px solid blue' : '1px solid #ccc',
                                }}
                                title={tex.name}
                            />
                        ))}
                    </div>
                    {!isMinified && <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: '#666' }}>Select a texture (simulated by color)</div>}
                </div>
            );
        }

        return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input
                    id={inputId}
                    type="color"
                    value={currentValue}
                    onChange={(e) => onChange(e.target.value)}
                    style={{ height: '38px', padding: '0 2px' }}
                />
                <Input
                    type="text"
                    value={currentValue}
                    onChange={(e) => onChange(e.target.value)}
                    style={{ width: '100px' }}
                />
            </div>
        );
    };

    switch (field.type) {
        case 'scalar':
            return renderScalar(field as ScalarField);
        case 'color':
            return renderColor(field as ColorField);
        case 'boolean':
            return (
                <input
                    id={inputId}
                    type="checkbox"
                    checked={!!currentValue}
                    onChange={(e) => onChange(e.target.checked)}
                />
            );
        case 'enum':
            return (
                <Dropdown
                    options={field.options.map(opt => ({ label: opt, value: opt }))}
                    value={currentValue}
                    onChange={(val) => onChange(val)}
                    placeholder="Select option"
                />
            );
        case 'dimension':
            const dimField = field as DimensionField;
            return (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <input
                        id={inputId}
                        type="range"
                        min={dimField.min}
                        max={dimField.max}
                        step={1}
                        value={currentValue}
                        onChange={(e) => onChange(parseFloat(e.target.value))}
                        style={{ flex: 1 }}
                    />
                    <span>{currentValue} {dimField.unit || ''}</span>
                </div>
            );
        default:
            return <div>Unsupported field type</div>;
    }
};
