import React, { useEffect, useRef, useState } from 'react';
import {
  ExternalLink,
  GripHorizontal,
  Maximize2,
  Minimize2,
  Monitor,
  PictureInPicture2,
  X,
} from 'lucide-react';
import { ZoomableStreamCanvas } from './ZoomableStreamCanvas';

export interface DetachedStreamInfo {
  key: string;
  stream: MediaStream;
  title: string;
  mirrored?: boolean;
  isScreen?: boolean;
}

interface DocumentPiPWindowApi {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
}

export async function openDetachedStreamWindow(
  info: DetachedStreamInfo,
  onFallbackFloating: (item: DetachedStreamInfo) => void
): Promise<'document-pip' | 'floating'> {
  if (typeof window !== 'undefined') {
    const docPiP = (window as unknown as { documentPictureInPicture?: DocumentPiPWindowApi })
      .documentPictureInPicture;
    if (docPiP && typeof docPiP.requestWindow === 'function') {
      try {
        const pipWin = await docPiP.requestWindow({
          width: info.isScreen ? 960 : 560,
          height: info.isScreen ? 560 : 420,
        });
        pipWin.document.documentElement.dir = 'rtl';
        pipWin.document.documentElement.lang = 'ar';
        pipWin.document.title = `${info.title} · ثابت شات`;

        const style = pipWin.document.createElement('style');
        style.textContent = `
          html, body {
            margin: 0;
            padding: 0;
            width: 100%;
            height: 100%;
            background: #080B10;
            color: #F8FAFC;
            font-family: system-ui, -apple-system, sans-serif;
            display: flex;
            flex-direction: column;
            overflow: hidden;
          }
          .bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 8px 12px;
            background: #111622;
            border-bottom: 1px solid rgba(255,255,255,0.1);
            font-size: 12px;
            font-weight: 700;
            flex-shrink: 0;
          }
          .btn {
            background: rgba(255,255,255,0.12);
            color: #fff;
            border: 0;
            border-radius: 8px;
            padding: 5px 10px;
            font-size: 11px;
            font-weight: 700;
            cursor: pointer;
          }
          .btn:hover { background: rgba(255,255,255,0.22); }
          .stage {
            flex: 1;
            min-height: 0;
            display: flex;
            align-items: center;
            justify-content: center;
            background: #05070B;
          }
          video {
            width: 100%;
            height: 100%;
            object-fit: ${info.isScreen ? 'contain' : 'cover'};
            ${info.mirrored ? 'transform: scaleX(-1);' : ''}
          }
        `;
        pipWin.document.head.appendChild(style);

        const bar = pipWin.document.createElement('div');
        bar.className = 'bar';
        const titleEl = pipWin.document.createElement('span');
        titleEl.textContent = info.title;
        titleEl.style.overflow = 'hidden';
        titleEl.style.textOverflow = 'ellipsis';
        titleEl.style.whiteSpace = 'nowrap';

        const closeBtn = pipWin.document.createElement('button');
        closeBtn.className = 'btn';
        closeBtn.textContent = 'إغلاق وإرجاع';
        closeBtn.onclick = () => pipWin.close();

        bar.appendChild(titleEl);
        bar.appendChild(closeBtn);

        const stage = pipWin.document.createElement('div');
        stage.className = 'stage';

        const video = pipWin.document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = true;
        video.srcObject = info.stream;
        video.play().catch(() => {});

        stage.appendChild(video);
        pipWin.document.body.appendChild(bar);
        pipWin.document.body.appendChild(stage);
        return 'document-pip';
      } catch {
        // Fallback cleanly to draggable floating overlay inside the app
      }
    }
  }

  onFallbackFloating(info);
  return 'floating';
}

