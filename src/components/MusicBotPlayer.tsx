import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  HeadphoneOff,
  ListMusic,
  Music,
  Pause,
  Play,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ServerMusicState } from '../types/chat';

interface MusicBotPlayerProps {
  musicState: ServerMusicState | null;
  isDeafened: boolean;
  onTogglePlay: (nextPlaying: boolean) => Promise<void>;
  onSkip: () => Promise<void>;
  onStop: () => Promise<void>;
}

export const MusicBotPlayer: React.FC<MusicBotPlayerProps> = ({
  musicState,
  isDeafened,
  onTogglePlay,
  onSkip,
  onStop,
}) => {
  const [botVolume, setBotVolume] = useState<number>(70);
  const [localMuted, setLocalMuted] = useState<boolean>(false);
  const [showEmbed, setShowEmbed] = useState<boolean>(true);
  const [showQueue, setShowQueue] = useState<boolean>(false);
  const [busy, setBusy] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const hasActiveTrack = Boolean(
    musicState && musicState.sourceType !== 'none' && musicState.trackUrl
  );
  const effectiveMuted = isDeafened || localMuted || botVolume === 0;

  // Sync HTML5 audio/video playback state, volume, and deafened state
  useEffect(() => {
    const mediaEl = audioRef.current || videoRef.current;
    if (!mediaEl || !musicState) return;

    mediaEl.volume = Math.max(0, Math.min(1, botVolume / 100));
    mediaEl.muted = effectiveMuted;

    if (musicState.isPlaying) {
      mediaEl.play().catch(() => {
        // Autoplay may be blocked by browser until user interacts
      });
    } else {
      mediaEl.pause();
    }
  }, [
    musicState?.trackUrl,
    musicState?.isPlaying,
    musicState?.sourceType,
    botVolume,
    effectiveMuted,
  ]);

  if (!hasActiveTrack || !musicState) {
    return null;
  }

  const youtubeEmbedUrl =
    musicState.sourceType === 'youtube' && musicState.youtubeVideoId
      ? `https://www.youtube.com/embed/${musicState.youtubeVideoId}?autoplay=${
          musicState.isPlaying ? 1 : 0
        }&mute=${effectiveMuted ? 1 : 0}&rel=0&playsinline=1`
      : null;

  const sourceBadge =
    musicState.sourceType === 'youtube'
      ? 'YouTube'
      : musicState.sourceType === 'audio'
      ? 'صوت مباشر'
      : musicState.sourceType === 'video'
      ? 'فيديو'
      : 'رابط خارجي';

  const handleAction = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-label="مشغّل بوت الموسيقى"
      className="relative z-20 shrink-0 border-b border-white/[0.06] bg-[#161420] text-slate-100"
    >
      {/* Main Control Strip */}
      <div className="px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#4B79FF] to-[#7B61FF] text-white shadow-[0_6px_16px_rgba(123,97,255,0.3)]">
            <Music className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="rounded-md bg-[#7B61FF]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#B3A4FF] shrink-0">
                بوت الموسيقى · {sourceBadge}
              </span>
              {isDeafened && (
                <span className="inline-flex items-center gap-1 rounded-md bg-red-500/15 px-1.5 py-0.5 text-[10px] font-bold text-red-300 shrink-0">
                  <HeadphoneOff className="h-3 w-3" />
                  <span>مكتوم بسبب عزل الصوت</span>
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm font-bold text-white truncate mt-0.5">
              {musicState.trackTitle || musicState.trackUrl}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              طلب بواسطة: {musicState.requestedByName}
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleAction(() => onTogglePlay(!musicState.isPlaying))}
            title={musicState.isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            aria-label={musicState.isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
          >
            {musicState.isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => handleAction(onSkip)}
            title="تخطي للتالي"
            aria-label="تخطي للتالي"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#222030] text-slate-200 hover:bg-[#29273A] disabled:opacity-50 cursor-pointer"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => handleAction(onStop)}
            title="إيقاف البوت ومسح القائمة"
            aria-label="إيقاف البوت"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/15 text-red-400 hover:bg-red-500 hover:text-white disabled:opacity-50 cursor-pointer"
          >
            <Square className="h-3.5 w-3.5" />
          </button>

          {/* Local Volume */}
          <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#222030] px-2 h-8">
            <button
              type="button"
              onClick={() => setLocalMuted((m) => !m)}
              title={effectiveMuted ? 'إلغاء كتم البوت' : 'كتم البوت لديك'}
              className="text-slate-300 cursor-pointer"
            >
              {effectiveMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-red-400" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-[#38E8C6]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={localMuted ? 0 : botVolume}
              onChange={(e) => {
                setLocalMuted(false);
                setBotVolume(Number(e.target.value));
              }}
              aria-label="مستوى صوت البوت"
              className="w-16 accent-[#7B61FF] cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowQueue((q) => !q)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 h-8 text-[11px] font-bold cursor-pointer ${
              showQueue
                ? 'border-[#7B61FF] bg-[#7B61FF] text-white'
                : 'border-white/[0.08] bg-[#222030] text-slate-200 hover:bg-[#29273A]'
            }`}
          >
            <ListMusic className="h-3.5 w-3.5" />
            <span className="tabular-nums">{musicState.queue.length}</span>
          </button>

          {(youtubeEmbedUrl || musicState.sourceType === 'video') && (
            <button
              type="button"
              onClick={() => setShowEmbed((v) => !v)}
              title={showEmbed ? 'طي المشغّل المرئي' : 'إظهار المشغّل المرئي'}
              aria-label={showEmbed ? 'طي المشغّل المرئي' : 'إظهار المشغّل المرئي'}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#222030] text-slate-200 hover:bg-[#29273A] cursor-pointer"
            >
              {showEmbed ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          )}

          <a
            href={musicState.trackUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="فتح الرابط الأصلي"
            aria-label="فتح الرابط الأصلي"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-[#222030] text-slate-200 hover:bg-[#29273A]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Embedded Player Area */}
      {youtubeEmbedUrl && musicState.isPlaying && (
        <div
          className={
            showEmbed
              ? 'px-4 sm:px-6 pb-3'
              : 'h-0 overflow-hidden opacity-0 pointer-events-none'
          }
        >
          <div className="max-w-lg rounded-xl overflow-hidden border border-white/10 bg-[#12111A] aspect-video">
            <iframe
              key={`${musicState.youtubeVideoId}-${musicState.isPlaying}-${effectiveMuted}`}
              src={youtubeEmbedUrl}
              title={musicState.trackTitle || 'YouTube Player'}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0"
            />
          </div>
        </div>
      )}

      {musicState.sourceType === 'audio' && (
        <div className="px-4 sm:px-6 pb-2.5">
          <audio
            ref={audioRef}
            src={musicState.trackUrl}
            controls
            onEnded={() => onSkip().catch(() => {})}
            className="w-full max-w-lg h-9"
          />
        </div>
      )}

      {musicState.sourceType === 'video' && (
        <div className={showEmbed ? 'px-4 sm:px-6 pb-3' : 'h-0 overflow-hidden opacity-0'}>
          <video
            ref={videoRef}
            src={musicState.trackUrl}
            controls
            playsInline
            onEnded={() => onSkip().catch(() => {})}
            className="w-full max-w-lg max-h-52 rounded-xl bg-[#12111A] border border-white/10"
          />
        </div>
      )}

      {/* Queue Drawer */}
      {showQueue && (
        <div className="px-4 sm:px-6 py-2.5 border-t border-white/[0.06] bg-[#12111A] max-h-40 overflow-y-auto space-y-1.5">
          <p className="text-[11px] font-bold text-slate-400">
            قائمة الانتظار ({musicState.queue.length}/20)
          </p>
          {musicState.queue.length === 0 ? (
            <p className="text-xs text-slate-400">
              قائمة الانتظار فارغة. أضف مقاطع عبر زر (+) أو بأمر /play في الشات.
            </p>
          ) : (
            musicState.queue.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#1D1B2A] px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[11px] font-bold text-[#B3A4FF] shrink-0">
                    #{idx + 1}
                  </span>
                  <span className="font-semibold text-white truncate">{item.title}</span>
                </div>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {item.requestedByName}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
};
