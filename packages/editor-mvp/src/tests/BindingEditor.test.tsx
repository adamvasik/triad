import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { BindingEditor } from '../components/BindingEditor';
import { z } from 'zod';
import { BindingSchema, FieldSchema } from '@triad/config';

const mockUpdateBinding = jest.fn();
const mockCreateBinding = jest.fn();

const fields: z.infer<typeof FieldSchema>[] = [
  { id: 'field_1', type: 'color', label: 'Color', default: '#fff' },
];

const binding: z.infer<typeof BindingSchema> = {
  fieldId: 'field_1',
  stages: [
    {
      name: 'finalize',
      actions: [
        {
          type: 'setColor',
          target: ['body'],
          color: { var: 'fields.field_1' },
        },
      ],
    },
  ],
};

describe('BindingEditor', () => {
  beforeEach(() => {
    mockUpdateBinding.mockClear();
    mockCreateBinding.mockClear();
  });

  it('should render a message when no binding is selected', () => {
    render(<BindingEditor binding={null} fields={fields} onUpdateBinding={mockUpdateBinding} onCreateBinding={mockCreateBinding} />);
    expect(screen.getByText('Select a binding to edit, or create a new one.')).toBeInTheDocument();
  });

  it('should render the correct inputs for a binding', () => {
    render(<BindingEditor binding={binding} fields={fields} onUpdateBinding={mockUpdateBinding} onCreateBinding={mockCreateBinding} />);
    
    fireEvent.change(screen.getByLabelText('Stage:'), { target: { value: 'finalize' } });

    expect(screen.getByLabelText('Field Trigger:')).toHaveValue('field_1');
    expect(screen.getByLabelText('Action Type:')).toHaveValue('setColor');
    expect(screen.getByLabelText('Target Node(s) (comma-separated):')).toHaveValue('body');
  });

  it('should call onUpdateBinding when an action property is changed', () => {
    render(<BindingEditor binding={binding} fields={fields} onUpdateBinding={mockUpdateBinding} onCreateBinding={mockCreateBinding} />);
    
    fireEvent.change(screen.getByLabelText('Stage:'), { target: { value: 'finalize' } });
    const targetInput = screen.getByLabelText('Target Node(s) (comma-separated):');
    fireEvent.change(targetInput, { target: { value: 'body, spoiler' } });

    expect(mockUpdateBinding).toHaveBeenCalledWith('field_1', expect.objectContaining({
        stages: expect.arrayContaining([
            expect.objectContaining({
                name: 'finalize',
                actions: expect.arrayContaining([
                    expect.objectContaining({
                        target: ['body', 'spoiler']
                    })
                ])
            })
        ])
    }));
  });
});