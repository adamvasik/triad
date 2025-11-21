import React, { useState, useCallback, useRef, useEffect } from 'react';
import '../styles/resizable-layout.css';

interface ResizableSplitLayoutProps {
    left: React.ReactNode;
    right: React.ReactNode;
    initialLeftWidth?: number; // percentage
    minLeftWidth?: number; // percentage
    maxLeftWidth?: number; // percentage
    storageKey?: string; // localStorage key for persisting width
}

export const ResizableSplitLayout: React.FC<ResizableSplitLayoutProps> = ({
    left,
    right,
    initialLeftWidth = 50,
    minLeftWidth = 20,
    maxLeftWidth = 80,
    storageKey = 'split-layout-width',
}) => {
    // Load initial width from localStorage if available
    const getInitialWidth = () => {
        if (storageKey) {
            const stored = localStorage.getItem(storageKey);
            if (stored) {
                const parsed = parseFloat(stored);
                if (!isNaN(parsed) && parsed >= minLeftWidth && parsed <= maxLeftWidth) {
                    return parsed;
                }
            }
        }
        return initialLeftWidth;
    };

    const [leftWidth, setLeftWidth] = useState(getInitialWidth);
    const [isDragging, setIsDragging] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        setIsDragging(true);
    }, []);

    const handleMouseMove = useCallback(
        (e: MouseEvent) => {
            if (!isDragging || !containerRef.current) return;

            const container = containerRef.current;
            const containerRect = container.getBoundingClientRect();
            const newLeftWidth = ((e.clientX - containerRect.left) / containerRect.width) * 100;

            // Clamp the width
            const clampedWidth = Math.max(minLeftWidth, Math.min(maxLeftWidth, newLeftWidth));
            setLeftWidth(clampedWidth);

            // Persist to localStorage
            if (storageKey) {
                localStorage.setItem(storageKey, clampedWidth.toString());
            }
        },
        [isDragging, minLeftWidth, maxLeftWidth, storageKey]
    );

    const handleMouseUp = useCallback(() => {
        setIsDragging(false);
    }, []);

    useEffect(() => {
        if (isDragging) {
            document.addEventListener('mousemove', handleMouseMove);
            document.addEventListener('mouseup', handleMouseUp);
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';

            return () => {
                document.removeEventListener('mousemove', handleMouseMove);
                document.removeEventListener('mouseup', handleMouseUp);
                document.body.style.cursor = '';
                document.body.style.userSelect = '';
            };
        }
    }, [isDragging, handleMouseMove, handleMouseUp]);

    return (
        <div ref={containerRef} className="resizable-split-layout">
            <div
                className="resizable-split-left"
                style={{ width: `${leftWidth}%` }}
            >
                {left}
            </div>

            <div
                className={`resizable-split-divider ${isDragging ? 'dragging' : ''}`}
                onMouseDown={handleMouseDown}
            >
                <div className="resizable-split-divider-handle" />
            </div>

            <div
                className="resizable-split-right"
                style={{ width: `${100 - leftWidth}%` }}
            >
                {right}
            </div>
        </div>
    );
};
