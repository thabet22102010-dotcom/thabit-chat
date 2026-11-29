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
      className="relative z-20 shrink-0 border-b border-slate-200 dark:border-white/[0.08] bg-slate-100 dark:bg-[#101521]"
    >
      {/* Main Control Strip */}
      <div className="px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Music className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300 shrink-0">
                بوت الموسيقى · {sourceBadge}
              </span>
              {isDeafened && (
                <span className="inline-flex items-center gap-1 rounded-md bg-red-500/15 px-1.5 py-0.5 text-[10px] font-bold text-red-600 dark:text-red-300 shrink-0">
                  <HeadphoneOff className="h-3 w-3" />
                  <span>مكتوم بسبب عزل الصوت</span>
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate mt-0.5">
              {musicState.trackTitle || musicState.trackUrl}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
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
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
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
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => handleAction(onStop)}
            title="إيقاف البوت ومسح القائمة"
            aria-label="إيقاف البوت"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-500/30 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white disabled:opacity-50 cursor-pointer"
          >
            <Square className="h-3.5 w-3.5" />
          </button>

          {/* Local Volume */}
          <div className="hidden sm:flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] px-2 h-8">
            <button
              type="button"
              onClick={() => setLocalMuted((m) => !m)}
              title={effectiveMuted ? 'إلغاء كتم البوت' : 'كتم البوت لديك'}
              className="text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {effectiveMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-red-500" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-500" />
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
              className="w-16 accent-indigo-600 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowQueue((q) => !q)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 h-8 text-[11px] font-bold cursor-pointer ${
              showQueue
                ? 'border-indigo-500 bg-indigo-600 text-white'
                : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10'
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
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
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
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10"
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
          <div className="max-w-lg rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-black aspect-video">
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
            className="w-full max-w-lg max-h-52 rounded-xl bg-black border border-slate-200 dark:border-white/10"
          />
        </div>
      )}

      {/* Queue Drawer */}
      {showQueue && (
        <div className="px-4 sm:px-6 py-2.5 border-t border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#0D111B] max-h-40 overflow-y-auto space-y-1.5">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            قائمة الانتظار ({musicState.queue.length}/20)
          </p>
          {musicState.queue.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              قائمة الانتظار فارغة. أضف مقاطع عبر زر (+) أو بأمر /play في الشات.
            </p>
          ) : (
            musicState.queue.map((item, idx) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[11px] font-bold text-indigo-500 shrink-0">
                    #{idx + 1}
                  </span>
                  <span className="font-semibold truncate">{item.title}</span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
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
