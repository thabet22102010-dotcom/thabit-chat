import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  BellOff,
  BellRing,
  Check,
  Copy,
  Link2,
  Loader2,
  MessageSquare,
  Music,
  Paperclip,
  Phone,
  SendHorizontal,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  HoldToRecordMicButton,
  MessageAttachmentView,
  RenderLinkedText,
} from './RichMessageContent';
import { useLongPress } from './UserContextMenu';
import { buildProfileLink } from '../lib/chatService';
import { toReadableArabicError } from '../lib/firebase';
import {
  playAudioDataUrl,
  prepareFileForChunkedUpload,
  type PreparedChunkedMedia,
} from '../lib/mediaUtils';
import {
  VALIDATION_LIMITS,
  type AudioSettings,
  type DirectMessage,
  type DirectMessageThread,
  type FriendRequest,
  type ReadState,
  type SoundClip,
  type UserFriend,
  type UserMeme,
} from '../types/chat';

interface FriendsSidebarProps {
  currentUid: string;
  numericId?: string;
  friends: UserFriend[];
  onlineFriendUids: Set<string>;
  blockedUids: Set<string>;
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  dmThreads: Record<string, DirectMessageThread>;
  readStates: Record<string, ReadState>;
  selectedFriendUid: string | null;
  onSelectFriend: (friend: UserFriend) => void;
  onSendRequest: (targetInput: string) => Promise<void>;
  onAcceptRequest: (req: FriendRequest) => Promise<void>;
  onDeclineOrCancelRequest: (requestId: string) => Promise<void>;
  onInviteFriend: (friend: UserFriend) => void;
  onCallFriend: (friend: UserFriend) => void;
  onBlockFriend: (friend: UserFriend) => void;
  onRemoveFriend: (friend: UserFriend) => void;
  onOpenUserContextMenu?: (
    pos: { clientX: number; clientY: number },
    target: { uid: string; displayName: string; photoURL: string; numericId?: string }
  ) => void;
  onNotifyToast: (msg: string) => void;
}

