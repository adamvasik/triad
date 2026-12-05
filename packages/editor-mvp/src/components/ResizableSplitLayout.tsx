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
    const [isVertical, setIsVertical] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        const updateOrientation = (width: number) => {
            if (width > 0) {
                setIsVertical(width < 760);
            }
        };

        updateOrientation(el.getBoundingClientRect().width);

        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver((entries) => {
            for (const entry of entries) {
                updateOrientation(entry.contentRect.width);
            }
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    const updateSplitFromPoint = useCallback(
        (clientX: number, clientY: number) => {
            if (!containerRef.current) return;
            const containerRect = containerRef.current.getBoundingClientRect();
            const rawPct = isVertical
                ? ((clientY - containerRect.top) / Math.max(containerRect.height, 1)) * 100
                : ((clientX - containerRect.left) / Math.max(containerRect.width, 1)) * 100;

            const clampedWidth = Math.max(minLeftWidth, Math.min(maxLeftWidth, rawPct));
            setLeftWidth(clampedWidth);

            if (storageKey) {
                localStorage.setItem(storageKey, clampedWidth.toString());
            }
        },
        [isVertical, minLeftWidth, maxLeftWidth, storageKey]
    );

    const handlePointerDown = useCallback((e: React.PointerEvent) => {
        e.preventDefault();
        setIsDragging(true);
    }, []);

    const handleMouseDown = useCallback((e: React.MouseEvent) => {
        e.preventDefault();
        setIsDragging(true);
    }, []);

    useEffect(() => {
        if (!isDragging) return;

        const handlePointerMove = (e: PointerEvent) => {
            updateSplitFromPoint(e.clientX, e.clientY);
        };
        const handleMouseMove = (e: MouseEvent) => {
            updateSplitFromPoint(e.clientX, e.clientY);
        };
        const handleStop = () => {
            setIsDragging(false);
        };

        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handleStop);
        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleStop);
        document.body.style.cursor = isVertical ? 'row-resize' : 'col-resize';
        document.body.style.userSelect = 'none';

        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handleStop);
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleStop);
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        };
    }, [isDragging, isVertical, updateSplitFromPoint]);

    const firstPaneStyle = isVertical
        ? { width: '100%', height: `${leftWidth}%` }
        : { width: `${leftWidth}%`, height: '100%' };

    const secondPaneStyle = isVertical
        ? { width: '100%', height: `${100 - leftWidth}%` }
        : { width: `${100 - leftWidth}%`, height: '100%' };

    return (
        <div
            ref={containerRef}
            className={`resizable-split-layout ${isVertical ? 'resizable-split-layout--vertical' : ''}`}
        >
            <div className="resizable-split-left" style={firstPaneStyle}>
                {left}
            </div>

            <div
                className={`resizable-split-divider ${isDragging ? 'dragging' : ''}`}
                onPointerDown={handlePointerDown}
                onMouseDown={handleMouseDown}
                role="separator"
                aria-orientation={isVertical ? 'horizontal' : 'vertical'}
            >
                <div className="resizable-split-divider-handle" />
            </div>

            <div className="resizable-split-right" style={secondPaneStyle}>
                {right}
            </div>
        </div>
    );
};
