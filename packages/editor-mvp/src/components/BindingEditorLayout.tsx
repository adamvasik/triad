import React from 'react';
import { ResizableSplitLayout } from './ResizableSplitLayout';
import { ReactFlowBindingEditor } from './ReactFlowBindingEditor';
import { Binding, Field } from '@triad/config';
import { CloseIcon, GitBranchIcon, MaximizeIcon, MinimizeIcon } from './Icons';
import '../styles/resizable-layout.css';

interface BindingEditorLayoutProps {
  fieldId: string | null;
  bindings: Binding[];
  fields: Field[];
  preview3D: React.ReactNode;
  isFullScreen: boolean;
  onUpdateBindings: (bindings: Binding[]) => void;
  onToggleFullScreen: () => void;
  onClose: () => void;
  fieldValues: Record<string, any>;
  onFieldValueChange: (fieldId: string, value: any) => void;
  onSelectStage?: (stage: string) => void;
}

export const BindingEditorLayout: React.FC<BindingEditorLayoutProps> = ({
  fieldId,
  bindings,
  fields,
  preview3D,
  isFullScreen,
  onUpdateBindings,
  onToggleFullScreen,
  onClose,
  fieldValues,
  onFieldValueChange,
  onSelectStage,
}) => {
  if (!fieldId) {
    return null;
  }

  const currentField = fields.find((f) => f.id === fieldId);
  const fieldLabel = currentField?.label || fieldId;

  const editorContent = (
    <div className={`binding-editor-layout ${isFullScreen ? 'fullscreen' : ''}`}>
      <div className="binding-editor-header">
        <div className="binding-editor-title">
          <GitBranchIcon size={14} />
          <span>Flow Graph: {fieldLabel}</span>
        </div>
        <div className="binding-editor-controls">
          <button
            type="button"
            className="binding-editor-btn"
            onClick={onToggleFullScreen}
            title={isFullScreen ? 'Exit full screen' : 'Expand flow graph'}
          >
            {isFullScreen ? <MinimizeIcon size={13} /> : <MaximizeIcon size={13} />}
            {isFullScreen ? 'Split View' : 'Full Screen'}
          </button>
          <button
            type="button"
            className="binding-editor-btn"
            onClick={onClose}
            title="Close flow graph"
          >
            <CloseIcon size={13} />
            Close
          </button>
        </div>
      </div>
      <div className="binding-editor-content">
        <ReactFlowBindingEditor
          fieldId={fieldId}
          bindings={bindings}
          fields={fields}
          onUpdateBindings={onUpdateBindings}
          fieldValues={fieldValues}
          onFieldValueChange={onFieldValueChange}
          onSelectStage={onSelectStage}
        />
      </div>
    </div>
  );

  if (isFullScreen) {
    return editorContent;
  }

  return (
    <ResizableSplitLayout
      left={preview3D}
      right={editorContent}
      initialLeftWidth={52}
      minLeftWidth={30}
      maxLeftWidth={75}
      storageKey="binding-editor-split-width"
    />
  );
};
