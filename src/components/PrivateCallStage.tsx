import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  HeadphoneOff,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  Music,
  Pencil,
  Phone,
  PhoneIncoming,
  PhoneOff,
  Sliders,
  Sparkles,
  SwitchCamera,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import type { DetachedStreamInfo } from './DetachedStreamOverlay';
import { StreamVideo } from './VoiceStage';
import { ZoomableStreamCanvas } from './ZoomableStreamCanvas';
import type { RemotePeerMedia } from '../hooks/useVoiceChannel';
import {
  VALIDATION_LIMITS,
  type PrivateCall,
  type SoundClip,
  type UserFriend,
  type UserProfile,
  type VoiceParticipant,
} from '../types/chat';

interface PrivateCallStageProps {
  call: PrivateCall;
  currentUid: string;
  participants: VoiceParticipant[];
  invitedProfiles: Record<string, UserProfile>;
  speakingMap: Record<string, boolean>;
  peerVolumes: Record<string, number>;
  isMuted: boolean;
  isDeafened: boolean;
  isCameraOn: boolean;
  cameraFacingMode: 'user' | 'environment';
  isScreenSharing: boolean;
  localCameraStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  remoteMediaMap: Record<string, RemotePeerMedia>;
  soundClips: SoundClip[];
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onToggleScreenShare: () => void;
  onPlaySound: (clip: SoundClip) => void;
  onOpenAddParticipant: () => void;
  onRenameCall?: (title: string) => Promise<void>;
  onChangePeerVolume: (targetUid: string, volume: number) => void;
  onOpenUserContextMenu?: (
    pos: { clientX: number; clientY: number },
    participant: VoiceParticipant
  ) => void;
  onDetachStream?: (info: DetachedStreamInfo) => void;
  onLeave: () => void;
  onEndForAll: () => void;
}

interface CallMediaTile {
  key: string;
  uid: string;
  displayName: string;
  photoURL: string;
  kind: 'camera' | 'screen' | 'avatar';
  stream: MediaStream | null;
  mirrored: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  isDeafened: boolean;
}

