import React, { useState } from 'react';

interface ExpressionEditorProps {
  initialValue: string;
  onChange: (value: string) => void;
}

export const ExpressionEditor: React.FC<ExpressionEditorProps> = ({ initialValue, onChange }) => {
  const [value, setValue] = useState(initialValue);

  const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    setValue(event.target.value);
    onChange(event.target.value);
  };

  return (
    <div className="expression-editor">
      <textarea
        value={value}
        onChange={handleChange}
        rows={10}
        style={{ width: '100%', fontFamily: 'monospace' }}
      />
    </div>
  );
};
