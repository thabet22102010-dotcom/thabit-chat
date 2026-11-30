import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Mic,
  Pause,
  Play,
  X,
} from 'lucide-react';
import { loadChunkedAttachmentUrl } from '../lib/chatService';
import {
  formatFileSize,
  prepareVoiceBlobForUpload,
  splitTextWithUrls,
  startVoiceNoteRecorder,
  type ActiveVoiceRecorder,
  type PreparedChunkedMedia,
} from '../lib/mediaUtils';
import type { AttachmentFields, AudioSettings } from '../types/chat';

/* ---------------- Safe Clickable Links Renderer ---------------- */
export const RenderLinkedText: React.FC<{
  text: string;
  className?: string;
}> = ({ text, className = '' }) => {
  if (!text) return null;
  const segments = splitTextWithUrls(text);
  return (
    <p className={`text-sm text-slate-200 leading-relaxed whitespace-pre-wrap break-words ${className}`}>
      {segments.map((seg, idx) =>
        seg.type === 'url' && seg.href ? (
          <a
            key={idx}
            href={seg.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#B3A4FF] underline hover:text-[#38E8C6] break-all transition-colors"
          >
            {seg.value}
          </a>
        ) : (
          <React.Fragment key={idx}>{seg.value}</React.Fragment>
        )
      )}
    </p>
  );
};

/* ---------------- Chunked Attachment & Voice Note Message Renderer ---------------- */
interface MessageAttachmentViewProps {
  message: AttachmentFields;
  scope: 'channel' | 'dm';
  serverId?: string;
  channelId?: string;
  dmId?: string;
}

export const MessageAttachmentView: React.FC<MessageAttachmentViewProps> = ({
  message,
  scope,
  serverId,
  channelId,
  dmId,
}) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [loadingImage, setLoadingImage] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const [downloading, setDownloading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [loadingVoice, setLoadingVoice] = useState(false);
  const [playingVoice, setPlayingVoice] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isImageAttachment = Boolean(
    message.attachmentId && message.attachmentMime?.startsWith('image/')
  );

  // Auto-load image attachments inline cleanly
  useEffect(() => {
    if (!isImageAttachment || !message.attachmentId) return;
    let active = true;
    setLoadingImage(true);
    loadChunkedAttachmentUrl({
      scope,
      serverId,
      channelId,
      dmId,
      attachmentId: message.attachmentId,
      mime: message.attachmentMime || 'image/png',
    })
      .then((url) => {
        if (active) setImageUrl(url);
      })
      .catch(() => {
        if (active) setFileError('تعذّر تحميل الصورة');
      })
      .finally(() => {
        if (active) setLoadingImage(false);
      });
    return () => {
      active = false;
    };
  }, [isImageAttachment, message.attachmentId, message.attachmentMime, scope, serverId, channelId, dmId]);

  const handleDownloadAttachment = async () => {
    if (!message.attachmentId || downloading) return;
    setDownloading(true);
    setFileError(null);
    try {
      const url =
        imageUrl ||
        (await loadChunkedAttachmentUrl({
          scope,
          serverId,
          channelId,
          dmId,
          attachmentId: message.attachmentId,
          mime: message.attachmentMime || 'application/octet-stream',
        }));
      const a = document.createElement('a');
      a.href = url;
      a.download = message.attachmentName || 'file';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'تعذّر تحميل الملف');
    } finally {
      setDownloading(false);
    }
  };

  const handleToggleVoiceNote = async () => {
    if (!message.voiceNoteId) return;
    if (audioRef.current) {
      if (playingVoice) {
        audioRef.current.pause();
        setPlayingVoice(false);
      } else {
        audioRef.current.play().catch(() => {});
        setPlayingVoice(true);
      }
      return;
    }

    if (loadingVoice) return;
    setLoadingVoice(true);
    setFileError(null);
    try {
      const url =
        voiceUrl ||
        (await loadChunkedAttachmentUrl({
          scope,
          serverId,
          channelId,
          dmId,
          attachmentId: message.voiceNoteId,
          mime: message.voiceNoteMime || 'audio/webm',
        }));
      setVoiceUrl(url);
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.onended = () => setPlayingVoice(false);
      audio.onpause = () => setPlayingVoice(false);
      audio.onplay = () => setPlayingVoice(true);
      await audio.play();
    } catch {
      setFileError('تعذّر تشغيل الرسالة الصوتية');
    } finally {
      setLoadingVoice(false);
    }
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  return (
    <div className="space-y-2">
      {/* Image Attachment */}
      {isImageAttachment && (
        <div className="max-w-xs sm:max-w-sm rounded-2xl overflow-hidden border border-white/[0.08] bg-[#161420]">
          {loadingImage ? (
            <div className="h-40 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-[#8B68FF]" />
              <span>جارٍ تحميل الصورة...</span>
            </div>
          ) : imageUrl ? (
            <div className="relative group">
              <img
                src={imageUrl}
                alt={message.attachmentName || 'صورة مرفقة'}
                onClick={() => setLightboxOpen(true)}
                className="w-full max-h-72 object-contain cursor-zoom-in bg-[#12111A]"
              />
              <div className="px-3 py-2 flex items-center justify-between gap-2 bg-[#1B1928] border-t border-white/[0.06]">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 truncate">
                  <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[#8B68FF]" />
                  <span className="truncate">{message.attachmentName}</span>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    title="تكبير الصورة"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                  >
                    <Maximize2 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadAttachment}
                    title="تنزيل الصورة"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[#B3A4FF] hover:bg-[#7B61FF]/20 cursor-pointer"
                  >
                    <Download className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Solid Lightbox */}
      {lightboxOpen && imageUrl && (
        <div
          className="fixed inset-0 z-[80] bg-black/95 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl flex items-center justify-between gap-3 mb-3">
            <span className="text-xs font-semibold text-white truncate">
              {message.attachmentName || 'صورة'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDownloadAttachment();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-3 py-1.5 text-xs font-bold text-white hover:brightness-110 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>تنزيل</span>
              </button>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <img
            src={imageUrl}
            alt={message.attachmentName || 'صورة'}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}

      {/* General File Attachment (<= 5 MB) */}
      {message.attachmentId && !isImageAttachment && (
        <div className="inline-flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-[#1B1928] px-3.5 py-2.5 max-w-sm">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7B61FF]/15 text-[#B3A4FF]">
            <FileText className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white truncate">
              {message.attachmentName || 'ملف مرفق'}
            </p>
            <p className="text-[10px] font-mono text-slate-400">
              {formatFileSize(message.attachmentSize || 0)}
            </p>
          </div>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadAttachment}
            className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-2.5 py-1.5 text-[11px] font-bold text-white hover:brightness-110 disabled:opacity-50 shrink-0 cursor-pointer"
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            <span>تنزيل</span>
          </button>
        </div>
      )}

      {/* Hold-to-Record Voice Note Player */}
      {message.voiceNoteId && (
        <button
          type="button"
          onClick={handleToggleVoiceNote}
          className="inline-flex items-center gap-2.5 rounded-2xl border border-[#7B61FF]/35 bg-[#7B61FF]/15 px-3.5 py-2 text-xs font-semibold text-[#B3A4FF] hover:bg-[#7B61FF]/25 transition-colors cursor-pointer"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] text-white">
            {loadingVoice ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : playingVoice ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
          </span>
          <span>رسالة صوتية</span>
          {message.voiceNoteDuration !== undefined && (
            <span className="font-mono text-[11px] opacity-85 tabular-nums">
              {message.voiceNoteDuration.toFixed(1)}ث
            </span>
          )}
        </button>
      )}

      {fileError && <p className="text-[11px] text-red-400 font-semibold">{fileError}</p>}
    </div>
  );
};

/* ---------------- Hold-to-Record Mic Button (On-Demand Permission Only) ---------------- */
export const HoldToRecordMicButton: React.FC<{
  audioSettings?: AudioSettings;
  disabled?: boolean;
  onRecorded: (voiceNote: { media: PreparedChunkedMedia; durationSec: number }) => Promise<void>;
  onError: (msg: string) => void;
}> = ({ audioSettings, disabled = false, onRecorded, onError }) => {
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const recorderRef = useRef<ActiveVoiceRecorder | null>(null);
  const holdingRef = useRef(false);
  const tickRef = useRef<number | null>(null);

  const clearTick = () => {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTick();
      recorderRef.current?.cancel();
    };
  }, []);

  const handlePressStart = async (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || uploading || holdingRef.current) return;
    e.preventDefault();
    holdingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture restriction
    }
    try {
      const rec = await startVoiceNoteRecorder({
        noiseSuppression: audioSettings?.noiseSuppression ?? true,
        micDeviceId: audioSettings?.micDeviceId || undefined,
      });
      if (!holdingRef.current) {
        rec.cancel();
        return;
      }
      recorderRef.current = rec;
      setRecording(true);
      setElapsedSec(0);
      const started = Date.now();
      clearTick();
      tickRef.current = window.setInterval(() => {
        setElapsedSec(Number(((Date.now() - started) / 1000).toFixed(1)));
      }, 150);
    } catch (err) {
      holdingRef.current = false;
      setRecording(false);
      onError(err instanceof Error ? err.message : 'تعذّر الوصول إلى المايكروفون.');
    }
  };

  const handlePressEnd = async () => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    clearTick();
    const rec = recorderRef.current;
    recorderRef.current = null;
    setRecording(false);
    if (!rec) return;

    setUploading(true);
    try {
      const { blob, durationSec } = await rec.stop();
      const media = await prepareVoiceBlobForUpload(blob);
      await onRecorded({ media, durationSec });
    } catch (err) {
      onError(err instanceof Error ? err.message : 'تعذّر إرسال الرسالة الصوتية.');
    } finally {
      setUploading(false);
      setElapsedSec(0);
    }
  };

  const handleCancel = () => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    clearTick();
    const rec = recorderRef.current;
    recorderRef.current = null;
    setRecording(false);
    setElapsedSec(0);
    rec?.cancel();
  };

  return (
    <div className="relative flex items-center shrink-0">
      {recording && (
        <div className="absolute bottom-12 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-xl whitespace-nowrap">
          <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
          <span>جارٍ التسجيل... {elapsedSec.toFixed(1)}ث</span>
        </div>
      )}
      <button
        type="button"
        disabled={disabled || uploading}
        onPointerDown={handlePressStart}
        onPointerUp={handlePressEnd}
        onPointerCancel={handleCancel}
        title="اضغط باستمرار لتسجيل رسالة صوتية"
        aria-label="اضغط باستمرار لتسجيل رسالة صوتية"
        className={`touch-none select-none flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer disabled:opacity-45 ${
          recording
            ? 'bg-red-600 text-white ring-2 ring-red-400'
            : 'text-slate-400 hover:bg-[#29273A] hover:text-white'
        }`}
      >
        {uploading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Mic className="h-4 w-4" />
        )}
      </button>
    </div>
  );
};
