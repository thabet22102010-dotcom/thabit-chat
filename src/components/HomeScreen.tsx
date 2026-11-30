import React, { useState } from 'react';
import {
  Ban,
  Check,
  Compass,
  Link2,
  Loader2,
  MessageSquare,
  Phone,
  Plus,
  RotateCcw,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { useLongPress } from './UserContextMenu';
import { toReadableArabicError } from '../lib/firebase';
import type { FriendRequest, UserFriend, UserMembership } from '../types/chat';

interface HomeScreenProps {
  displayName: string;
  memberships: UserMembership[];
  blockedServerIds: Set<string>;
  serverActiveCounts: Record<string, number>;
  friends: UserFriend[];
  onlineFriendUids: Set<string>;
  blockedUids: Set<string>;
  incomingRequests?: FriendRequest[];
  onAcceptFriendRequest?: (req: FriendRequest) => Promise<void>;
  onDeclineFriendRequest?: (requestId: string) => Promise<void>;
  onNotifyToast?: (msg: string) => void;
  onSelectServer: (serverId: string) => void;
  onRejoinKickedServer: (membership: UserMembership) => void;
  onBlockServer: (membership: UserMembership) => void;
  onOpenCreateServer: () => void;
  onOpenJoinInvite: () => void;
  onSelectFriendDm: (friend: UserFriend) => void;
  onCallFriend: (friend: UserFriend) => void;
  onOpenFriendsPage: () => void;
  onOpenUserContextMenu: (
    e: { clientX: number; clientY: number },
    target: { uid: string; displayName: string; photoURL: string; numericId?: string }
  ) => void;
}

const HomeServerCard: React.FC<{
  membership: UserMembership;
  activeCount: number;
  onClick: () => void;
  onContextBlock: () => void;
}> = ({ membership, activeCount, onClick, onContextBlock }) => {
  const longPress = useLongPress((pos) => {
    onContextBlock();
    void pos;
  });

  return (
    <div
      className="group relative shrink-0 w-24 sm:w-28"
      onContextMenu={(e) => {
        e.preventDefault();
        onContextBlock();
      }}
      {...longPress}
    >
      {/* Active connected users badge above the server icon */}
      {activeCount > 0 && !membership.kicked && (
        <span
          title={`${activeCount} متصل الآن في السيرفر`}
          className="absolute -top-1.5 right-1 z-10 inline-flex items-center gap-1 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[10px] font-bold text-white shadow ring-2 ring-slate-50 dark:ring-[#0D1119]"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
          <span className="tabular-nums">{activeCount}</span>
        </span>
      )}

      <button
        type="button"
        onClick={onClick}
        className={`w-full rounded-2xl border p-2.5 flex flex-col items-center gap-2 transition-all cursor-pointer ${
          membership.kicked
            ? 'border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/15'
            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] hover:border-indigo-500/60 shadow-sm'
        }`}
      >
        <div
          style={{ backgroundColor: membership.serverIconColor }}
          className="relative h-14 w-14 rounded-2xl overflow-hidden flex items-center justify-center text-xl font-bold text-white shadow-inner shrink-0"
        >
          {membership.coverImage ? (
            <img
              src={membership.coverImage}
              alt={membership.serverName}
              className="h-full w-full object-cover"
            />
          ) : (
            <span>{membership.serverName.charAt(0)}</span>
          )}
        </div>
        <span className="w-full text-center text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
          {membership.serverName}
        </span>
        {membership.kicked && (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
            <RotateCcw className="h-2.5 w-2.5" />
            <span>إعادة دخول</span>
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onContextBlock();
        }}
        title="حظر السيرفر"
        aria-label={`حظر سيرفر ${membership.serverName}`}
        className="hidden sm:flex absolute -top-1.5 left-1 z-10 h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-slate-200 opacity-0 group-hover:opacity-100 hover:bg-red-600 hover:text-white transition-opacity cursor-pointer"
      >
        <Ban className="h-2.5 w-2.5" />
      </button>
    </div>
  );
};

const HomeOnlineFriendChip: React.FC<{
  friend: UserFriend;
  isBlocked: boolean;
  onOpenDm: () => void;
  onCall: () => void;
  onOpenMenu: (pos: { clientX: number; clientY: number }) => void;
}> = ({ friend, isBlocked, onOpenDm, onCall, onOpenMenu }) => {
  const longPress = useLongPress((pos) => onOpenMenu(pos));

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenMenu({ clientX: e.clientX, clientY: e.clientY });
      }}
      {...longPress}
      className="shrink-0 w-36 rounded-2xl border border-emerald-500/30 bg-white dark:bg-[#141923] p-3 flex flex-col gap-2.5 shadow-sm"
    >
      <button
        type="button"
        onClick={onOpenDm}
        className="flex items-center gap-2.5 min-w-0 text-right cursor-pointer"
      >
        <div className="relative shrink-0">
          <Avatar src={friend.photoURL} name={friend.displayName} size="md" />
          <span
            title="متصل الآن"
            className="absolute -bottom-0.5 -left-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#141923]"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {friend.displayName}
            </p>
          </div>
          <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
            {isBlocked ? 'محظور' : 'متصل الآن'}
          </p>
        </div>
      </button>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenDm}
          className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
        >
          <MessageSquare className="h-3 w-3" />
          <span>مراسلة</span>
        </button>
        {!isBlocked && (
          <button
            type="button"
            onClick={onCall}
            title="اتصال مباشر"
            aria-label={`اتصال بـ ${friend.displayName}`}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 transition-colors cursor-pointer"
          >
            <Phone className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

const HomeOfflineFriendTile: React.FC<{
  friend: UserFriend;
  isBlocked: boolean;
  onOpenDm: () => void;
  onCall: () => void;
  onOpenMenu: (pos: { clientX: number; clientY: number }) => void;
}> = ({ friend, isBlocked, onOpenDm, onCall, onOpenMenu }) => {
  const longPress = useLongPress((pos) => onOpenMenu(pos));

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenMenu({ clientX: e.clientX, clientY: e.clientY });
      }}
      {...longPress}
      className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#141923] p-3 flex flex-col justify-between gap-3 hover:border-indigo-500/40 transition-colors"
    >
      <button
        type="button"
        onClick={onOpenDm}
        className="flex items-center gap-2.5 min-w-0 text-right cursor-pointer"
      >
        <div className="relative shrink-0">
          <Avatar src={friend.photoURL} name={friend.displayName} size="md" />
          <span
            title="غير متصل"
            className="absolute -bottom-0.5 -left-0.5 h-3 w-3 rounded-full bg-slate-400 dark:bg-slate-500 ring-2 ring-white dark:ring-[#141923]"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
            {friend.displayName}
          </p>
          <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 truncate" dir="ltr">
            {friend.numericId ? `ID: ${friend.numericId}` : 'غير متصل'}
          </p>
        </div>
      </button>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenDm}
          className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
        >
          <MessageSquare className="h-3 w-3" />
          <span>{isBlocked ? 'محظور' : 'دردشة'}</span>
        </button>
        {!isBlocked && (
          <button
            type="button"
            onClick={onCall}
            title="اتصال مباشر"
            aria-label={`اتصال بـ ${friend.displayName}`}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
          >
            <Phone className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  displayName,
  memberships,
  blockedServerIds,
  serverActiveCounts,
  friends,
  onlineFriendUids,
  blockedUids,
  incomingRequests = [],
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onNotifyToast,
  onSelectServer,
  onRejoinKickedServer,
  onBlockServer,
  onOpenCreateServer,
  onOpenJoinInvite,
  onSelectFriendDm,
  onCallFriend,
  onOpenFriendsPage,
  onOpenUserContextMenu,
}) => {
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const visibleServers = memberships.filter((m) => !blockedServerIds.has(m.serverId));
  const visibleIncoming = incomingRequests.filter((r) => !blockedUids.has(r.fromUid));
  const onlineFriends = friends.filter((f) => onlineFriendUids.has(f.uid) && !blockedUids.has(f.uid));
  const offlineFriends = friends.filter(
    (f) => !onlineFriendUids.has(f.uid) || blockedUids.has(f.uid)
  );

  return (
    <div className="relative flex-1 flex flex-col min-h-0 bg-slate-50 dark:bg-[#0D1119] text-slate-900 dark:text-slate-100 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden opacity-[0.06] dark:opacity-[0.11]"
      >
        <img
          src="/app-icon.png?v=2"
          alt=""
          className="h-[min(72vw,420px)] w-[min(72vw,420px)] rounded-3xl object-contain select-none"
        />
      </div>

      <div className="relative z-10 flex-1 overflow-y-auto">
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 flex-1 flex flex-col gap-5">
        {/* Welcome Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/app-icon.png?v=2"
              alt="شعار ثابت شات"
              className="h-11 w-11 rounded-2xl object-cover shadow-sm shrink-0"
            />
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate">
                أهلًا {displayName}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                اختر سيرفرًا من الأعلى أو تواصل مباشرة مع أصدقائك.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenJoinInvite}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5 text-indigo-500" />
              <span>دعوة سيرفر</span>
            </button>
            <button
              type="button"
              onClick={onOpenCreateServer}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>إنشاء سيرفر</span>
            </button>
          </div>
        </div>

        {/* Incoming Friend Requests Alert Banner (always visible immediately on Home) */}
        {visibleIncoming.length > 0 && (
          <section
            aria-label="طلبات الصداقة الواردة"
            className="rounded-2xl border border-indigo-500/35 bg-indigo-500/10 dark:bg-indigo-500/15 p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                <UserPlus className="h-4 w-4 shrink-0" />
                <span>طلبات صداقة واردة ({visibleIncoming.length})</span>
              </div>
              <button
                type="button"
                onClick={onOpenFriendsPage}
                className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                فتح صفحة الطلبات
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {visibleIncoming.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={req.fromPhotoURL} name={req.fromName} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{req.fromName}</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400">
                        أرسل لك طلب صداقة
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onAcceptFriendRequest && (
                      <button
                        type="button"
                        disabled={busyReqId === req.id}
                        onClick={async () => {
                          setBusyReqId(req.id);
                          try {
                            await onAcceptFriendRequest(req);
                          } catch (err) {
                            onNotifyToast?.(
                              toReadableArabicError(err, 'تعذّر قبول طلب الصداقة.')
                            );
                          } finally {
                            setBusyReqId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        {busyReqId === req.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Check className="h-3 w-3" />
                        )}
                        <span>قبول</span>
                      </button>
                    )}
                    {onDeclineFriendRequest && (
                      <button
                        type="button"
                        disabled={busyReqId === req.id}
                        onClick={async () => {
                          setBusyReqId(req.id);
                          try {
                            await onDeclineFriendRequest(req.id);
                          } catch (err) {
                            onNotifyToast?.(
                              toReadableArabicError(err, 'تعذّر رفض طلب الصداقة.')
                            );
                          } finally {
                            setBusyReqId(null);
                          }
                        }}
                        aria-label={`رفض طلب ${req.fromName}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-500/15 text-red-500 hover:bg-red-500 hover:text-white disabled:opacity-50 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 1. Top Horizontal Row: Joined Servers with Cover Image & Active Badge */}
        <section aria-label="السيرفرات المنضم إليها" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Compass className="h-3.5 w-3.5 text-indigo-500" />
              <span>سيرفراتك ({visibleServers.length})</span>
            </h2>
          </div>

          {visibleServers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#141923] p-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                لم تنضم إلى أي سيرفر بعد. أنشئ سيرفرًا جديدًا أو انضم عبر رابط دعوة.
              </p>
              <button
                type="button"
                onClick={onOpenCreateServer}
                className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
              >
                + إنشاء سيرفر
              </button>
            </div>
          ) : (
            <div className="flex items-stretch gap-3 overflow-x-auto pb-2 pt-2">
              {visibleServers.map((m) => (
                <HomeServerCard
                  key={m.serverId}
                  membership={m}
                  activeCount={serverActiveCounts[m.serverId] || 0}
                  onClick={() => {
                    if (m.kicked) {
                      onRejoinKickedServer(m);
                    } else {
                      onSelectServer(m.serverId);
                    }
                  }}
                  onContextBlock={() => onBlockServer(m)}
                />
              ))}
            </div>
          )}
        </section>

        {/* 2. Second Horizontal Row: Online Friends ONLY (with green dot) */}
        <section aria-label="الأصدقاء المتصلون الآن" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              <span>الأصدقاء المتصلون الآن ({onlineFriends.length})</span>
            </h2>
            <button
              type="button"
              onClick={onOpenFriendsPage}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
            >
              إدارة الأصدقاء والطلبات
            </button>
          </div>

          {onlineFriends.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#141923] px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
              لا يوجد أصدقاء متصلون الآن حاليًا.
            </div>
          ) : (
            <div className="flex items-stretch gap-3 overflow-x-auto pb-2">
              {onlineFriends.map((friend) => (
                <HomeOnlineFriendChip
                  key={friend.uid}
                  friend={friend}
                  isBlocked={blockedUids.has(friend.uid)}
                  onOpenDm={() => onSelectFriendDm(friend)}
                  onCall={() => onCallFriend(friend)}
                  onOpenMenu={(pos) =>
                    onOpenUserContextMenu(pos, {
                      uid: friend.uid,
                      displayName: friend.displayName,
                      photoURL: friend.photoURL,
                      numericId: friend.numericId,
                    })
                  }
                />
              ))}
            </div>
          )}
        </section>

        {/* 3. From Mid-Screen Downward: Offline Friends arranged horizontally tile-by-tile */}
        <section aria-label="الأصدقاء غير المتصلين" className="flex-1 flex flex-col gap-3 pt-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              <span>الأصدقاء غير المتصلين ({offlineFriends.length})</span>
            </h2>
          </div>

          {friends.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#141923] p-6 text-center space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                لم تضف أي أصدقاء بعد. أضف أصدقاءك باستخدام الآي دي الرقمي (10 أرقام).
              </p>
              <button
                type="button"
                onClick={onOpenFriendsPage}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
              >
                <Users className="h-3.5 w-3.5" />
                <span>إضافة أصدقاء الآن</span>
              </button>
            </div>
          ) : offlineFriends.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-white dark:bg-[#141923] p-5 text-center text-xs text-slate-500 dark:text-slate-400">
              جميع أصدقائك متصلون الآن!
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {offlineFriends.map((friend) => (
                <HomeOfflineFriendTile
                  key={friend.uid}
                  friend={friend}
                  isBlocked={blockedUids.has(friend.uid)}
                  onOpenDm={() => onSelectFriendDm(friend)}
                  onCall={() => onCallFriend(friend)}
                  onOpenMenu={(pos) =>
                    onOpenUserContextMenu(pos, {
                      uid: friend.uid,
                      displayName: friend.displayName,
                      photoURL: friend.photoURL,
                      numericId: friend.numericId,
                    })
                  }
                />
              ))}
            </div>
          )}
        </section>
      </div>
      </div>
    </div>
  );
};
