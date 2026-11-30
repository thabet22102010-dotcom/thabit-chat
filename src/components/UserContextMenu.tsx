import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Crown,
  HeadphoneOff,
  Mic,
  MicOff,
  Phone,
  ShieldCheck,
  Sliders,
  Sparkles,
  User,
  UserMinus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import type { MemberRole, ServerMember } from '../types/chat';

export interface UserContextTarget {
  uid: string;
  displayName: string;
  photoURL: string;
  numericId?: string;
  member?: ServerMember;
}

export function useLongPress(
  onTrigger: (pos: { clientX: number; clientY: number }) => void,
  delayMs = 450
) {
  const timerRef = useRef<number | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);

  const clear = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
  };

  return {
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length !== 1) {
        clear();
        return;
      }
      const touch = e.touches[0];
      const clientX = touch.clientX;
      const clientY = touch.clientY;
      startPosRef.current = { x: clientX, y: clientY };
      clear();
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        onTrigger({ clientX, clientY });
      }, delayMs);
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (!startPosRef.current || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - startPosRef.current.x);
      const dy = Math.abs(touch.clientY - startPosRef.current.y);
      if (dx > 12 || dy > 12) {
        clear();
      }
    },
    onTouchEnd: clear,
    onTouchCancel: clear,
  };
}

interface UserContextMenuProps {
  x: number;
  y: number;
  target: UserContextTarget;
  currentUid: string;
  inServer: boolean;
  isServerOwner: boolean;
  currentUserRole?: MemberRole;
  localVolume: number;
  isBlocked: boolean;
  onChangeLocalVolume: (volume: number) => void;
  onSaveLocalVolume: (volume: number) => Promise<void>;
  onDirectCall: () => Promise<void>;
  onToggleBlock: () => Promise<void>;
  onOpenProfile?: () => void;
  onToggleServerMute?: () => Promise<void>;
  onToggleServerDeafen?: () => Promise<void>;
  onToggleVip?: () => Promise<void>;
  onOpenRemoveChoice?: () => void;
  canModerateVoice?: boolean;
  canRemoveMembers?: boolean;
  onClose: () => void;
}

