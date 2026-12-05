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

  it('should add a binding and preserve stages', () => {
    const { result } = renderHook(() => useConfigState(initialConfig));
    const newBinding = {
      fieldId: 'field_1',
      stages: [{ name: 'finalize' as const, actions: [] }],
    };

    act(() => {
      result.current.addBinding(newBinding);
    });

    expect(result.current.config.bindings).toHaveLength(1);
    expect(result.current.config.bindings[0]).toEqual(newBinding);
  });

  it('should update fieldValue without mutating field.default', () => {
    const { result } = renderHook(() => useConfigState({
      ...initialConfig,
      fields: [{ id: 'field_1', type: 'color', label: 'My Color', default: '#ffffff' }]
    }));

    act(() => {
      result.current.updateFieldValue('field_1', '#000000');
    });

    expect(result.current.fieldValues['field_1']).toBe('#000000');
    expect(result.current.config.fields[0].default).toBe('#ffffff');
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

  it('should support undo and redo for config edits', () => {
    const { result } = renderHook(() => useConfigState({
      ...initialConfig,
      fields: [{ id: 'field_1', type: 'boolean', label: 'Initial', default: false }]
    }));

    expect(result.current.canUndo).toBe(false);

    act(() => {
      result.current.updateField('field_1', { label: 'Changed' });
    });

    expect(result.current.config.fields[0].label).toBe('Changed');
    expect(result.current.canUndo).toBe(true);

    act(() => {
      result.current.undo();
    });

    expect(result.current.config.fields[0].label).toBe('Initial');
    expect(result.current.canRedo).toBe(true);

    act(() => {
      result.current.redo();
    });

    expect(result.current.config.fields[0].label).toBe('Changed');
  });

  it('should preserve live fieldValues when updating field metadata', () => {
    const { result } = renderHook(() => useConfigState({
      ...initialConfig,
      fields: [{ id: 'width', type: 'scalar', label: 'Width', default: 3 }]
    }));

    act(() => {
      result.current.updateFieldValue('width', 7);
    });
    expect(result.current.fieldValues['width']).toBe(7);

    act(() => {
      result.current.updateField('width', { label: 'Span Width' });
    });

    expect(result.current.fieldValues['width']).toBe(7);
  });

  it('should delete a field and its associated bindings', () => {
    const { result } = renderHook(() => useConfigState({
      ...initialConfig,
      fields: [{ id: 'field_1', type: 'boolean', label: 'My Field', default: false }],
      bindings: [{ fieldId: 'field_1', stages: [{ name: 'finalize', actions: [] }] }],
    }));

    act(() => {
      result.current.selectItem('field', 'field_1');
    });
    expect(result.current.selectedField?.id).toBe('field_1');

    act(() => {
      result.current.deleteField('field_1');
    });

    expect(result.current.config.fields).toHaveLength(0);
    expect(result.current.config.bindings).toHaveLength(0);
    expect(result.current.selectedField).toBeNull();
  });

  it('should delete a binding and clear binding selection', () => {
    const { result } = renderHook(() => useConfigState({
      ...initialConfig,
      fields: [{ id: 'field_1', type: 'boolean', label: 'My Field', default: false }],
      bindings: [{ fieldId: 'field_1', stages: [{ name: 'finalize', actions: [] }] }],
    }));

    act(() => {
      result.current.selectItem('binding', 'field_1');
    });
    expect(result.current.selectedBinding?.fieldId).toBe('field_1');

    act(() => {
      result.current.deleteBinding('field_1');
    });

    expect(result.current.config.bindings).toHaveLength(0);
    expect(result.current.selectedBinding).toBeNull();
  });

  it('should be a referential no-op and keep isDirty false when updateAssetNamedNodes repeats identical nodes', () => {
    const configWithAsset = {
      ...initialConfig,
      assets: [{ id: 'pergola', type: 'glb', url: '/pergola.glb' }],
    };
    const { result } = renderHook(() => useConfigState(configWithAsset));

    act(() => {
      result.current.updateAssetNamedNodes('pergola', ['Post', 'Beam']);
    });

    const firstConfigRef = result.current.config;
    expect(result.current.isDirty).toBe(false);
    expect(firstConfigRef.assets?.[0]?.namedNodes).toEqual({
      Post: 'Post',
      Beam: 'Beam',
    });

    act(() => {
      result.current.updateAssetNamedNodes('pergola', ['Post', 'Beam']);
    });

    expect(result.current.config).toBe(firstConfigRef);
    expect(result.current.isDirty).toBe(false);
  });
});