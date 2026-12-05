import React, { useState } from 'react';
import * as THREE from 'three';
import { InspectorNode } from './InspectorNode';
import { CheckIcon, CloseIcon, CopyIcon, SearchIcon } from '../Icons';

interface InspectorProps {
  scene: THREE.Object3D | null;
  selectedNodes: string[];
  onToggleNode: (nodeId: string) => void;
  onClearSelection?: () => void;
}

export const Inspector: React.FC<InspectorProps> = ({
  scene,
  selectedNodes,
  onToggleNode,
  onClearSelection,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [expandAllSignal, setExpandAllSignal] = useState<{ expanded: boolean; nonce: number }>({
    expanded: true,
    nonce: 0,
  });
  const [copied, setCopied] = useState(false);

  if (!scene) {
    return (
      <div className="studio-empty">
        <h3>No 3D Scene Loaded</h3>
        <p>Upload or select a .GLB asset to inspect its mesh and group hierarchy.</p>
      </div>
    );
  }

  const handleCopyNames = () => {
    if (selectedNodes.length === 0) return;
    navigator.clipboard?.writeText(selectedNodes.join(', '));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="inspector-root">
      <div className="inspector-toolbar">
        <div className="sidebar-search-wrap">
          <span className="sidebar-search-icon">
            <SearchIcon size={13} />
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search scene nodes..."
            className="studio-input sidebar-search-input"
          />
        </div>
        <div style={{ display: 'flex', gap: 6, justifyContent: 'space-between' }}>
          <button
            type="button"
            className="studio-btn studio-btn--sm"
            style={{ flex: 1 }}
            onClick={() => setExpandAllSignal((s) => ({ expanded: true, nonce: s.nonce + 1 }))}
          >
            Expand All
          </button>
          <button
            type="button"
            className="studio-btn studio-btn--sm"
            style={{ flex: 1 }}
            onClick={() => setExpandAllSignal((s) => ({ expanded: false, nonce: s.nonce + 1 }))}
          >
            Collapse All
          </button>
        </div>
      </div>

      {selectedNodes.length > 0 && (
        <div className="inspector-selection-bar">
          <span style={{ fontWeight: 600 }}>
            {selectedNodes.length} {selectedNodes.length === 1 ? 'node' : 'nodes'} selected
          </span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className="studio-btn studio-btn--sm"
              onClick={handleCopyNames}
              title="Copy selected node names"
            >
              {copied ? <CheckIcon size={11} /> : <CopyIcon size={11} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            {onClearSelection && (
              <button
                type="button"
                className="studio-btn studio-btn--sm studio-btn--icon"
                onClick={onClearSelection}
                title="Clear selection"
              >
                <CloseIcon size={11} />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="inspector-tree">
        <InspectorNode
          node={scene}
          selectedNodes={selectedNodes}
          onToggleNode={onToggleNode}
          searchQuery={searchQuery}
          expandSignal={expandAllSignal}
        />
      </div>
    </div>
  );
};
