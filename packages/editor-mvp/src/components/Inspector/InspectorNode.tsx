import React, { useEffect, useState } from 'react';
import * as THREE from 'three';
import { ChevronDownIcon, ChevronRightIcon } from '../Icons';

interface InspectorNodeProps {
  node: THREE.Object3D;
  selectedNodes: string[];
  onToggleNode: (nodeId: string) => void;
  depth?: number;
  searchQuery?: string;
  expandSignal?: { expanded: boolean; nonce: number };
}

function nodeOrDescendantMatches(node: THREE.Object3D, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  if ((node.name || '').toLowerCase().includes(q)) return true;
  return node.children.some((child) => nodeOrDescendantMatches(child, q));
}

export const InspectorNode: React.FC<InspectorNodeProps> = ({
  node,
  selectedNodes,
  onToggleNode,
  depth = 0,
  searchQuery = '',
  expandSignal,
}) => {
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    if (expandSignal && expandSignal.nonce > 0) {
      setExpanded(expandSignal.expanded);
    }
  }, [expandSignal]);

  const trimmedQuery = searchQuery.trim();
  if (trimmedQuery && !nodeOrDescendantMatches(node, trimmedQuery)) {
    return null;
  }

  const hasChildren = node.children.length > 0;
  const nodeName = node.name || '';
  const isSelected = nodeName !== '' && selectedNodes.includes(nodeName);
  const isExpanded = trimmedQuery ? true : expanded;

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (nodeName) {
      onToggleNode(nodeName);
    } else if (hasChildren) {
      setExpanded((prev) => !prev);
    }
  };

  const handleExpand = (e: React.MouseEvent) => {
    e.stopPropagation();
    setExpanded((prev) => !prev);
  };

  return (
    <div className="inspector-node" style={{ paddingLeft: `${Math.min(depth, 6) * 10}px` }}>
      <div
        className={`inspector-node-content ${isSelected ? 'selected' : ''}`}
        onClick={handleToggle}
        title={nodeName ? `Click to select "${nodeName}"` : node.type}
      >
        <span
          onClick={hasChildren ? handleExpand : undefined}
          style={{
            width: 16,
            height: 16,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: hasChildren ? 'pointer' : 'default',
            userSelect: 'none',
            color: 'var(--studio-text-muted)',
            flexShrink: 0,
          }}
        >
          {hasChildren ? (
            isExpanded ? (
              <ChevronDownIcon size={12} />
            ) : (
              <ChevronRightIcon size={12} />
            )
          ) : (
            <span style={{ fontSize: 10 }}>•</span>
          )}
        </span>
        <span
          style={{
            flex: 1,
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {node.name || `<${node.type}>`}
        </span>
        <span
          style={{
            fontSize: '10px',
            color: 'var(--studio-text-muted)',
            background: 'var(--studio-surface-subtle)',
            padding: '1px 5px',
            borderRadius: 4,
            flexShrink: 0,
          }}
        >
          {node.type}
        </span>
      </div>
      {isExpanded && hasChildren && (
        <div>
          {node.children.map((child) => (
            <InspectorNode
              key={child.uuid}
              node={child}
              selectedNodes={selectedNodes}
              onToggleNode={onToggleNode}
              depth={depth + 1}
              searchQuery={searchQuery}
              expandSignal={expandSignal}
            />
          ))}
        </div>
      )}
    </div>
  );
};
