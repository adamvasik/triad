import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { BindingEditor } from '../components/BindingEditor';
import { z } from 'zod';
import { BindingSchema, FieldSchema } from '@triad/config';

const mockUpdateBinding = jest.fn();
const mockCreateBinding = jest.fn();

const fields: z.infer<typeof FieldSchema>[] = [
  { id: 'field_1', type: 'color', label: 'Color', default: '#ffffff' },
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
    render(
      <BindingEditor
        binding={null}
        fields={fields}
        onUpdateBinding={mockUpdateBinding}
        onCreateBinding={mockCreateBinding}
      />
    );
    expect(screen.getByText('Select a binding to edit, or create a new one.')).toBeInTheDocument();
  });

  it('should render the correct inputs for a binding', () => {
    render(
      <BindingEditor
        binding={binding}
        fields={fields}
        availableNodes={['body', 'spoiler']}
        onUpdateBinding={mockUpdateBinding}
        onCreateBinding={mockCreateBinding}
      />
    );

    fireEvent.change(screen.getByLabelText('Stage:'), { target: { value: 'finalize' } });

    expect(screen.getByLabelText('Field Trigger:')).toHaveValue('field_1');
    expect(screen.getByLabelText('Action Type:')).toHaveValue('setColor');
    expect(screen.getByText('body')).toBeInTheDocument();
  });

  it('should call onUpdateBinding when a target node is added via TargetSelector', () => {
    render(
      <BindingEditor
        binding={binding}
        fields={fields}
        availableNodes={['body', 'spoiler']}
        onUpdateBinding={mockUpdateBinding}
        onCreateBinding={mockCreateBinding}
      />
    );

    fireEvent.change(screen.getByLabelText('Stage:'), { target: { value: 'finalize' } });
    const searchInput = screen.getByPlaceholderText('Search nodes...');
    fireEvent.change(searchInput, { target: { value: 'spoiler' } });
    fireEvent.click(screen.getByText('spoiler'));

    expect(mockUpdateBinding).toHaveBeenCalledWith(
      'field_1',
      expect.objectContaining({
        stages: expect.arrayContaining([
          expect.objectContaining({
            name: 'finalize',
            actions: expect.arrayContaining([
              expect.objectContaining({
                target: ['body', 'spoiler'],
              }),
            ]),
          }),
        ]),
      })
    );
  });

  it('should auto-select the first non-empty stage', () => {
    render(
      <BindingEditor
        binding={binding}
        fields={fields}
        availableNodes={['body', 'spoiler']}
        onUpdateBinding={mockUpdateBinding}
        onCreateBinding={mockCreateBinding}
      />
    );

    expect(screen.getByLabelText('Stage:')).toHaveValue('finalize');
    expect(screen.getByLabelText('Action Type:')).toHaveValue('setColor');
  });

  it('should allow deleting an action from the current stage', () => {
    render(
      <BindingEditor
        binding={binding}
        fields={fields}
        availableNodes={['body', 'spoiler']}
        onUpdateBinding={mockUpdateBinding}
        onCreateBinding={mockCreateBinding}
      />
    );

    fireEvent.click(screen.getByTitle('Delete action'));

    expect(mockUpdateBinding).toHaveBeenCalledWith('field_1', {
      stages: [
        expect.objectContaining({
          name: 'finalize',
          actions: [],
        }),
      ],
    });
  });

  it('should add selectedSceneNodes via quick assign button', () => {
    render(
      <BindingEditor
        binding={binding}
        fields={fields}
        availableNodes={['body', 'spoiler']}
        selectedSceneNodes={['spoiler']}
        onUpdateBinding={mockUpdateBinding}
        onCreateBinding={mockCreateBinding}
      />
    );

    fireEvent.click(screen.getByText('+ Use Selected Scene Nodes (1)'));

    expect(mockUpdateBinding).toHaveBeenCalledWith(
      'field_1',
      expect.objectContaining({
        stages: expect.arrayContaining([
          expect.objectContaining({
            name: 'finalize',
            actions: expect.arrayContaining([
              expect.objectContaining({
                target: ['body', 'spoiler'],
              }),
            ]),
          }),
        ]),
      })
    );
  });
});