export const DetachedStreamOverlay: React.FC<{
  item: DetachedStreamInfo;
  onClose: () => void;
}> = ({ item, onClose }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [sizePreset, setSizePreset] = useState<'sm' | 'md' | 'lg'>(item.isScreen ? 'lg' : 'md');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const dragOriginRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.srcObject !== item.stream) {
      video.srcObject = item.stream;
    }
    video.play().catch(() => {});
  }, [item.stream]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const widthClass = isFullscreen
    ? 'w-screen h-screen'
    : sizePreset === 'sm'
    ? 'w-[min(92vw,340px)]'
    : sizePreset === 'md'
    ? 'w-[min(94vw,520px)]'
    : 'w-[min(96vw,740px)]';

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isFullscreen) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: rect.left,
      origY: rect.top,
    };

    const onMove = (ev: PointerEvent) => {
      if (!dragOriginRef.current || !containerRef.current) return;
      const dx = ev.clientX - dragOriginRef.current.startX;
      const dy = ev.clientY - dragOriginRef.current.startY;
      const maxX = Math.max(8, window.innerWidth - containerRef.current.offsetWidth - 8);
      const maxY = Math.max(8, window.innerHeight - containerRef.current.offsetHeight - 8);
      setPos({
        x: Math.max(8, Math.min(maxX, dragOriginRef.current.origX + dx)),
        y: Math.max(8, Math.min(maxY, dragOriginRef.current.origY + dy)),
      });
    };

    const onUp = () => {
      dragOriginRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
        setIsFullscreen(true);
      } else {
        setIsFullscreen((v) => !v);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const triggerVideoPiP = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (typeof video.requestPictureInPicture === 'function') {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore unsupported PiP
    }
  };

  const canVideoPiP =
    typeof document !== 'undefined' &&
    'pictureInPictureEnabled' in document &&
    Boolean(document.pictureInPictureEnabled);

  return (
    <div
      ref={containerRef}
      style={
        !isFullscreen && pos
          ? { left: `${pos.x}px`, top: `${pos.y}px`, bottom: 'auto', right: 'auto' }
          : undefined
      }
      className={`fixed ${
        isFullscreen
          ? 'inset-0 z-[95] border-0 rounded-none bg-black'
          : `${pos ? '' : 'bottom-4 left-4'} z-[85] rounded-2xl border border-indigo-500/40 bg-[#0B0F17] shadow-2xl`
      } ${widthClass} flex flex-col overflow-hidden text-white`}
    >
      {/* Drag Header (hidden in Fullscreen edge-to-edge mode; floating control shown at top-right) */}
      {!isFullscreen && (
        <div
          onPointerDown={handlePointerDown}
          className="px-3 py-2 bg-[#141925] border-b border-white/10 flex items-center justify-between gap-2 select-none cursor-move"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal className="h-4 w-4 text-slate-400 shrink-0" />
            <Monitor className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <span className="text-xs font-bold truncate">{item.title}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0" onPointerDown={(e) => e.stopPropagation()}>
            <div className="hidden sm:flex items-center gap-0.5 rounded-lg bg-white/5 p-0.5 border border-white/10">
              {([
                { id: 'sm', label: 'صغير' },
                { id: 'md', label: 'متوسط' },
                { id: 'lg', label: 'كبير' },
              ] as const).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSizePreset(preset.id)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                    sizePreset === preset.id
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {canVideoPiP && (
              <button
                type="button"
                onClick={triggerVideoPiP}
                title="إخراج الفيديو كنافذة المتصفح العائمة (PiP)"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <PictureInPicture2 className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={toggleFullscreen}
              title="ملء الشاشة"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onClose}
              title="إغلاق الشاشة المنبثقة وإعادتها للغرفة"
              className="flex h-7 items-center gap-1 rounded-lg bg-red-600/80 hover:bg-red-600 px-2 text-[11px] font-bold text-white cursor-pointer"
            >
              <ExternalLink className="h-3 w-3 rotate-180" />
              <span className="hidden sm:inline">إرجاع</span>
              <X className="h-3 w-3 sm:hidden" />
            </button>
          </div>
        </div>
      )}

      {/* Video Surface with Ctrl+Wheel Zoom */}
      <div className={isFullscreen ? 'relative flex-1 w-full h-full min-h-0 bg-black' : 'relative aspect-video bg-black'}>
        {isFullscreen && (
          <div className="absolute top-3 right-3 z-30 flex items-center gap-2 rounded-xl border border-white/15 bg-black/70 backdrop-blur-md px-2.5 py-1.5">
            <span className="text-xs font-bold truncate max-w-[40vw]">{item.title}</span>
            <button
              type="button"
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>إنهاء ملء الشاشة</span>
            </button>
          </div>
        )}
        <ZoomableStreamCanvas
          isFullscreen={isFullscreen}
          compactControls={!isFullscreen}
          onDoubleClick={toggleFullscreen}
        >
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full ${item.isScreen || isFullscreen ? 'object-contain' : 'object-cover'} ${
              item.mirrored ? '-scale-x-100' : ''
            }`}
          />
        </ZoomableStreamCanvas>
      </div>
    </div>
  );
};
