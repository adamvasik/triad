import React from 'react';

interface EditorLayoutProps {
    sidebar: React.ReactNode;
    main: React.ReactNode;
    properties: React.ReactNode;
    inspector: React.ReactNode;
    bottomPanel?: React.ReactNode;
}

export const EditorLayout: React.FC<EditorLayoutProps> = ({
    sidebar,
    main,
    properties,
    inspector,
    bottomPanel
}) => {
    return (
        <div className="editor-layout" style={{ display: 'flex', height: '100vh', width: '100vw', overflow: 'hidden', background: '#f5f5f5' }}>
            {/* Left Sidebar */}
            <div className="editor-sidebar" style={{ width: '300px', borderRight: '1px solid #ddd', background: 'white', display: 'flex', flexDirection: 'column' }}>
                {sidebar}
            </div>

            {/* Main Content Area */}
            <div className="editor-main" style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative' }}>
                <div style={{ flex: 1, position: 'relative' }}>
                    {main}
                </div>
                {bottomPanel && (
                    <div style={{ height: '200px', borderTop: '1px solid #ddd', background: 'white' }}>
                        {bottomPanel}
                    </div>
                )}
            </div>

            {/* Right Panel (Properties + Inspector) */}
            <div className="editor-right-panel" style={{ width: '350px', borderLeft: '1px solid #ddd', background: 'white', display: 'flex', flexDirection: 'column' }}>
                <div style={{ flex: 1, overflowY: 'auto', borderBottom: '1px solid #ddd' }}>
                    {properties}
                </div>
                <div style={{ height: '300px', display: 'flex', flexDirection: 'column' }}>
                    {inspector}
                </div>
            </div>
        </div>
    );
};
