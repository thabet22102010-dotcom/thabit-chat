import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  EyeOff,
  HeadphoneOff,
  Headphones,
  Maximize2,
  MessageSquare,
  MessageSquareOff,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  Music,
  Paperclip,
  PhoneOff,
  SendHorizontal,
  Sliders,
  Sparkles,
  SwitchCamera,
  Trash2,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  HoldToRecordMicButton,
  MessageAttachmentView,
  RenderLinkedText,
} from './RichMessageContent';
import { useLongPress } from './UserContextMenu';
import type { DetachedStreamInfo } from './DetachedStreamOverlay';
import { ZoomableStreamCanvas } from './ZoomableStreamCanvas';
import type { RemotePeerMedia } from '../hooks/useVoiceChannel';
import { prepareFileForChunkedUpload, type PreparedChunkedMedia } from '../lib/mediaUtils';
import {
  VALIDATION_LIMITS,
  type AudioSettings,
  type ChatMessage,
  type SoundClip,
  type UserMeme,
  type VoiceParticipant,
} from '../types/chat';

interface StreamVideoProps {
  stream: MediaStream | null;
  mirrored?: boolean;
  className?: string;
}

export const StreamVideo: React.FC<StreamVideoProps> = ({
  stream,
  mirrored = false,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (!stream) return;

    const tryPlay = () => {
      el.play().catch(() => {});
    };
    tryPlay();

    const videoTracks = stream.getVideoTracks();
    const handleUnmute = () => tryPlay();
    videoTracks.forEach((t) => {
      t.addEventListener('unmute', handleUnmute);
    });
    stream.addEventListener('addtrack', handleUnmute);

    return () => {
      videoTracks.forEach((t) => {
        t.removeEventListener('unmute', handleUnmute);
      });
      stream.removeEventListener('addtrack', handleUnmute);
    };
  }, [stream]);

  return (
    <video
      ref={videoRef}
      autoPlay
      playsInline
      muted
      className={`w-full h-full object-cover bg-[#080B10] ${mirrored ? '-scale-x-100' : ''} ${className}`}
    />
  );
};

interface VoiceStageProps {
  serverId: string;
  channelId: string;
  channelName: string;
  currentUid: string;
  participants: VoiceParticipant[];
  speakingMap: Record<string, boolean>;
  peerVolumes: Record<string, number>;
  isMuted: boolean;
  isDeafened: boolean;
  serverMuted: boolean;
  serverDeafened: boolean;
  isCameraOn: boolean;
  cameraFacingMode: 'user' | 'environment';
  isScreenSharing: boolean;
  localCameraStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  remoteMediaMap: Record<string, RemotePeerMedia>;
  soundClips: SoundClip[];
  channelMessages: ChatMessage[];
  memes: UserMeme[];
  audioSettings: AudioSettings;
  isPrivileged: boolean;
  isChatHidden?: boolean;
  onToggleChatHidden?: () => void;
  onDetachStream?: (info: DetachedStreamInfo) => void;
  onSendVoiceMessage: (payload: {
    text: string;
    memeUrl?: string;
    memeTitle?: string;
    attachment?: PreparedChunkedMedia;
    voiceNote?: { media: PreparedChunkedMedia; durationSec: number };
  }) => Promise<void>;
  onDeleteVoiceMessage: (messageId: string) => Promise<void>;
  onNotify: (msg: string) => void;
  formatTime: (ts: ChatMessage['createdAt']) => string;
  onToggleMute: () => void;
  onToggleDeafen: () => void;
  onToggleCamera: () => void;
  onSwitchCamera: () => void;
  onToggleScreenShare: () => void;
  onPlaySound: (clip: SoundClip) => void;
  onSelectParticipant: (uid: string) => void;
  onOpenUserContextMenu?: (
    pos: { clientX: number; clientY: number },
    participant: VoiceParticipant
  ) => void;
  onLeave: () => void;
}

interface MediaTile {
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
  serverMuted: boolean;
  serverDeafened: boolean;
  participant: VoiceParticipant;
}