export const FriendsSidebar: React.FC<FriendsSidebarProps> = ({
  currentUid,
  numericId,
  friends,
  onlineFriendUids,
  blockedUids,
  incomingRequests,
  outgoingRequests,
  dmThreads,
  readStates,
  selectedFriendUid,
  onSelectFriend,
  onSendRequest,
  onAcceptRequest,
  onDeclineOrCancelRequest,
  onInviteFriend,
  onCallFriend,
  onBlockFriend,
  onRemoveFriend,
  onOpenUserContextMenu,
  onNotifyToast,
}) => {
  const [tab, setTab] = useState<'friends' | 'requests'>('friends');
  const [friendIdInput, setFriendIdInput] = useState('');
  const [sendingReq, setSendingReq] = useState(false);
  const [friendError, setFriendError] = useState<string | null>(null);
  const [friendSuccess, setFriendSuccess] = useState<string | null>(null);
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const displayNumericId = numericId || currentUid;
  const profileLink = buildProfileLink(displayNumericId);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(displayNumericId);
      setCopiedId(true);
      onNotifyToast('تم نسخ الآي دي الرقمي (10 أرقام)');
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(profileLink);
      setCopiedLink(true);
      onNotifyToast('تم نسخ رابط الملف الشخصي');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = friendIdInput.trim();
    if (!trimmed || sendingReq) return;
    setSendingReq(true);
    setFriendError(null);
    setFriendSuccess(null);
    try {
      await onSendRequest(trimmed);
      setFriendIdInput('');
      setFriendSuccess('تم إرسال طلب الصداقة بنجاح ✓');
      onNotifyToast('تم إرسال طلب الصداقة بنجاح');
      setTimeout(() => setFriendSuccess(null), 4000);
    } catch (err) {
      const msg = toReadableArabicError(err, 'تعذّر إرسال طلب الصداقة. حاول مرة أخرى.');
      setFriendError(msg);
      onNotifyToast(msg);
    } finally {
      setSendingReq(false);
    }
  };

  const visibleIncoming = incomingRequests.filter((r) => !blockedUids.has(r.fromUid));

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#161420] text-slate-100">
      <div className="h-14 px-4 flex items-center justify-between border-b border-white/[0.06] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Users className="h-4 w-4 text-[#B3A4FF] shrink-0" />
          <span className="font-display text-sm font-bold text-white truncate">
            الأصدقاء والرسائل
          </span>
        </div>
      </div>

      {/* Dual Identity Box: 10-digit ID + Profile Link */}
      <div className="p-3 border-b border-white/[0.06] space-y-2.5 shrink-0">
        <div>
          <span className="block text-[11px] font-semibold text-slate-400 mb-1">
            آي دي حسابك (10 أرقام)
          </span>
          <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#12111A] px-2.5 py-1.5">
            <code
              dir="ltr"
              className="flex-1 text-xs font-mono font-bold tracking-wider text-slate-200 truncate select-all"
            >
              {displayNumericId}
            </code>
            <button
              type="button"
              onClick={handleCopyId}
              title="نسخ الآي دي الرقمي"
              aria-label="نسخ الآي دي الرقمي"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#7B61FF]/15 text-[#B3A4FF] hover:bg-[#7B61FF]/25 transition-colors cursor-pointer"
            >
              {copiedId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              title="نسخ رابط الملف الشخصي"
              aria-label="نسخ رابط الملف الشخصي"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#38E8C6]/15 text-[#38E8C6] hover:bg-[#38E8C6]/25 transition-colors cursor-pointer"
            >
              {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Add Friend by 10-digit ID or Profile Link */}
        <form onSubmit={handleSubmitRequest} className="space-y-1.5">
          <label
            htmlFor="add-friend-id-input"
            className="block text-[11px] font-semibold text-slate-400"
          >
            إضافة صديق (بالآي دي أو رابط الملف)
          </label>
          <div className="flex items-center gap-1.5">
            <input
              id="add-friend-id-input"
              type="text"
              dir="ltr"
              value={friendIdInput}
              onChange={(e) => {
                setFriendIdInput(e.target.value);
                if (friendError) setFriendError(null);
                if (friendSuccess) setFriendSuccess(null);
              }}
              placeholder="1234567890 أو رابط الملف"
              className="flex-1 min-w-0 rounded-xl border border-white/10 bg-[#12111A] px-2.5 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-[#7B61FF] focus:ring-2 focus:ring-[#7B61FF]/40"
            />
            <button
              type="submit"
              disabled={sendingReq || !friendIdInput.trim()}
              title="إرسال طلب صداقة"
              aria-label="إرسال طلب صداقة"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] text-white shadow-[0_4px_14px_rgba(94,92,230,0.3)] hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              {sendingReq ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
            </button>
          </div>
          {friendError && (
            <p
              role="alert"
              className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-medium text-red-400 leading-relaxed"
            >
              {friendError}
            </p>
          )}
          {friendSuccess && (
            <p
              role="status"
              className="rounded-lg border border-[#38E8C6]/30 bg-[#38E8C6]/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#38E8C6]"
            >
              {friendSuccess}
            </p>
          )}
        </form>
      </div>

      {/* Tabs: Friends / Requests */}
      <div className="px-2.5 pt-2.5 shrink-0">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#12111A] border border-white/[0.06]">
          <button
            type="button"
            onClick={() => setTab('friends')}
            className={`rounded-lg py-1.5 px-2 text-xs font-semibold transition-all cursor-pointer ${
              tab === 'friends'
                ? 'bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#1D1B2A]'
            }`}
          >
            الأصدقاء ({friends.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`rounded-lg py-1.5 px-2 text-xs font-semibold transition-all flex items-center justify-center gap-1 cursor-pointer ${
              tab === 'requests'
                ? 'bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#1D1B2A]'
            }`}
          >
            <span>الطلبات</span>
            {visibleIncoming.length > 0 && (
              <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white tabular-nums">
                {visibleIncoming.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {tab === 'friends' ? (
          friends.length === 0 ? (
            <div className="py-8 px-3 text-center text-xs text-slate-400 leading-relaxed">
              لا يوجد أصدقاء بعد. انسخ آي دي حسابك المكوّن من 10 أرقام وشاركه مع أصدقائك أو أضف صديقًا بالأعلى.
            </div>
          ) : (
            friends.map((friend) => {
              const isBlocked = blockedUids.has(friend.uid);
              const isOnline = !isBlocked && onlineFriendUids.has(friend.uid);
              const thread = dmThreads[friend.dmId];
              const totalCount = thread?.messageCount || 0;
              const readCount = readStates[friend.dmId]?.lastReadCount ?? 0;
              const unreadCount =
                selectedFriendUid === friend.uid || isBlocked
                  ? 0
                  : Math.max(0, totalCount - readCount);
              const isSelected = selectedFriendUid === friend.uid;

              return (
                <FriendSidebarRow
                  key={friend.uid}
                  friend={friend}
                  isBlocked={isBlocked}
                  isOnline={isOnline}
                  isSelected={isSelected}
                  unreadCount={unreadCount}
                  lastMessageText={thread?.lastMessageText}
                  onSelect={() => onSelectFriend(friend)}
                  onCall={() => onCallFriend(friend)}
                  onInvite={() => onInviteFriend(friend)}
                  onBlock={() => onBlockFriend(friend)}
                  onRemove={() => onRemoveFriend(friend)}
                  onOpenMenu={(pos) =>
                    onOpenUserContextMenu?.(pos, {
                      uid: friend.uid,
                      displayName: friend.displayName,
                      photoURL: friend.photoURL,
                      numericId: friend.numericId,
                    })
                  }
                />
              );
            })
          )
        ) : (
          <div className="space-y-4">
            <div>
              <p className="px-1.5 pb-1.5 text-[11px] font-semibold text-slate-400">
                الطلبات الواردة ({visibleIncoming.length})
              </p>
              {visibleIncoming.length === 0 ? (
                <p className="px-1.5 text-xs text-slate-400">
                  لا توجد طلبات واردة.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {visibleIncoming.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#7B61FF]/35 bg-[#1D1B2A] p-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar src={req.fromPhotoURL} name={req.fromName} size="sm" />
                        <span className="text-xs font-bold text-white truncate">{req.fromName}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={busyRequestId === req.id}
                          onClick={async () => {
                            setBusyRequestId(req.id);
                            try {
                              await onAcceptRequest(req);
                            } catch (err) {
                              onNotifyToast(
                                toReadableArabicError(err, 'تعذّر قبول طلب الصداقة.')
                              );
                            } finally {
                              setBusyRequestId(null);
                            }
                          }}
                          title="قبول"
                          aria-label={`قبول طلب ${req.fromName}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#38E8C6] text-[#111018] hover:brightness-105 disabled:opacity-50 cursor-pointer"
                        >
                          {busyRequestId === req.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busyRequestId === req.id}
                          onClick={async () => {
                            setBusyRequestId(req.id);
                            try {
                              await onDeclineOrCancelRequest(req.id);
                            } catch (err) {
                              onNotifyToast(
                                toReadableArabicError(err, 'تعذّر رفض طلب الصداقة.')
                              );
                            } finally {
                              setBusyRequestId(null);
                            }
                          }}
                          title="رفض"
                          aria-label={`رفض طلب ${req.fromName}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500 hover:text-white disabled:opacity-50 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="px-1.5 pb-1.5 text-[11px] font-semibold text-slate-400">
                الطلبات المرسلة ({outgoingRequests.length})
              </p>
              {outgoingRequests.length === 0 ? (
                <p className="px-1.5 text-xs text-slate-400">
                  لا توجد طلبات معلقة.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {outgoingRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#1D1B2A] p-2.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar src={req.toPhotoURL} name={req.toName} size="sm" />
                        <span className="text-xs font-semibold text-slate-100 truncate">{req.toName}</span>
                      </div>
                      <button
                        type="button"
                        disabled={busyRequestId === req.id}
                        onClick={async () => {
                          setBusyRequestId(req.id);
                          try {
                            await onDeclineOrCancelRequest(req.id);
                          } catch (err) {
                            onNotifyToast(
                              toReadableArabicError(err, 'تعذّر إلغاء طلب الصداقة.')
                            );
                          } finally {
                            setBusyRequestId(null);
                          }
                        }}
                        title="إلغاء الطلب"
                        aria-label={`إلغاء طلب ${req.toName}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-400 disabled:opacity-50 cursor-pointer"
                      >
                        {busyRequestId === req.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <X className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface DirectMessagePaneProps {
  currentUid: string;
  friend: UserFriend | null;
  isOnline?: boolean;
  isFriendBlocked: boolean;
  messages: DirectMessage[];
  loading: boolean;
  isMutedDm: boolean;
  memes: UserMeme[];
  sounds: SoundClip[];
  audioSettings: AudioSettings;
  onToggleMuteDm: () => void;
  onInviteFriend: (friend: UserFriend) => void;
  onCallFriend: (friend: UserFriend) => void;
  onBlockFriend: (friend: UserFriend) => void;
  onUnblockFriend: (friendUid: string) => void;
  onSendMessage: (payload: {
    text: string;
    memeUrl?: string;
    memeTitle?: string;
    soundUrl?: string;
    soundTitle?: string;
    soundDuration?: number;
    attachment?: PreparedChunkedMedia;
    voiceNote?: { media: PreparedChunkedMedia; durationSec: number };
  }) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onOpenUserContextMenu?: (
    pos: { clientX: number; clientY: number },
    target: { uid: string; displayName: string; photoURL: string; numericId?: string }
  ) => void;
  onNotify: (msg: string) => void;
  formatTime: (ts: DirectMessage['createdAt']) => string;
}

export const DirectMessagePane: React.FC<DirectMessagePaneProps> = ({
  currentUid,
  friend,
  isOnline = false,
  isFriendBlocked,
  messages,
  loading,
  isMutedDm,
  memes,
  sounds,
  audioSettings,
  onToggleMuteDm,
  onInviteFriend,
  onCallFriend,
  onBlockFriend,
  onUnblockFriend,
  onSendMessage,
  onDeleteMessage,
  onOpenUserContextMenu,
  onNotify,
  formatTime,
}) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [mediaDrawer, setMediaDrawer] = useState<'none' | 'memes' | 'sounds'>('none');
  const dmEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    dmEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, friend?.uid]);

  if (!friend) {
    return (
      <div className="relative flex-1 flex items-center justify-center p-6 bg-[#12111A] text-slate-100 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.09]"
        >
          <img
            src="/app-icon.png?v=2"
            alt=""
            className="h-[min(68vw,380px)] w-[min(68vw,380px)] rounded-3xl object-contain select-none"
          />
        </div>
        <div className="relative z-10 max-w-md text-center space-y-3 rounded-2xl border border-white/[0.06] bg-[#1B1928]/85 px-6 py-7 backdrop-blur-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#6B7BFF] to-[#A855F7] p-[2px] shadow-[0_6px_20px_rgba(123,97,255,0.35)]">
            <img
              src="/app-icon.png?v=2"
              alt="شعار ثابت شات"
              className="h-full w-full rounded-[14px] object-cover"
            />
          </div>
          <h2 className="font-display text-xl font-bold text-white">المحادثات الخاصة والأصدقاء</h2>
          <p className="text-sm text-slate-400 leading-relaxed">
            اختر صديقًا من القائمة الجانبية لبدء محادثة خاصة فورية، أو أضف أصدقاء جدد باستخدام الآي دي الرقمي (10 أرقام) أو رابط الملف الشخصي.
          </p>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || isFriendBlocked) return;
    setSending(true);
    setText('');
    try {
      await onSendMessage({ text: trimmed });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#12111A] text-slate-100">
      {/* Sub-header for DM friend actions (100% opaque surface) */}
      <div className="px-4 sm:px-6 py-2.5 border-b border-white/[0.06] bg-[#161420] flex items-center justify-between gap-3 shrink-0">
        <div
          onContextMenu={(e) => {
            e.preventDefault();
            onOpenUserContextMenu?.(
              { clientX: e.clientX, clientY: e.clientY },
              {
                uid: friend.uid,
                displayName: friend.displayName,
                photoURL: friend.photoURL,
                numericId: friend.numericId,
              }
            );
          }}
          className="flex items-center gap-2.5 min-w-0"
        >
          <div className="relative shrink-0">
            <Avatar src={friend.photoURL} name={friend.displayName} size="sm" />
            <span
              className={`absolute -bottom-0.5 -left-0.5 h-3 w-3 rounded-full ring-2 ring-[#161420] ${
                isOnline && !isFriendBlocked ? 'bg-[#38E8C6]' : 'bg-slate-500'
              }`}
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold truncate text-white flex items-center gap-1.5">
              <span className="truncate">{friend.displayName}</span>
              {isOnline && !isFriendBlocked && (
                <span className="text-[10px] font-semibold text-[#38E8C6] shrink-0">
                  · متصل الآن
                </span>
              )}
            </p>
            <p className="text-[11px] font-mono text-slate-400 truncate" dir="ltr">
              {friend.numericId ? `ID: ${friend.numericId}` : friend.uid}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onToggleMuteDm}
            title={isMutedDm ? 'إلغاء كتم إشعارات المحادثة' : 'كتم إشعارات المحادثة'}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
              isMutedDm
                ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
                : 'border-white/[0.08] bg-[#222030] text-slate-200 hover:bg-[#29273A]'
            }`}
          >
            {isMutedDm ? <BellOff className="h-3.5 w-3.5" /> : <BellRing className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{isMutedDm ? 'مكتوم' : 'كتم التنبيهات'}</span>
          </button>

          {isFriendBlocked ? (
            <button
              type="button"
              onClick={() => onUnblockFriend(friend.uid)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            >
              <span>إلغاء الحظر</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onBlockFriend(friend)}
              title="حظر الصديق"
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            >
              <Ban className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">حظر</span>
            </button>
          )}

          {!isFriendBlocked && (
            <button
              type="button"
              onClick={() => onCallFriend(friend)}
              title="بدء مكالمة خاصة (1 ضد 1)"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#38E8C6] px-3 py-1.5 text-xs font-bold text-[#111018] hover:brightness-105 transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>اتصال خاص</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onInviteFriend(friend)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_4px_14px_rgba(94,92,230,0.3)] hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>دعوة لسيرفر</span>
          </button>
        </div>
      </div>

      {/* Messages feed with centered logo watermark */}
      <div className="relative flex-1 min-h-0 flex flex-col bg-[#12111A] overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.09]"
        >
          <img
            src="/app-icon.png?v=2"
            alt=""
            className="h-[min(64vw,340px)] w-[min(64vw,340px)] rounded-3xl object-contain select-none"
          />
        </div>
        <div className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
        {isFriendBlocked ? (
          <div className="py-12 text-center space-y-3">
            <Ban className="h-8 w-8 mx-auto text-amber-400" />
            <p className="text-sm font-bold text-white">هذا الصديق محظور حاليًا</p>
            <p className="text-xs text-slate-400">
              يمكنك إلغاء الحظر من الزر بالأعلى أو من صفحة الإعدادات لمتابعة المحادثة.
            </p>
          </div>
        ) : loading ? (
          <div className="py-10 text-center text-sm text-slate-400">
            جارٍ تحميل المحادثة...
          </div>
        ) : messages.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            لا توجد رسائل بعد مع {friend.displayName}. اكتب أول رسالة الآن!
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === currentUid;
            return (
              <article
                key={msg.id}
                className="group flex items-start justify-between gap-3 rounded-xl px-2.5 py-2 -mx-2.5 hover:bg-[#1D1B2A]/80 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <Avatar src={msg.senderPhotoURL} name={msg.senderName} size="md" className="mt-0.5" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <span className="text-sm font-bold text-white">
                        {msg.senderName}
                      </span>
                      <span aria-hidden="true" className="text-white/20 text-xs">
                        ·
                      </span>
                      <time className="text-[11px] font-mono tabular-nums text-slate-400">
                        {formatTime(msg.createdAt)}
                      </time>
                    </div>
                    {msg.text && <RenderLinkedText text={msg.text} />}
                    <MessageAttachmentView
                      message={msg}
                      scope="dm"
                      dmId={friend.dmId}
                    />
                    {msg.memeUrl && (
                      <div className="max-w-xs rounded-xl overflow-hidden border border-white/[0.08] bg-[#1B1928]">
                        <img
                          src={msg.memeUrl}
                          alt={msg.memeTitle || 'ميم'}
                          className="w-full max-h-64 object-contain"
                        />
                        {msg.memeTitle && (
                          <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                            {msg.memeTitle}
                          </p>
                        )}
                      </div>
                    )}
                    {msg.soundUrl && (
                      <button
                        type="button"
                        onClick={() => playAudioDataUrl(msg.soundUrl!)}
                        className="inline-flex items-center gap-2 rounded-xl border border-[#38E8C6]/30 bg-[#38E8C6]/15 px-3 py-2 text-xs font-semibold text-[#38E8C6] hover:bg-[#38E8C6]/25 cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4 shrink-0" />
                        <span>{msg.soundTitle || 'مقطع صوتي'}</span>
                        {msg.soundDuration && (
                          <span className="font-mono text-[11px] opacity-80">
                            {msg.soundDuration.toFixed(1)}ث
                          </span>
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {isMine && (
                  <button
                    type="button"
                    title="حذف الرسالة"
                    aria-label="حذف الرسالة"
                    onClick={() => onDeleteMessage(msg.id)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-400 transition-all cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </article>
            );
          })
        )}
        <div ref={dmEndRef} />
        </div>
      </div>

      {/* Memes & Sounds Picker Drawer */}
      {!isFriendBlocked && mediaDrawer !== 'none' && (
        <div className="px-4 sm:px-6 py-3 border-t border-white/[0.06] bg-[#161420] max-h-56 overflow-y-auto shrink-0">
          {mediaDrawer === 'memes' ? (
            memes.length === 0 ? (
              <p className="text-xs text-slate-400">
                لا توجد ميمز في مكتبتك. أضفها من صفحة الإعدادات.
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {memes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={async () => {
                      setMediaDrawer('none');
                      await onSendMessage({
                        text: text.trim(),
                        memeUrl: m.imageDataUrl,
                        memeTitle: m.title,
                      });
                      setText('');
                    }}
                    className="rounded-xl overflow-hidden border border-white/[0.08] bg-[#1D1B2A] hover:border-[#7B61FF] transition-colors cursor-pointer text-right"
                  >
                    <img src={m.imageDataUrl} alt={m.title} className="w-full h-16 object-cover" />
                    <p className="px-1.5 py-1 text-[10px] font-semibold text-slate-200 truncate">{m.title}</p>
                  </button>
                ))}
              </div>
            )
          ) : sounds.length === 0 ? (
            <p className="text-xs text-slate-400">
              لا توجد مقاطع صوتية في مكتبتك. أضفها من صفحة الإعدادات (≤ 30 ثانية).
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {sounds.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={async () => {
                    setMediaDrawer('none');
                    await onSendMessage({
                      text: text.trim(),
                      soundUrl: s.audioDataUrl,
                      soundTitle: s.title,
                      soundDuration: s.durationSec,
                    });
                    setText('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#38E8C6]/30 bg-[#38E8C6]/15 px-3 py-1.5 text-xs font-semibold text-[#38E8C6] hover:bg-[#38E8C6]/25 cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>{s.title}</span>
                  <span className="font-mono text-[10px] opacity-80">{s.durationSec.toFixed(1)}ث</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Composer */}
      {!isFriendBlocked && (
        <form
          onSubmit={handleSubmit}
          className="px-4 sm:px-6 pb-4 pt-2 border-t border-white/[0.06] bg-[#161420] shrink-0"
        >
          <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-[#222030] px-3 py-2 focus-within:border-[#7B61FF] focus-within:ring-2 focus-within:ring-[#7B61FF]/40 transition-all">
            <label
              htmlFor={`dm-attach-${friend.dmId}`}
              title="إرسال صورة أو ملف (≤ 5 ميجا)"
              aria-label="إرسال صورة أو ملف"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-[#29273A] hover:text-white transition-colors cursor-pointer"
            >
              {uploadingFile ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#B3A4FF]" />
              ) : (
                <Paperclip className="h-4 w-4" />
              )}
              <input
                id={`dm-attach-${friend.dmId}`}
                type="file"
                disabled={uploadingFile}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setUploadingFile(true);
                  try {
                    const media = await prepareFileForChunkedUpload(file);
                    await onSendMessage({ text: text.trim(), attachment: media });
                    setText('');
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
              onClick={() => setMediaDrawer((d) => (d === 'memes' ? 'none' : 'memes'))}
              title="إرسال ميم"
              aria-label="إرسال ميم"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                mediaDrawer === 'memes'
                  ? 'bg-[#7B61FF] text-white'
                  : 'text-slate-300 hover:bg-[#29273A] hover:text-white'
              }`}
            >
              <Sparkles className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setMediaDrawer((d) => (d === 'sounds' ? 'none' : 'sounds'))}
              title="إرسال مقطع صوتي"
              aria-label="إرسال مقطع صوتي"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                mediaDrawer === 'sounds'
                  ? 'bg-[#38E8C6] text-[#111018]'
                  : 'text-slate-300 hover:bg-[#29273A] hover:text-white'
              }`}
            >
              <Music className="h-4 w-4" />
            </button>
            <HoldToRecordMicButton
              audioSettings={audioSettings}
              onRecorded={async (voiceNote) => {
                await onSendMessage({ text: '', voiceNote });
              }}
              onError={onNotify}
            />
            <textarea
              rows={1}
              maxLength={VALIDATION_LIMITS.MESSAGE_TEXT_MAX_LEN}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={`أرسل رسالة خاصة إلى ${friend.displayName}`}
              className="flex-1 resize-none bg-transparent text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none max-h-36 py-1.5 leading-relaxed"
            />
            <button
              type="submit"
              disabled={sending || !text.trim()}
              aria-label="إرسال الرسالة الخاصة"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] text-white shadow-[0_4px_14px_rgba(94,92,230,0.3)] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
            >
              <SendHorizontal className="h-4 w-4 rotate-180" />
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

const FriendSidebarRow: React.FC<{
  friend: UserFriend;
  isBlocked: boolean;
  isOnline: boolean;
  isSelected: boolean;
  unreadCount: number;
  lastMessageText?: string;
  onSelect: () => void;
  onCall: () => void;
  onInvite: () => void;
  onBlock: () => void;
  onRemove: () => void;
  onOpenMenu: (pos: { clientX: number; clientY: number }) => void;
}> = ({
  friend,
  isBlocked,
  isOnline,
  isSelected,
  unreadCount,
  lastMessageText,
  onSelect,
  onCall,
  onInvite,
  onBlock,
  onRemove,
  onOpenMenu,
}) => {
  const longPress = useLongPress(onOpenMenu);
  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenMenu({ clientX: e.clientX, clientY: e.clientY });
      }}
      {...longPress}
      className={`group flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 border transition-colors ${
        isSelected
          ? 'bg-[#7B61FF]/20 border-[#7B61FF]/35 text-white'
          : 'border-transparent hover:bg-[#1D1B2A] text-slate-200'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex-1 flex items-center gap-2.5 min-w-0 text-right cursor-pointer"
      >
        <div className="relative shrink-0">
          <Avatar src={friend.photoURL} name={friend.displayName} size="sm" />
          <span
            className={`absolute -bottom-0.5 -left-0.5 h-3 w-3 rounded-full ring-2 ring-[#161420] ${
              isOnline ? 'bg-[#38E8C6]' : 'bg-slate-500'
            }`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold truncate flex items-center gap-1">
            {isOnline && <span className="h-2 w-2 rounded-full bg-[#38E8C6] shrink-0" />}
            <span className="truncate">{friend.displayName}</span>
            {isBlocked && (
              <span className="text-[10px] font-semibold text-amber-400 shrink-0">(محظور)</span>
            )}
          </p>
          <p className="text-[11px] text-slate-400 truncate">
            {lastMessageText || 'محادثة خاصة'}
          </p>
        </div>
      </button>

      {unreadCount > 0 && (
        <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#7B61FF] px-1.5 text-[10px] font-bold text-white tabular-nums shrink-0">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}

      <div className="flex items-center gap-0.5 shrink-0 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
        {!isBlocked && (
          <button
            type="button"
            onClick={onCall}
            title="مكالمة خاصة (1 ضد 1)"
            aria-label={`اتصال خاص بـ ${friend.displayName}`}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#38E8C6] hover:bg-[#38E8C6]/15 cursor-pointer"
          >
            <Phone className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={onInvite}
          title="دعوة إلى سيرفر"
          aria-label={`دعوة ${friend.displayName} إلى سيرفر`}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-[#7B61FF]/20 hover:text-[#B3A4FF] cursor-pointer"
        >
          <UserPlus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onBlock}
          title="حظر الصديق"
          aria-label={`حظر ${friend.displayName}`}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-amber-500/15 hover:text-amber-400 cursor-pointer"
        >
          <Ban className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          title="إزالة الصديق"
          aria-label={`إزالة ${friend.displayName}`}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-400 cursor-pointer"
        >
          <UserMinus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
