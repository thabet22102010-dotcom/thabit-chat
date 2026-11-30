import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

interface ZoomableStreamCanvasProps {
  children: React.ReactNode;
  isFullscreen?: boolean;
  compactControls?: boolean;
  controlsPosition?: 'top-left' | 'top-right';
  onDoubleClick?: () => void;
  className?: string;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.25;

export const ZoomableStreamCanvas: React.FC<ZoomableStreamCanvasProps> = ({
  children,
  isFullscreen = false,
  compactControls = false,
  controlsPosition = 'top-left',
  onDoubleClick,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const zoomRef = useRef(zoom);
  const panRef = useRef(pan);
  zoomRef.current = zoom;
  panRef.current = pan;

  const dragRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const clampPan = useCallback((nextX: number, nextY: number, targetZoom: number) => {
    if (targetZoom <= 1.001) return { x: 0, y: 0 };
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      return { x: nextX, y: nextY };
    }
    const maxX = Math.max(0, (rect.width * (targetZoom - 1)) / 2);
    const maxY = Math.max(0, (rect.height * (targetZoom - 1)) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nextX)),
      y: Math.max(-maxY, Math.min(maxY, nextY)),
    };
  }, []);

  const applyZoom = useCallback(
    (nextZoomRaw: number, clientX?: number, clientY?: number) => {
      const nextZoom =
        nextZoomRaw <= 1.02
          ? 1
          : Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(nextZoomRaw * 100) / 100));
      const oldZoom = zoomRef.current;
      const oldPan = panRef.current;

      if (nextZoom === 1) {
        setZoom(1);
        setPan({ x: 0, y: 0 });
        return;
      }

      const rect = containerRef.current?.getBoundingClientRect();
      if (rect && typeof clientX === 'number' && typeof clientY === 'number') {
        const cx = clientX - (rect.left + rect.width / 2);
        const cy = clientY - (rect.top + rect.height / 2);
        const scaleRatio = nextZoom / oldZoom;
        const targetPanX = cx - (cx - oldPan.x) * scaleRatio;
        const targetPanY = cy - (cy - oldPan.y) * scaleRatio;
        setZoom(nextZoom);
        setPan(clampPan(targetPanX, targetPanY, nextZoom));
      } else {
        setZoom(nextZoom);
        setPan(clampPan(oldPan.x, oldPan.y, nextZoom));
      }
    },
    [clampPan]
  );

  // Non-passive wheel listener so holding Ctrl + Mouse Wheel zooms the stream cleanly without zooming the browser page
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      e.stopPropagation();

      if (e.deltaY === 0) return;
      const direction = e.deltaY < 0 ? 1 : -1;
      const step = Math.abs(e.deltaY) > 60 ? 0.25 : 0.15;
      const nextZoom = zoomRef.current + direction * step;
      applyZoom(nextZoom, e.clientX, e.clientY);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [applyZoom]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoomRef.current <= 1 || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, select, textarea, [data-no-pan="true"]')) {
      return;
    }
    e.preventDefault();
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: panRef.current.x,
      origY: panRef.current.y,
    };

    const onMove = (ev: PointerEvent) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      setPan(clampPan(dragRef.current.origX + dx, dragRef.current.origY + dy, zoomRef.current));
    };

    const onUp = () => {
      dragRef.current = null;
      setIsDragging(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const resetZoom = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const zoomPercent = Math.round(zoom * 100);
  const posClass = controlsPosition === 'top-right' ? 'top-2.5 right-2.5' : 'top-2.5 left-2.5';

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onDoubleClick={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest('button, [data-no-pan="true"]')) return;
        onDoubleClick?.();
      }}
      className={`relative w-full h-full overflow-hidden select-none ${
        zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
      } ${className}`}
    >
      <div
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
          transformOrigin: 'center center',
        }}
        className={`w-full h-full ${isDragging ? '' : 'transition-transform duration-75 ease-out'}`}
      >
        {children}
      </div>

      {/* Zoom Controls HUD */}
      <div
        data-no-pan="true"
        onPointerDown={(e) => e.stopPropagation()}
        className={`absolute ${posClass} z-20 flex items-center gap-1 rounded-xl border border-white/15 bg-black/70 backdrop-blur-md px-1.5 py-1 text-white shadow-lg`}
      >
        <button
          type="button"
          onClick={() => applyZoom(zoom - ZOOM_STEP)}
          disabled={zoom <= MIN_ZOOM}
          title="تصغير (Ctrl + عجلة الماوس للخلف)"
          aria-label="تصغير البث"
          className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={resetZoom}
          title={
            zoom > 1
              ? 'إعادة الحجم الطبيعي 100%'
              : 'اضغط باستمرار على Ctrl مع عجلة الماوس للتكبير والتصغير'
          }
          className="px-1.5 py-0.5 text-[11px] font-mono font-bold tabular-nums rounded hover:bg-white/15 cursor-pointer"
        >
          {zoomPercent}%
        </button>

        <button
          type="button"
          onClick={() => applyZoom(zoom + ZOOM_STEP)}
          disabled={zoom >= MAX_ZOOM}
          title="تكبير (Ctrl + عجلة الماوس للأمام)"
          aria-label="تكبير البث"
          className="flex h-6 w-6 items-center justify-center rounded-lg hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>

        {zoom > 1 && (
          <button
            type="button"
            onClick={resetZoom}
            title="إرجاع الزوم إلى 100%"
            aria-label="إرجاع الزوم"
            className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-white cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        )}

        {(!compactControls || isFullscreen) && (
          <span className="hidden md:inline-block pr-1.5 pl-1 text-[10px] text-slate-300 border-r border-white/15 whitespace-nowrap">
            Ctrl + عجلة الماوس للزوم
          </span>
        )}
      </div>
    </div>
  );
};