export const UserContextMenu: React.FC<UserContextMenuProps> = ({
  x,
  y,
  target,
  currentUid,
  inServer,
  isServerOwner,
  currentUserRole = 'member',
  localVolume,
  isBlocked,
  onChangeLocalVolume,
  onSaveLocalVolume,
  onDirectCall,
  onToggleBlock,
  onOpenProfile,
  onToggleServerMute,
  onToggleServerDeafen,
  onToggleVip,
  onOpenRemoveChoice,
  canModerateVoice,
  canRemoveMembers,
  onClose,
}) => {
  const [volDraft, setVolDraft] = useState(localVolume);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setVolDraft(localVolume);
  }, [localVolume, target.uid]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const isSelf = target.uid === currentUid;
  const targetRole = target.member?.role;
  const baseCanModerate =
    inServer &&
    !isSelf &&
    Boolean(target.member) &&
    ((isServerOwner && targetRole !== 'owner') ||
      (currentUserRole === 'vip' && targetRole === 'member'));
  const allowVoiceModeration = baseCanModerate && (canModerateVoice ?? true);
  const allowRemoveMember = baseCanModerate && (canRemoveMembers ?? true);
  const canModerateMember = allowVoiceModeration || allowRemoveMember;

  const menuWidth = 300;
  const safeLeft =
    typeof window !== 'undefined'
      ? Math.max(12, Math.min(x, window.innerWidth - menuWidth - 12))
      : 12;
  const safeTop =
    typeof window !== 'undefined'
      ? Math.max(12, Math.min(y, window.innerHeight - 420))
      : 12;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/85 flex items-end sm:block p-3 sm:p-0"
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`خيارات ${target.displayName}`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={
          typeof window !== 'undefined' && window.innerWidth >= 640
            ? { position: 'fixed', left: `${safeLeft}px`, top: `${safeTop}px`, width: `${menuWidth}px` }
            : undefined
        }
        className="w-full sm:w-[300px] max-h-[85vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/15 bg-white dark:bg-[#141923] text-slate-900 dark:text-slate-100 p-3.5 shadow-2xl space-y-3"
      >
        {/* User Header */}
        <div className="flex items-center justify-between gap-2.5 pb-2.5 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar src={target.photoURL} name={target.displayName} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-bold truncate">{target.displayName}</p>
                {targetRole === 'owner' && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                    <Crown className="h-2.5 w-2.5" />
                    <span>المالك</span>
                  </span>
                )}
                {targetRole === 'vip' && (
                  <span className="inline-flex items-center gap-0.5 rounded bg-violet-600/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-600 dark:text-violet-300">
                    <Sparkles className="h-2.5 w-2.5" />
                    <span>VIP</span>
                  </span>
                )}
              </div>
              {target.numericId && (
                <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                  ID: {target.numericId}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق القائمة"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Local Volume Control (0% to 200%, "عندي فقط") */}
        {!isSelf && (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1119] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold">
                <Sliders className="h-3.5 w-3.5 text-indigo-500" />
                <span>مستوى الصوت (عندي فقط)</span>
              </span>
              <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                {volDraft}%
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={200}
              step={5}
              value={volDraft}
              onChange={(e) => {
                const next = Number(e.target.value);
                setVolDraft(next);
                onChangeLocalVolume(next);
              }}
              onMouseUp={() => onSaveLocalVolume(volDraft)}
              onTouchEnd={() => onSaveLocalVolume(volDraft)}
              className="w-full accent-indigo-600 cursor-pointer"
            />

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  const next = volDraft === 0 ? 100 : 0;
                  setVolDraft(next);
                  onChangeLocalVolume(next);
                  await onSaveLocalVolume(next);
                }}
                className={`flex-1 inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-bold cursor-pointer ${
                  volDraft === 0
                    ? 'bg-red-600 text-white'
                    : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
                }`}
              >
                {volDraft === 0 ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
                <span>{volDraft === 0 ? 'فك الكتم عندي' : 'كتم عندي فقط'}</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  setVolDraft(100);
                  onChangeLocalVolume(100);
                  await onSaveLocalVolume(100);
                }}
                className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-2.5 py-1.5 text-[11px] font-mono font-semibold hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                100%
              </button>
            </div>
          </div>
        )}

        {/* Personal Actions */}
        {!isSelf && (
          <div className="space-y-1.5">
            {!isBlocked && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onDirectCall();
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full flex items-center gap-2 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>اتصال مباشر (1 ضد 1)</span>
              </button>
            )}

            {onOpenProfile && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenProfile();
                }}
                className="w-full flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1119] px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <User className="h-3.5 w-3.5 text-indigo-500" />
                <span>عرض الملف الشخصي</span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onToggleBlock();
                  onClose();
                } finally {
                  setBusy(false);
                }
              }}
              className={`w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer ${
                isBlocked
                  ? 'bg-amber-600 text-white hover:bg-amber-500'
                  : 'border border-red-500/30 bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20'
              }`}
            >
              <Ban className="h-3.5 w-3.5" />
              <span>{isBlocked ? 'إلغاء الحظر' : 'حظر هذا الشخص'}</span>
            </button>
          </div>
        )}

        {/* Server Moderation (Owner / VIP) */}
        {(canModerateMember || (inServer && isServerOwner && !isSelf && targetRole !== 'owner')) && (
          <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-1.5">
            <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
              صلاحيات السيرفر
            </p>

            {allowVoiceModeration && onToggleServerMute && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onToggleServerMute();
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1119] px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                {target.member?.serverMuted ? (
                  <MicOff className="h-3.5 w-3.5 text-red-500" />
                ) : (
                  <Mic className="h-3.5 w-3.5 text-amber-500" />
                )}
                <span>
                  {target.member?.serverMuted
                    ? 'إلغاء كتم المايك في السيرفر'
                    : 'كتم المايك في السيرفر'}
                </span>
              </button>
            )}

            {allowVoiceModeration && onToggleServerDeafen && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onToggleServerDeafen();
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1119] px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <HeadphoneOff className="h-3.5 w-3.5 text-amber-500" />
                <span>
                  {target.member?.serverDeafened
                    ? 'إلغاء عزل الصوت في السيرفر'
                    : 'عزل الصوت في السيرفر'}
                </span>
              </button>
            )}

            {isServerOwner && onToggleVip && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onToggleVip();
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-500/15 px-3 py-2 text-xs font-bold text-violet-700 dark:text-violet-300 hover:bg-violet-500/25 cursor-pointer"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{targetRole === 'vip' ? 'سحب رتبة VIP' : 'منح رتبة VIP'}</span>
              </button>
            )}

            {allowRemoveMember && onOpenRemoveChoice && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRemoveChoice();
                }}
                className="w-full flex items-center gap-2 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
              >
                <UserMinus className="h-3.5 w-3.5" />
                <span>إزالة / حظر من السيرفر</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