export const VoiceStage: React.FC<VoiceStageProps> = ({
  serverId,
  channelId,
  channelName,
  currentUid,
  participants,
  speakingMap,
  peerVolumes,
  isMuted,
  isDeafened,
  serverMuted,
  serverDeafened,
  isCameraOn,
  cameraFacingMode,
  isScreenSharing,
  localCameraStream,
  localScreenStream,
  remoteMediaMap,
  soundClips,
  channelMessages,
  memes,
  audioSettings,
  isPrivileged,
  isChatHidden = false,
  onToggleChatHidden,
  onDetachStream,
  onSendVoiceMessage,
  onDeleteVoiceMessage,
  onNotify,
  formatTime,
  onToggleMute,
  onToggleDeafen,
  onToggleCamera,
  onSwitchCamera,
  onToggleScreenShare,
  onPlaySound,
  onSelectParticipant,
  onOpenUserContextMenu,
  onLeave,
}) => {
  const [expanded, setExpanded] = useState(true);
  const [showSoundboard, setShowSoundboard] = useState(false);
  const [showLinkedChat, setShowLinkedChat] = useState(false);
  const [showMemes, setShowMemes] = useState(false);
  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [spotlightKey, setSpotlightKey] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (isChatHidden && showLinkedChat) {
      setShowLinkedChat(false);
    }
  }, [isChatHidden, showLinkedChat]);

  useEffect(() => {
    if (showLinkedChat) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [showLinkedChat, channelMessages.length]);

  const tiles: MediaTile[] = [];
  for (const p of participants) {
    const isLocal = p.uid === currentUid;
    const isSpeaking = speakingMap[p.uid] ?? p.isSpeaking;
    const pMuted = isLocal ? isMuted : p.isMuted;
    const pDeafened = isLocal ? isDeafened : p.isDeafened;
    const pServerMuted = isLocal ? serverMuted : Boolean(p.serverMuted);
    const pServerDeafened = isLocal ? serverDeafened : Boolean(p.serverDeafened);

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
        displayName: `${p.displayName} (مشاركة الشاشة)`,
        photoURL: p.photoURL,
        kind: 'screen',
        stream: scrStream,
        mirrored: false,
        isSpeaking,
        isMuted: pMuted,
        isDeafened: pDeafened,
        serverMuted: pServerMuted,
        serverDeafened: pServerDeafened,
        participant: p,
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
      serverMuted: pServerMuted,
      serverDeafened: pServerDeafened,
      participant: p,
    });
  }

  const hasAnyVideo = tiles.some((t) => t.kind === 'camera' || t.kind === 'screen');
  const activeSpotlight = spotlightKey ? tiles.find((t) => t.key === spotlightKey) || null : null;
  const primaryStreamTile =
    activeSpotlight ||
    tiles.find((t) => t.kind === 'screen' && t.stream) ||
    tiles.find((t) => t.kind === 'camera' && t.stream) ||
    null;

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

    const el = stageContainerRef.current;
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
      ref={stageContainerRef}
      aria-label="منصة القناة الصوتية والمرئية"
      className={`${
        isFullscreen
          ? 'fixed inset-0 z-[95] w-screen h-screen flex flex-col bg-black p-0 m-0 overflow-hidden'
          : isChatHidden
          ? 'flex-1 min-h-0 flex flex-col border-b border-slate-200 dark:border-white/[0.06] bg-slate-100 dark:bg-[#0D1119]'
          : 'border-b border-slate-200 dark:border-white/[0.06] bg-slate-100 dark:bg-[#0D1119] shrink-0'
      }`}
    >
      {/* YouTube-style Full-Screen Stream Mode on PC */}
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
              disabled={serverMuted || serverDeafened}
              title={isMuted || isDeafened ? 'إلغاء كتم المايك' : 'كتم المايكروفون'}
              className={`flex h-8 w-8 items-center justify-center rounded-xl cursor-pointer disabled:opacity-50 ${
                isMuted || isDeafened ? 'bg-red-600 text-white' : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              {isMuted || isDeafened ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onToggleDeafen}
              disabled={serverDeafened}
              title={isDeafened ? 'إلغاء عزل الصوت' : 'عزل الصوت'}
              className={`flex h-8 w-8 items-center justify-center rounded-xl cursor-pointer disabled:opacity-50 ${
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
      {/* Top strip */}
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            <Headphones className="h-4 w-4 shrink-0" />
            <span className="truncate">{channelName}</span>
            <span className="font-mono tabular-nums opacity-75">
              ({participants.length}/{VALIDATION_LIMITS.MAX_VOICE_PARTICIPANTS})
            </span>
          </div>
          {(serverMuted || serverDeafened) && (
            <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
              {serverDeafened ? '· معزول الصوت من المالك' : '· مكتوم من المالك'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={onToggleMute}
            disabled={serverMuted || serverDeafened}
            title={isMuted || isDeafened ? 'إلغاء كتم المايك' : 'كتم المايكروفون'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isMuted || isDeafened
                ? 'bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/30'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
            }`}
          >
            {isMuted || isDeafened ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">
              {isMuted || isDeafened ? 'إلغاء الكتم' : 'كتم المايك'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleDeafen}
            disabled={serverDeafened}
            title={isDeafened ? 'إلغاء عزل الصوت' : 'عزل الصوت (Deafen)'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isDeafened
                ? 'bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/30'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
            }`}
          >
            {isDeafened ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">
              {isDeafened ? 'إلغاء العزل' : 'عزل الصوت'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleCamera}
            title={isCameraOn ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
              isCameraOn
                ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
            }`}
          >
            {isCameraOn ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">
              {isCameraOn ? 'إيقاف الكاميرا' : 'الكاميرا'}
            </span>
          </button>

          {isCameraOn && (
            <button
              type="button"
              onClick={onSwitchCamera}
              title={cameraFacingMode === 'user' ? 'تدوير إلى الكاميرا الخلفية' : 'تدوير إلى الكاميرا الأمامية'}
              aria-label="تبديل الكاميرا الأمامية والخلفية"
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/25 transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer"
            >
              <SwitchCamera className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">تبديل الكاميرا</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleScreenShare}
            title={isScreenSharing ? 'إيقاف مشاركة الشاشة' : 'بث شاشة الهاتف أو الكمبيوتر'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
              isScreenSharing
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
            }`}
          >
            {isScreenSharing ? <Monitor className="h-3.5 w-3.5" /> : <MonitorOff className="h-3.5 w-3.5" />}
            <span>
              {isScreenSharing ? 'إيقاف البث' : 'بث الشاشة'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowSoundboard((s) => !s)}
            title="لوحة الأصوات (Soundboard)"
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
              showSoundboard
                ? 'bg-amber-600 text-white'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
            }`}
          >
            <Music className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">الأصوات</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLinkedChat((c) => !c)}
            title="دردشة القناة الصوتية"
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
              showLinkedChat
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>دردشة الصوت</span>
            {channelMessages.length > 0 && (
              <span className="rounded-full bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-mono tabular-nums">
                {channelMessages.length}
              </span>
            )}
          </button>

          {onToggleChatHidden && (
            <button
              type="button"
              onClick={onToggleChatHidden}
              title={isChatHidden ? 'إظهار الشات' : 'إخفاء الشات لتكبير مساحة البث'}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
                isChatHidden
                  ? 'bg-indigo-600 text-white hover:bg-indigo-500'
                  : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
              }`}
            >
              {isChatHidden ? <MessageSquare className="h-3.5 w-3.5" /> : <MessageSquareOff className="h-3.5 w-3.5" />}
              <span>{isChatHidden ? 'إظهار الشات' : 'إخفاء الشات'}</span>
            </button>
          )}

          {hasAnyVideo && (
            <button
              type="button"
              onClick={toggleStageFullscreen}
              title={isFullscreen ? 'إنهاء ملء الشاشة' : 'عرض البث بملء الشاشة'}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer ${
                isFullscreen
                  ? 'bg-violet-600 text-white hover:bg-violet-500'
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">نزع الشاشة</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLeave}
            title="الخروج من القناة الصوتية"
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 transition-colors whitespace-nowrap shrink-0 min-h-[36px] cursor-pointer"
          >
            <PhoneOff className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">خروج</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? 'تصغير منصة الصوت' : 'توسيع منصة الصوت'}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/10 cursor-pointer"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Quick Soundboard Bar */}
      {showSoundboard && (
        <div className="px-4 pb-3 border-t border-slate-200 dark:border-white/[0.06] pt-2.5">
          {soundClips.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              لا توجد مقاطع صوتية محفوظة بعد. يمكنك إضافتها من الإعدادات أو إعدادات السيرفر (بحد أقصى {VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC} ثانية للمقطع).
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
                  <span className="text-[10px] font-mono opacity-75">
                    {clip.durationSec.toFixed(1)}s
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Video / Participant Stage */}
      {expanded && (
        <div
          className={`px-4 pb-3 ${
            isFullscreen || isChatHidden ? 'flex-1 min-h-0 flex flex-col justify-center overflow-y-auto' : ''
          }`}
        >
          {activeSpotlight ? (
            <div className={isFullscreen || isChatHidden ? 'flex-1 min-h-0 flex flex-col' : 'space-y-2.5'}>
              <div
                className={`relative w-full rounded-2xl overflow-hidden border border-slate-300 dark:border-white/10 bg-[#080B10] ${
                  isChatHidden
                    ? 'flex-1 min-h-[340px]'
                    : 'h-[48vh] min-h-[320px] sm:h-[56vh] lg:h-[62vh]'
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

                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/85 via-black/45 to-transparent flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white truncate">
                    {activeSpotlight.displayName}
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    {activeSpotlight.uid !== currentUid && (
                      <button
                        type="button"
                        onClick={() => onSelectParticipant(activeSpotlight.uid)}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/25 cursor-pointer"
                      >
                        <Sliders className="h-3.5 w-3.5" />
                        <span>الصوت ({peerVolumes[activeSpotlight.uid] ?? 100}%)</span>
                      </button>
                    )}
                    {activeSpotlight.stream && onDetachStream && (
                      <button
                        type="button"
                        onClick={() =>
                          onDetachStream({
                            key: activeSpotlight.key,
                            stream: activeSpotlight.stream!,
                            title: activeSpotlight.displayName,
                            mirrored: activeSpotlight.mirrored,
                            isScreen: activeSpotlight.kind === 'screen',
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600/80 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>نزع الشاشة</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={toggleStageFullscreen}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/25 cursor-pointer"
                    >
                      {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                      <span>{isFullscreen ? 'إنهاء ملء الشاشة' : 'ملء الشاشة'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpotlightKey(null)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/25 cursor-pointer"
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>إلغاء التركيز</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : hasAnyVideo ? (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 overflow-y-auto ${
                isFullscreen || isChatHidden ? 'flex-1 min-h-0' : 'max-h-[66vh]'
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
                        ? isFullscreen || isChatHidden
                          ? 'sm:col-span-2 lg:col-span-3 aspect-video min-h-[340px] lg:min-h-[480px] max-h-[72vh]'
                          : 'sm:col-span-2 lg:col-span-3 aspect-video min-h-[280px] sm:min-h-[340px] lg:min-h-[430px] max-h-[60vh]'
                        : 'aspect-video min-h-[180px] max-h-64'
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
                          className={isScreenTile ? '!object-contain' : ''}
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
                            onClick={() => onSelectParticipant(tile.uid)}
                            title="التحكم في صوت العضو أو خياراته"
                            aria-label={`خيارات ${tile.displayName}`}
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
                            title="تكبير العرض داخل الغرفة"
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
                  <VoiceParticipantChip
                    key={p.uid}
                    participant={p}
                    isLocal={isLocal}
                    speaking={speaking}
                    pMuted={pMuted}
                    pDeafened={pDeafened}
                    localVol={localVol}
                    onClick={() => !isLocal && onSelectParticipant(p.uid)}
                    onContext={(pos) => onOpenUserContextMenu?.(pos, p)}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Linked Voice Channel Text Chat */}
      {showLinkedChat && (
        <div className="border-t border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#141821] px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-indigo-500" />
              <span>دردشة القناة الصوتية: {channelName}</span>
            </span>
            <button
              type="button"
              onClick={() => setShowLinkedChat(false)}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
            >
              إخفاء
            </button>
          </div>

          <div className="max-h-56 overflow-y-auto space-y-2.5 rounded-xl border border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#0D1119] p-3">
            {channelMessages.length === 0 ? (
              <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-4">
                لا توجد رسائل في دردشة هذه القناة الصوتية بعد.
              </p>
            ) : (
              channelMessages.map((msg) => {
                const canDel = msg.senderId === currentUid || isPrivileged;
                return (
                  <div
                    key={msg.id}
                    className="group flex items-start justify-between gap-2 rounded-lg p-1.5 hover:bg-slate-200/60 dark:hover:bg-white/[0.04]"
                  >
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <Avatar src={msg.senderPhotoURL} name={msg.senderName} size="sm" className="!h-7 !w-7" />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {msg.senderName}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {formatTime(msg.createdAt)}
                          </span>
                        </div>
                        {msg.text && <RenderLinkedText text={msg.text} className="!text-xs" />}
                        {msg.memeUrl && (
                          <img
                            src={msg.memeUrl}
                            alt={msg.memeTitle || 'ميم'}
                            className="max-w-[180px] max-h-36 rounded-lg object-contain border border-slate-200 dark:border-white/10"
                          />
                        )}
                        <MessageAttachmentView
                          message={msg}
                          scope="channel"
                          serverId={serverId}
                          channelId={channelId}
                        />
                      </div>
                    </div>
                    {canDel && (
                      <button
                        type="button"
                        onClick={() => onDeleteVoiceMessage(msg.id)}
                        aria-label="حذف الرسالة"
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>

          {showMemes && (
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1119] p-2 max-h-36 overflow-y-auto">
              {memes.length === 0 ? (
                <p className="text-[11px] text-slate-500">لا توجد ميمز في مكتبتك.</p>
              ) : (
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                  {memes.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={async () => {
                        setShowMemes(false);
                        await onSendVoiceMessage({
                          text: chatText.trim(),
                          memeUrl: m.imageDataUrl,
                          memeTitle: m.title,
                        });
                        setChatText('');
                      }}
                      className="rounded-lg overflow-hidden border border-slate-200 dark:border-white/10 hover:border-indigo-500 cursor-pointer"
                    >
                      <img src={m.imageDataUrl} alt={m.title} className="w-full h-12 object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const trimmed = chatText.trim();
              if (!trimmed || sendingChat) return;
              setSendingChat(true);
              setChatText('');
              try {
                await onSendVoiceMessage({ text: trimmed });
              } finally {
                setSendingChat(false);
              }
            }}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1119] px-2.5 py-1.5"
          >
            <label
              htmlFor={`voice-file-${channelId}`}
              title="إرفاق صورة أو ملف (≤ 5 ميجا)"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
            >
              <Paperclip className="h-4 w-4" />
              <input
                id={`voice-file-${channelId}`}
                type="file"
                disabled={uploadingFile}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setUploadingFile(true);
                  try {
                    const media = await prepareFileForChunkedUpload(file);
                    await onSendVoiceMessage({ text: chatText.trim(), attachment: media });
                    setChatText('');
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'تعذّر رفع الملف');
                  } finally {
                    setUploadingFile(false);
                  }
                }}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => setShowMemes((m) => !m)}
              title="ميمز"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg cursor-pointer ${
                showMemes ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10'
              }`}
            >
              <Sparkles className="h-4 w-4" />
            </button>

            <HoldToRecordMicButton
              audioSettings={audioSettings}
              onRecorded={async (voiceNote) => {
                await onSendVoiceMessage({ text: '', voiceNote });
              }}
              onError={onNotify}
            />

            <input
              type="text"
              maxLength={VALIDATION_LIMITS.MESSAGE_TEXT_MAX_LEN}
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={`أرسل رسالة في ${channelName}...`}
              className="flex-1 min-w-0 bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none py-1"
            />
            <button
              type="submit"
              disabled={sendingChat || !chatText.trim()}
              aria-label="إرسال"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-45 cursor-pointer"
            >
              <SendHorizontal className="h-3.5 w-3.5 rotate-180" />
            </button>
          </form>
        </div>
      )}
        </>
      )}
    </section>
  );
};

const VoiceParticipantChip: React.FC<{
  participant: VoiceParticipant;
  isLocal: boolean;
  speaking: boolean;
  pMuted: boolean;
  pDeafened: boolean;
  localVol: number;
  onClick: () => void;
  onContext: (pos: { clientX: number; clientY: number }) => void;
}> = ({
  participant,
  isLocal,
  speaking,
  pMuted,
  pDeafened,
  localVol,
  onClick,
  onContext,
}) => {
  const longPress = useLongPress(onContext);
  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={(e) => {
        if (isLocal) return;
        e.preventDefault();
        onContext({ clientX: e.clientX, clientY: e.clientY });
      }}
      {...(isLocal ? {} : longPress)}
      title={
        isLocal
          ? participant.displayName
          : `اضغط أو انقر بزر الفأرة الأيمن للتحكم في ${participant.displayName} (${localVol}%)`
      }
      className={`flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs transition-all ${
        isLocal ? 'cursor-default' : 'cursor-pointer hover:border-indigo-400/50'
      } ${
        speaking
          ? 'ring-2 ring-emerald-400 bg-emerald-500/15 text-slate-900 dark:text-white font-semibold'
          : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-300'
      }`}
    >
      <Avatar
        src={participant.photoURL}
        name={participant.displayName}
        size="sm"
        className={`!h-6 !w-6 !text-[10px] ${speaking ? 'ring-2 ring-emerald-400' : ''}`}
      />
      <span className="max-w-[110px] truncate">{participant.displayName}</span>
      {!isLocal && localVol !== 100 && (
        <span className="font-mono text-[10px] text-indigo-500 dark:text-indigo-300">
          {localVol}%
        </span>
      )}
      {(pMuted || pDeafened) && (
        <MicOff className="h-3.5 w-3.5 text-red-400 shrink-0" aria-label="المايك مكتوم" />
      )}
      {pDeafened && (
        <HeadphoneOff className="h-3.5 w-3.5 text-red-400 shrink-0" aria-label="معزول الصوت" />
      )}
    </button>
  );
};
