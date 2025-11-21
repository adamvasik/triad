import React from 'react';
import { ResizableSplitLayout } from './ResizableSplitLayout';
import { ReactFlowBindingEditor } from './ReactFlowBindingEditor';
import { Binding, Field } from '@triad/config';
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
}) => {
    if (!fieldId) {
        return null;
    }

    const currentField = fields.find(f => f.id === fieldId);
    const fieldLabel = currentField?.label || fieldId;

    const editorContent = (
        <div className={`binding-editor-layout ${isFullScreen ? 'fullscreen' : ''}`}>
            <div className="binding-editor-header">
                <div className="binding-editor-title">
                    {isFullScreen && '← '}
                    Binding Editor: {fieldLabel}
                </div>
                <div className="binding-editor-controls">
                    {isFullScreen && (
                        <button className="binding-editor-btn" onClick={onClose}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M15 19l-7-7 7-7" />
                            </svg>
                            Back
                        </button>
                    )}
                    <button className="binding-editor-btn" onClick={onToggleFullScreen}>
                        {isFullScreen ? (
                            <>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                                </svg>
                                Split View
                            </>
                        ) : (
                            <>
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                                </svg>
                                Full Screen
                            </>
                        )}
                    </button>
                </div>
            </div>
            <div className="binding-editor-content">
                <ReactFlowBindingEditor
                    fieldId={fieldId}
                    bindings={bindings}
                    fields={fields}
                    onUpdateBindings={onUpdateBindings}
                />
            </div>
        </div>
    );

    // Full-screen mode: editor only
    if (isFullScreen) {
        return editorContent;
    }

    // Split-screen mode: 3D preview on left, editor on right
    return (
        <ResizableSplitLayout
            left={preview3D}
            right={editorContent}
            initialLeftWidth={50}
            minLeftWidth={30}
            maxLeftWidth={70}
            storageKey="binding-editor-split-width"
        />
    );
};
