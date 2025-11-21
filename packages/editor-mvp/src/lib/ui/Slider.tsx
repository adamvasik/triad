import React from 'react';

export const Slider: React.FC<{ value: number; onChange: (value: number) => void }> = ({ value, onChange }) => {
    return (
        <input type="range" value={value} onChange={(e) => onChange(Number(e.target.value))} />
    );
};