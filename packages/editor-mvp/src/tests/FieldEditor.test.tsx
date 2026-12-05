import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { FieldEditor } from '../components/FieldEditor';
import { z } from 'zod';
import { ColorFieldSchema } from '@triad/config';

const mockUpdateField = jest.fn();

const colorField: z.infer<typeof ColorFieldSchema> = {
  id: 'car_color',
  type: 'color',
  label: 'Car Color',
  default: '#ffffff',
};

describe('FieldEditor', () => {
  beforeEach(() => {
    mockUpdateField.mockClear();
  });

  it('should render a message when no field is selected', () => {
    render(<FieldEditor field={null} onUpdateField={mockUpdateField} />);
    expect(screen.getByText('Select a field to edit its properties.')).toBeInTheDocument();
  });

  it('should render the correct inputs for a color field', () => {
    render(<FieldEditor field={colorField} onUpdateField={mockUpdateField} />);
    
    expect(screen.getByLabelText('Label:')).toHaveValue('Car Color');
    expect(screen.getByLabelText('Default Value:')).toHaveValue('#ffffff');
  });

  it('should call onUpdateField when a field property is changed', () => {
    render(<FieldEditor field={colorField} onUpdateField={mockUpdateField} />);
    
    const labelInput = screen.getByLabelText('Label:');
    fireEvent.change(labelInput, { target: { value: 'New Label' } });

    expect(mockUpdateField).toHaveBeenCalledWith('car_color', { label: 'New Label' });
  });

  it('should call onUpdateField when the color value is changed', () => {
    render(<FieldEditor field={colorField} onUpdateField={mockUpdateField} />);
    
    const colorInput = screen.getByLabelText('Default Value:');
    fireEvent.input(colorInput, { target: { value: '#ff0000' } });

    expect(mockUpdateField).toHaveBeenCalledWith('car_color', { default: '#ff0000' });
  });

  it('commits enum options on blur without stripping mid-typing commas and supports ConditionBuilder', () => {
    const enumField: any = {
      id: 'roofType',
      type: 'enum',
      label: 'Roof Type',
      options: ['glass', 'louvers'],
      default: 'glass',
    };
    const showRoofField: any = {
      id: 'showRoof',
      type: 'boolean',
      label: 'Show Roof',
      default: true,
    };

    render(
      <FieldEditor
        field={enumField}
        allFields={[showRoofField, enumField]}
        onUpdateField={mockUpdateField}
      />,
    );

    const optInput = screen.getByLabelText('Options (comma-separated):');
    fireEvent.change(optInput, { target: { value: 'glass, louvers, textile' } });
    expect(mockUpdateField).not.toHaveBeenCalled();

    fireEvent.blur(optInput);
    expect(mockUpdateField).toHaveBeenCalledWith('roofType', {
      options: ['glass', 'louvers', 'textile'],
      default: 'glass',
    });

    fireEvent.click(screen.getByRole('button', { name: /\+ Add Visibility Condition/i }));
    expect(mockUpdateField).toHaveBeenCalledWith('roofType', {
      visibilityRule: { '==': [{ var: 'fields.showRoof' }, true] },
    });
  });
});