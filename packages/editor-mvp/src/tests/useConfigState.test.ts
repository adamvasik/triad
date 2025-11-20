import { renderHook, act } from '@testing-library/react';
import { useConfigState } from '../hooks/useConfigState';
import { z } from 'zod';
import { ColorFieldSchema } from '@triad/config';

const initialConfig = {
  meta: { id: 'test', name: 'Test Config', version: '1.0' },
  assets: [],
  fields: [],
  bindings: [],
};

describe('useConfigState', () => {
  it('should initialize with default config', () => {
    const { result } = renderHook(() => useConfigState(initialConfig));
    expect(result.current.config).toEqual(initialConfig);
  });

  it('should add a new field', () => {
    const { result } = renderHook(() => useConfigState(initialConfig));
    const newField: z.infer<typeof ColorFieldSchema> = {
      id: 'color_1',
      type: 'color',
      label: 'New Color',
      default: '#ff0000',
    };

    act(() => {
      result.current.addField(newField);
    });

    expect(result.current.config.fields).toHaveLength(1);
    expect(result.current.config.fields[0]).toEqual(newField);
  });

  it('should update a field', () => {
    const { result } = renderHook(() => useConfigState({
      ...initialConfig,
      fields: [{ id: 'field_1', type: 'boolean', label: 'My Field', default: false }]
    }));

    act(() => {
      result.current.updateField('field_1', { label: 'Updated Label' });
    });

    expect(result.current.config.fields[0].label).toBe('Updated Label');
  });

  it('should add a binding', () => {
    const { result } = renderHook(() => useConfigState(initialConfig));
    const newBinding = { fieldId: 'field_1', stages: [] };

    act(() => {
      result.current.addBinding(newBinding);
    });

    expect(result.current.config.bindings).toHaveLength(1);
    expect(result.current.config.bindings[0]).toEqual(newBinding);
  });

  it('should update a field value', () => {
    const { result } = renderHook(() => useConfigState({
      ...initialConfig,
      fields: [{ id: 'field_1', type: 'color', label: 'My Color', default: '#ffffff' }]
    }));

    act(() => {
      result.current.updateFieldValue('field_1', '#000000');
    });

    expect(result.current.fieldValues['field_1']).toBe('#000000');
    expect(result.current.config.fields[0].default).toBe('#000000');
  });

  it('should select an item for editing', () => {
    const { result } = renderHook(() => useConfigState({
      ...initialConfig,
      fields: [{ id: 'field_1', type: 'boolean', label: 'My Field', default: false }]
    }));

    act(() => {
      result.current.selectItem('field', 'field_1');
    });

    expect(result.current.editingType).toBe('field');
    expect(result.current.selectedField?.id).toBe('field_1');
  });

  it('should toggle mesh selection', () => {
    const { result } = renderHook(() => useConfigState(initialConfig));

    act(() => {
      result.current.toggleMeshSelection('mesh_1');
    });

    expect(result.current.selectedMeshIds).toContain('mesh_1');

    act(() => {
      result.current.toggleMeshSelection('mesh_2');
    });

    expect(result.current.selectedMeshIds).toContain('mesh_1');
    expect(result.current.selectedMeshIds).toContain('mesh_2');

    act(() => {
      result.current.toggleMeshSelection('mesh_1');
    });

    expect(result.current.selectedMeshIds).not.toContain('mesh_1');
    expect(result.current.selectedMeshIds).toContain('mesh_2');
  });
});