export const PrivateCallStage: React.FC<PrivateCallStageProps> = ({
  call,
  currentUid,
  participants,
  invitedProfiles,
  speakingMap,
  peerVolumes,
  isMuted,
  isDeafened,
  isCameraOn,
  cameraFacingMode,
  isScreenSharing,
  localCameraStream,
  localScreenStream,
  remoteMediaMap,
  soundClips,
  onToggleMute,
  onToggleDeafen,
  onToggleCamera,
  onSwitchCamera,
  onToggleScreenShare,
  onPlaySound,
  onOpenAddParticipant,
  onRenameCall,
  onChangePeerVolume,
  onOpenUserContextMenu,
  onDetachStream,
  onLeave,
  onEndForAll,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [showSoundboard, setShowSoundboard] = useState(false);
  const [spotlightKey, setSpotlightKey] = useState<string | null>(null);
  const [volumeTargetUid, setVolumeTargetUid] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(call.title);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stageRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const isMiniCommunity = call.isMiniCommunity || call.invitedUids.length >= 3;
  const connectedUids = new Set(participants.map((p) => p.uid));
  const waitingUids = call.invitedUids.filter((uid) => !connectedUids.has(uid));

  const tiles: CallMediaTile[] = [];
  for (const p of participants) {
    const isLocal = p.uid === currentUid;
    const isSpeaking = speakingMap[p.uid] ?? p.isSpeaking;
    const pMuted = isLocal ? isMuted : p.isMuted;
    const pDeafened = isLocal ? isDeafened : p.isDeafened;

    const camStream = isLocal
      ? localCameraStream
      : remoteMediaMap[p.uid]?.cameraStream || null;
    const scrStream = isLocal
      ? localScreenStream
      : remoteMediaMap[p.uid]?.screenStream || null;

    const showCam = isLocal ? isCameraOn && Boolean(camStream) : Boolean(p.isCameraOn && camStream);
    const showScr = isLocal
      ? isScreenSharing && Boolean(scrStream)
      : Boolean(p.isScreenSharing && scrStream);

    if (showScr) {
      tiles.push({
        key: `${p.uid}__screen`,
        uid: p.uid,
        displayName: `${p.displayName} (بث الشاشة)`,
        photoURL: p.photoURL,
        kind: 'screen',
        stream: scrStream,
        mirrored: false,
        isSpeaking,
        isMuted: pMuted,
        isDeafened: pDeafened,
      });
    }

    tiles.push({
      key: `${p.uid}__main`,
      uid: p.uid,
      displayName: p.displayName,
      photoURL: p.photoURL,
      kind: showCam ? 'camera' : 'avatar',
      stream: showCam ? camStream : null,
      mirrored: isLocal && showCam && cameraFacingMode === 'user',
      isSpeaking,
      isMuted: pMuted,
      isDeafened: pDeafened,
    });
  }

  const hasAnyVideo = tiles.some((t) => t.kind === 'camera' || t.kind === 'screen');
  const activeSpotlight = spotlightKey ? tiles.find((t) => t.key === spotlightKey) || null : null;
  const primaryStreamTile =
    activeSpotlight ||
    tiles.find((t) => t.kind === 'screen' && t.stream) ||
    tiles.find((t) => t.kind === 'camera' && t.stream) ||
    null;
  const volumeTarget =
    volumeTargetUid ? participants.find((p) => p.uid === volumeTargetUid) || null : null;

  const videoTiles = tiles.filter((t) => Boolean(t.stream));

  const enterFullscreenForTile = async (preferredKey?: string) => {
    const chosen =
      (preferredKey ? tiles.find((t) => t.key === preferredKey && t.stream) : null) ||
      activeSpotlight ||
      tiles.find((t) => t.kind === 'screen' && t.stream) ||
      tiles.find((t) => t.kind === 'camera' && t.stream) ||
      null;
    if (chosen) {
      setSpotlightKey(chosen.key);
    }
    setExpanded(true);

    const el = stageRef.current;
    if (!el) {
      setIsFullscreen(true);
      return;
    }
    try {
      if (!document.fullscreenElement && el.requestFullscreen) {
        await el.requestFullscreen();
      }
      setIsFullscreen(true);
    } catch {
      setIsFullscreen(true);
    }
  };

  const toggleStageFullscreen = async () => {
    if (isFullscreen || document.fullscreenElement) {
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore exit error
      }
      setIsFullscreen(false);
      return;
    }
    await enterFullscreenForTile();
  };

  const fullscreenTile = isFullscreen ? activeSpotlight || primaryStreamTile : null;

  return (
    <section
      ref={stageRef}
      aria-label={isMiniCommunity ? 'مساحة المجتمع الصغير' : 'مكالمة خاصة'}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[95] w-screen h-screen flex flex-col bg-black p-0 m-0 overflow-hidden'
          : 'border-b border-indigo-500/30 bg-slate-100 dark:bg-[#0D121D] shrink-0'
      }
    >
      {isFullscreen && fullscreenTile ? (
        <div className="relative flex-1 w-full h-full min-h-0 bg-black flex flex-col overflow-hidden">
          <ZoomableStreamCanvas
            isFullscreen
            controlsPosition="top-left"
            onDoubleClick={toggleStageFullscreen}
            className="flex-1"
          >
            {fullscreenTile.stream ? (
              <StreamVideo
                stream={fullscreenTile.stream}
                mirrored={fullscreenTile.mirrored}
                className="!object-contain bg-black"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#080B10]">
                <Avatar src={fullscreenTile.photoURL} name={fullscreenTile.displayName} size="lg" />
              </div>
            )}
          </ZoomableStreamCanvas>

          {/* Floating top-right Fullscreen controls */}
          <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5 flex-wrap rounded-2xl border border-white/15 bg-black/70 backdrop-blur-md px-2.5 py-1.5 text-white shadow-2xl">
            <span className="text-xs font-bold truncate max-w-[32vw] px-1">
              {fullscreenTile.displayName}
            </span>

            {videoTiles.length > 1 && (
              <div className="hidden md:flex items-center gap-1 border-r border-white/15 pr-2 mr-0.5">
                {videoTiles.map((vt) => (
                  <button
                    key={vt.key}
                    type="button"
                    onClick={() => setSpotlightKey(vt.key)}
                    className={`rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer ${
                      vt.key === fullscreenTile.key
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {vt.displayName}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onToggleMute}
              title={isMuted || isDeafened ? 'فتح المايكروفون' : 'كتم المايكروفون'}
              className={`flex h-8 w-8 items-center justify-center rounded-xl cursor-pointer ${
                isMuted || isDeafened ? 'bg-red-600 text-white' : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {isMuted || isDeafened ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleDeafen}
              title={isDeafened ? 'فتح الصوت' : 'كتم الصوت'}
              className={`flex h-8 w-8 items-center justify-center rounded-xl cursor-pointer ${
                isDeafened ? 'bg-red-600 text-white' : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {isDeafened ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            {fullscreenTile.stream && onDetachStream && (
              <button
                type="button"
                onClick={() =>
                  onDetachStream({
                    key: fullscreenTile.key,
                    stream: fullscreenTile.stream!,
                    title: fullscreenTile.displayName,
                    mirrored: fullscreenTile.mirrored,
                    isScreen: fullscreenTile.kind === 'screen',
                  })
                }
                title="نزع الشاشة"
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600/85 hover:bg-emerald-500 px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">نزع الشاشة</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleStageFullscreen}
              className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
            >
              <Minimize2 className="h-3.5 w-3.5" />
              <span>إنهاء ملء الشاشة</span>
            </button>
          </div>
        </div>
      ) : (
        <>
      {/* Top Bar */}
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-indigo-500/[0.08] dark:bg-indigo-950/35">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white ${
              isMiniCommunity ? 'bg-violet-600' : 'bg-emerald-600'
            }`}
          >
            {isMiniCommunity ? <Users className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {editingTitle && onRenameCall ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!titleDraft.trim()) return;
                    await onRenameCall(titleDraft.trim());
                    setEditingTitle(false);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    maxLength={VALIDATION_LIMITS.PRIVATE_CALL_TITLE_MAX_LEN}
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    className="rounded-lg border border-indigo-400 bg-white dark:bg-[#0B0E14] px-2 py-0.5 text-xs font-bold focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-600 text-white cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTitle(false)}
                    className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-300 dark:bg-white/10 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <>
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {isMiniCommunity ? call.title || 'مجتمع صغير' : 'مكالمة خاصة (1 ضد 1)'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                      isMiniCommunity
                        ? 'bg-violet-600 text-white'
                        : 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                    }`}
                  >
                    {isMiniCommunity ? (
                      <>
                        <Sparkles className="h-3 w-3" />
                        <span>مجتمع صغير ({participants.length}/{call.invitedUids.length})</span>
                      </>
                    ) : (
                      <span>متصل الآن ({participants.length}/2)</span>
                    )}
                  </span>
                  {isMiniCommunity && onRenameCall && call.creatorId === currentUid && (
                    <button
                      type="button"
                      onClick={() => {
                        setTitleDraft(call.title || 'مجتمع صغير');
                        setEditingTitle(true);
                      }}
                      title="تعديل اسم المجتمع الصغير"
                      className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-500 hover:bg-white/10 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Full Call Controls */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={onToggleMute}
            title={isMuted || isDeafened ? 'فتح المايكروفون' : 'كتم المايكروفون'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
              isMuted || isDeafened
                ? 'bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/30'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
            }`}
          >
            {isMuted || isDeafened ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isMuted || isDeafened ? 'فتح المايك' : 'كتم المايك'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDeafen}
            title={isDeafened ? 'فتح الصوت' : 'كتم الصوت (Deafen)'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
              isDeafened
                ? 'bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/30'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
            }`}
          >
            {isDeafened ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isDeafened ? 'فتح الصوت' : 'كتم الصوت'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleCamera}
            title={isCameraOn ? 'إغلاق الكاميرا' : 'فتح الكاميرا'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
              isCameraOn
                ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
            }`}
          >
            {isCameraOn ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isCameraOn ? 'إغلاق الكاميرا' : 'الكاميرا'}</span>
          </button>

          {isCameraOn && (
            <button
              type="button"
              onClick={onSwitchCamera}
              title="تبديل الكاميرا الأمامية / الخلفية"
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/25 transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer"
            >
              <SwitchCamera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">تبديل الكاميرا</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleScreenShare}
            title={isScreenSharing ? 'إيقاف بث الشاشة' : 'بث شاشة الهاتف أو الكمبيوتر'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
              isScreenSharing
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
            }`}
          >
            {isScreenSharing ? <Monitor className="h-3.5 w-3.5" /> : <MonitorOff className="h-3.5 w-3.5" />}
            <span>{isScreenSharing ? 'إيقاف البث' : 'بث الشاشة'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenAddParticipant}
            title={
              isMiniCommunity
                ? 'إضافة شخص إلى المجتمع الصغير'
                : 'إضافة شخص وتحويل المكالمة إلى مجتمع صغير'
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>{isMiniCommunity ? 'إضافة شخص' : 'إضافة للمكالمة'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowSoundboard((s) => !s)}
            title="لوحة الأصوات"
            className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
              showSoundboard
                ? 'bg-amber-600 text-white'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
            }`}
          >
            <Music className="h-3.5 w-3.5" />
          </button>

          {hasAnyVideo && (
            <button
              type="button"
              onClick={toggleStageFullscreen}
              title={isFullscreen ? 'إنهاء ملء الشاشة' : 'عرض البث بملء الشاشة'}
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
                isFullscreen
                  ? 'bg-violet-600 text-white'
                  : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
              }`}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{isFullscreen ? 'إنهاء التكبير' : 'ملء الشاشة'}</span>
            </button>
          )}

          {primaryStreamTile?.stream && onDetachStream && (
            <button
              type="button"
              onClick={() =>
                onDetachStream({
                  key: primaryStreamTile.key,
                  stream: primaryStreamTile.stream!,
                  title: primaryStreamTile.displayName,
                  mirrored: primaryStreamTile.mirrored,
                  isScreen: primaryStreamTile.kind === 'screen',
                })
              }
              title="نزع الشاشة إلى نافذة مستقلة"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">نزع الشاشة</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLeave}
            title="خروج من المكالمة"
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer"
          >
            <PhoneOff className="h-3.5 w-3.5" />
            <span>خروج</span>
          </button>

          {call.creatorId === currentUid && (
            <button
              type="button"
              onClick={onEndForAll}
              title="إنهاء المكالمة للجميع"
              className="inline-flex items-center gap-1 rounded-xl border border-red-500/40 bg-red-500/15 px-2.5 py-1.5 text-xs font-bold text-red-600 dark:text-red-300 hover:bg-red-500/25 whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer"
            >
              <span>إنهاء للكل</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? 'طي نافذة المكالمة' : 'توسيع نافذة المكالمة'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Soundboard bar */}
      {showSoundboard && (
        <div className="px-4 pb-3 border-t border-slate-200 dark:border-white/[0.06] pt-2.5">
          {soundClips.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              لا توجد مقاطع صوتية في مكتبتك الشخصية بعد. أضفها من الإعدادات.
            </p>
          ) : (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {soundClips.map((clip) => (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => onPlaySound(clip)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{clip.title}</span>
                  <span className="text-[10px] font-mono opacity-75">{clip.durationSec.toFixed(1)}s</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Stage Area */}
      {expanded && (
        <div
          className={`px-4 py-3 space-y-2.5 ${
            isFullscreen ? 'flex-1 min-h-0 flex flex-col justify-center overflow-y-auto' : ''
          }`}
        >
          {activeSpotlight ? (
            <div
              className={`relative w-full rounded-2xl overflow-hidden border border-slate-300 dark:border-white/10 bg-[#080B10] ${
                isFullscreen ? 'flex-1 min-h-[340px]' : 'h-[44vh] min-h-[300px] lg:h-[56vh]'
              }`}
            >
              {activeSpotlight.stream ? (
                <ZoomableStreamCanvas
                  onDoubleClick={() => enterFullscreenForTile(activeSpotlight.key)}
                >
                  <StreamVideo
                    stream={activeSpotlight.stream}
                    mirrored={activeSpotlight.mirrored}
                    className={activeSpotlight.kind === 'screen' ? '!object-contain' : ''}
                  />
                </ZoomableStreamCanvas>
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Avatar src={activeSpotlight.photoURL} name={activeSpotlight.displayName} size="lg" />
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 z-20 p-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white truncate">
                  {activeSpotlight.displayName}
                </span>
                <div className="flex items-center gap-2">
                  {activeSpotlight.uid !== currentUid && (
                    <button
                      type="button"
                      onClick={() =>
                        setVolumeTargetUid((cur) =>
                          cur === activeSpotlight.uid ? null : activeSpotlight.uid
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/25 cursor-pointer"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      <span>{peerVolumes[activeSpotlight.uid] ?? 100}%</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={toggleStageFullscreen}
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-600/85 px-2.5 py-1 text-xs font-medium text-white hover:bg-violet-500 cursor-pointer"
                  >
                    {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                    <span>{isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpotlightKey(null)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/25 cursor-pointer"
                  >
                    <Minimize2 className="h-3.5 w-3.5" />
                    <span>إلغاء التكبير</span>
                  </button>
                </div>
              </div>
            </div>
          ) : hasAnyVideo ? (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 overflow-y-auto ${
                isFullscreen ? 'flex-1 min-h-0' : 'max-h-[64vh]'
              }`}
            >
              {tiles.map((tile) => {
                const isLocal = tile.uid === currentUid;
                const localVol = peerVolumes[tile.uid] ?? 100;
                const isScreenTile = tile.kind === 'screen';
                return (
                  <div
                    key={tile.key}
                    className={`relative rounded-xl overflow-hidden border bg-slate-900 ${
                      isScreenTile
                        ? 'sm:col-span-2 lg:col-span-3 aspect-video min-h-[280px] lg:min-h-[420px] max-h-[60vh]'
                        : 'aspect-video min-h-[180px] max-h-60'
                    } ${
                      tile.isSpeaking
                        ? 'border-emerald-400 ring-2 ring-emerald-400/70'
                        : 'border-slate-300 dark:border-white/10'
                    }`}
                  >
                    {tile.stream ? (
                      <ZoomableStreamCanvas
                        compactControls
                        onDoubleClick={() => enterFullscreenForTile(tile.key)}
                      >
                        <StreamVideo
                          stream={tile.stream}
                          mirrored={tile.mirrored}
                          className={tile.kind === 'screen' ? '!object-contain' : ''}
                        />
                      </ZoomableStreamCanvas>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-[#121722]">
                        <Avatar src={tile.photoURL} name={tile.displayName} size="lg" />
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 z-20 p-2.5 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-semibold text-white truncate">
                          {tile.displayName}
                        </span>
                        {(tile.isMuted || tile.isDeafened) && (
                          <MicOff className="h-3.5 w-3.5 text-red-400 shrink-0" />
                        )}
                        {tile.isDeafened && (
                          <HeadphoneOff className="h-3.5 w-3.5 text-red-400 shrink-0" />
                        )}
                        {!isLocal && localVol !== 100 && (
                          <span className="rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-mono text-indigo-300 shrink-0">
                            {localVol}%
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!isLocal && (
                          <button
                            type="button"
                            onClick={() =>
                              setVolumeTargetUid((cur) => (cur === tile.uid ? null : tile.uid))
                            }
                            aria-label={`التحكم في صوت ${tile.displayName}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/50 text-white hover:bg-black/75 cursor-pointer"
                          >
                            <Sliders className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {tile.stream && onDetachStream && (
                          <button
                            type="button"
                            onClick={() =>
                              onDetachStream({
                                key: tile.key,
                                stream: tile.stream!,
                                title: tile.displayName,
                                mirrored: tile.mirrored,
                                isScreen: isScreenTile,
                              })
                            }
                            title="نزع الشاشة"
                            aria-label={`نزع شاشة ${tile.displayName}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600/80 text-white hover:bg-emerald-500 cursor-pointer"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {tile.stream && (
                          <button
                            type="button"
                            onClick={() => enterFullscreenForTile(tile.key)}
                            title="ملء الشاشة"
                            aria-label="ملء الشاشة"
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-600/85 text-white hover:bg-violet-500 cursor-pointer"
                          >
                            <Maximize2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {tile.stream && (
                          <button
                            type="button"
                            onClick={() => setSpotlightKey(tile.key)}
                            title="تكبير العرض"
                            aria-label="تكبير العرض"
                            className="flex h-7 w-7 items-center justify-center rounded-lg bg-black/50 text-white hover:bg-black/75 cursor-pointer"
                          >
                            <Sparkles className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              {participants.map((p) => {
                const isLocal = p.uid === currentUid;
                const speaking = speakingMap[p.uid] ?? p.isSpeaking;
                const pMuted = isLocal ? isMuted : p.isMuted;
                const pDeafened = isLocal ? isDeafened : p.isDeafened;
                const localVol = peerVolumes[p.uid] ?? 100;
                return (
                  <button
                    key={p.uid}
                    type="button"
                    onClick={() =>
                      !isLocal && setVolumeTargetUid((cur) => (cur === p.uid ? null : p.uid))
                    }
                    onContextMenu={(e) => {
                      if (isLocal || !onOpenUserContextMenu) return;
                      e.preventDefault();
                      onOpenUserContextMenu({ clientX: e.clientX, clientY: e.clientY }, p);
                    }}
                    className={`flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs transition-all ${
                      isLocal ? 'cursor-default' : 'cursor-pointer hover:border-indigo-400/50'
                    } ${
                      speaking
                        ? 'ring-2 ring-emerald-400 bg-emerald-500/15 text-slate-900 dark:text-white font-semibold'
                        : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Avatar
                      src={p.photoURL}
                      name={p.displayName}
                      size="sm"
                      className={`!h-6 !w-6 !text-[10px] ${speaking ? 'ring-2 ring-emerald-400' : ''}`}
                    />
                    <span className="max-w-[120px] truncate">{p.displayName}</span>
                    {!isLocal && localVol !== 100 && (
                      <span className="font-mono text-[10px] text-indigo-500 dark:text-indigo-300">
                        {localVol}%
                      </span>
                    )}
                    {(pMuted || pDeafened) && <MicOff className="h-3.5 w-3.5 text-red-400 shrink-0" />}
                    {pDeafened && <HeadphoneOff className="h-3.5 w-3.5 text-red-400 shrink-0" />}
                  </button>
                );
              })}

              {waitingUids.map((uid) => {
                const prof = invitedProfiles[uid];
                return (
                  <div
                    key={uid}
                    className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-white/60 dark:bg-[#161B26]/70 px-3 py-1.5 text-xs text-slate-500 dark:text-slate-400"
                  >
                    <Avatar
                      src={prof?.photoURL || ''}
                      name={prof?.displayName || 'مدعو'}
                      size="sm"
                      className="!h-6 !w-6 !text-[10px] opacity-70"
                    />
                    <span className="max-w-[110px] truncate">{prof?.displayName || 'شخص مدعو'}</span>
                    <span className="text-[10px] text-amber-500 font-semibold">بانتظار الرد...</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Local Volume Slider for selected call peer */}
          {volumeTarget && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-500/30 bg-white dark:bg-[#161B26] px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Sliders className="h-3.5 w-3.5 text-indigo-500" />
                <span>مستوى صوت {volumeTarget.displayName}:</span>
                <span className="font-mono text-indigo-600 dark:text-indigo-400">
                  {peerVolumes[volumeTarget.uid] ?? 100}%
                </span>
              </div>
              <div className="flex items-center gap-2 flex-1 max-w-xs">
                <input
                  type="range"
                  min={0}
                  max={200}
                  step={5}
                  value={peerVolumes[volumeTarget.uid] ?? 100}
                  onChange={(e) => onChangePeerVolume(volumeTarget.uid, Number(e.target.value))}
                  className="flex-1 accent-indigo-600 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setVolumeTargetUid(null)}
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  تم
                </button>
              </div>
            </div>
          )}
        </div>
      )}
        </>
      )}
    </section>
  );
};

/* ---------------- Incoming Private / Mini-Community Call Banner ---------------- */
export const IncomingCallModal: React.FC<{
  call: PrivateCall;
  callerProfile: UserProfile | null;
  joining: boolean;
  onAccept: () => Promise<void>;
  onDecline: () => Promise<void> | void;
}> = ({ call, callerProfile, joining, onAccept, onDecline }) => {
  const [declining, setDeclining] = useState(false);
  const isMini = call.isMiniCommunity || call.invitedUids.length >= 3;
  const callerName = callerProfile?.displayName || 'مستخدم';

  return (
    <div
      className="fixed bottom-4 left-4 z-50 w-[min(92vw,360px)] rounded-2xl border border-emerald-500/40 bg-white dark:bg-[#141923] text-slate-900 dark:text-slate-100 p-4 shadow-2xl"
      role="dialog"
      aria-label="مكالمة واردة"
    >
      <div className="flex items-center gap-3 mb-3.5">
        <div className="relative">
          <Avatar src={callerProfile?.photoURL || ''} name={callerName} size="md" />
          <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-white dark:ring-[#141923]">
            <PhoneIncoming className="h-3 w-3" />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
            {isMini ? 'دعوة إلى مجتمع صغير' : 'مكالمة خاصة واردة (1 ضد 1)'}
          </p>
          <p className="text-sm font-bold truncate">{callerName}</p>
          {isMini && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {call.title || 'مجتمع صغير'} · {call.invitedUids.length} مشاركين
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={joining || declining}
          onClick={onAccept}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
        >
          <Phone className="h-3.5 w-3.5" />
          <span>{joining ? 'جارٍ الاتصال...' : 'رد وانضمام'}</span>
        </button>
        <button
          type="button"
          disabled={joining || declining}
          onClick={async () => {
            if (declining) return;
            setDeclining(true);
            try {
              await onDecline();
            } finally {
              setDeclining(false);
            }
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-500/20 disabled:opacity-50 cursor-pointer"
        >
          <PhoneOff className="h-3.5 w-3.5" />
          <span>{declining ? 'جارٍ الإلغاء...' : 'إلغاء / رفض'}</span>
        </button>
      </div>
    </div>
  );
};

/* ---------------- Add Participant Modal (Converts 1-on-1 Call to "مجتمع صغير") ---------------- */
export const AddCallParticipantModal: React.FC<{
  call: PrivateCall;
  friends: UserFriend[];
  blockedUids: Set<string>;
  onAddByFriend: (friend: UserFriend) => Promise<void>;
  onAddByIdInput: (input: string) => Promise<void>;
  onClose: () => void;
}> = ({ call, friends, blockedUids, onAddByFriend, onAddByIdInput, onClose }) => {
  const [idInput, setIdInput] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [submittingInput, setSubmittingInput] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCurrentlyOneOnOne = !call.isMiniCommunity && call.invitedUids.length < 3;
  const availableFriends = friends.filter(
    (f) => !blockedUids.has(f.uid) && !call.invitedUids.includes(f.uid)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] text-slate-900 dark:text-slate-100 p-6 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 mb-4 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="h-5 w-5 text-violet-500 shrink-0" />
            <h2 className="font-display text-lg font-bold truncate">
              {isCurrentlyOneOnOne ? 'إضافة شخص وتحويل لمجتمع صغير' : 'إضافة مشارك للمجتمع الصغير'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto flex-1 space-y-5 pr-0.5">
          {isCurrentlyOneOnOne && (
            <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 px-3.5 py-2.5 text-xs text-violet-700 dark:text-violet-300 leading-relaxed">
              عند إضافة شخص ثالث أو أكثر، تتحول هذه المكالمة تلقائيًا إلى <strong>&quot;مجتمع صغير&quot;</strong> يجمعكم في مساحة اتصال جماعية واحدة خارج السيرفرات (حتى 8 أشخاص).
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!idInput.trim() || submittingInput) return;
              setSubmittingInput(true);
              setError(null);
              try {
                await onAddByIdInput(idInput.trim());
                setIdInput('');
                onClose();
              } catch (err) {
                setError(err instanceof Error ? err.message : 'تعذّر إضافة الشخص');
              } finally {
                setSubmittingInput(false);
              }
            }}
            className="space-y-2"
          >
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              إضافة عبر الآي دي الرقمي (10 أرقام) أو رابط الملف الشخصي
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                dir="ltr"
                value={idInput}
                onChange={(e) => setIdInput(e.target.value)}
                placeholder="1234567890..."
                className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3 py-2.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
              <button
                type="submit"
                disabled={submittingInput || !idInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-45 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{submittingInput ? 'جارٍ الإضافة...' : 'دعوة'}</span>
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              أو اختر من قائمة الأصدقاء ({availableFriends.length})
            </p>
            {availableFriends.length === 0 ? (
              <p className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                جميع أصدقائك موجودون بالفعل في هذه المكالمة أو لم تضف أصدقاء بعد. استخدم الآي دي بالأعلى لإضافة أي شخص.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {availableFriends.map((friend) => (
                  <div
                    key={friend.uid}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar src={friend.photoURL} name={friend.displayName} size="sm" />
                      <span className="text-xs font-bold truncate">{friend.displayName}</span>
                    </div>
                    <button
                      type="button"
                      disabled={busyUid !== null}
                      onClick={async () => {
                        setBusyUid(friend.uid);
                        setError(null);
                        try {
                          await onAddByFriend(friend);
                          onClose();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'تعذّر إضافة الصديق');
                        } finally {
                          setBusyUid(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-violet-500 disabled:opacity-45 cursor-pointer"
                    >
                      <UserPlus className="h-3 w-3" />
                      <span>{busyUid === friend.uid ? 'جارٍ...' : 'إضافة'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-500">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
