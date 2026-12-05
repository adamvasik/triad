import React from 'react';

interface EditorLayoutProps {
  sidebar: React.ReactNode;
  main: React.ReactNode;
  properties: React.ReactNode;
  inspector?: React.ReactNode;
  bottomPanel?: React.ReactNode;
  topBar?: React.ReactNode;
  height?: string;
  leftCollapsed?: boolean;
  rightCollapsed?: boolean;
  isCompactViewport?: boolean;
  onCloseLeft?: () => void;
  onCloseRight?: () => void;
}

export const EditorLayout: React.FC<EditorLayoutProps> = ({
  sidebar,
  main,
  properties,
  inspector,
  bottomPanel,
  topBar,
  height = '100dvh',
  leftCollapsed = false,
  rightCollapsed = false,
  isCompactViewport = false,
  onCloseLeft,
  onCloseRight,
}) => {
  const showBackdrop = isCompactViewport && (!leftCollapsed || !rightCollapsed);

  return (
    <div
      className="triad-editor-root"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height,
        width: '100%',
        overflow: 'hidden',
      }}
    >
      {topBar && <div className="editor-topbar">{topBar}</div>}

      <div className="editor-layout">
        {showBackdrop && (
          <div
            className="editor-drawer-backdrop"
            onClick={() => {
              onCloseLeft?.();
              onCloseRight?.();
            }}
            aria-hidden="true"
          />
        )}

        {/* Left Explorer */}
        {!leftCollapsed && <aside className="editor-sidebar">{sidebar}</aside>}

        {/* Main 3D / Flow Viewport + Pricing Dock */}
        <section className="editor-main">
          <div className="editor-main-canvas">{main}</div>
          {bottomPanel && <div className="editor-bottom-dock">{bottomPanel}</div>}
        </section>

        {/* Right Inspector Panel (full height when inspector is hosted in left tabs) */}
        {!rightCollapsed && (
          <aside className="editor-right-panel">
            <div
              style={{
                flex: 1,
                minHeight: 0,
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
              }}
            >
              {properties}
            </div>
            {inspector && (
              <div
                style={{
                  height: '240px',
                  flexShrink: 0,
                  borderTop: '1px solid var(--studio-border)',
                  display: 'flex',
                  flexDirection: 'column',
                  overflowY: 'auto',
                }}
              >
                {inspector}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
