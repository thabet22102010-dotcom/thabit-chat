import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Compass,
  Copy,
  Crown,
  Gamepad2,
  Home,
  Link2,
  Loader2,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquare,
  MoreHorizontal,
  MoreVertical,
  Phone,
  PhoneCall,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Share2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import heroSquadImg from '../assets/images/hero_tactical_squad_1796064498236.jpg';
import promoFoxImg from '../assets/images/promo_team_fox_1796064498402.jpg';
import cardCelestialImg from '../assets/images/game_card_celestial_1796064498457.jpg';
import cardNeonAgentImg from '../assets/images/game_card_neon_agent_1796064498055.jpg';
import cardArenaDuelImg from '../assets/images/game_card_arena_duel_1796064501086.jpg';
import cardRealmCraftImg from '../assets/images/game_card_realm_craft_1796064500664.jpg';
import { Avatar } from './Avatar';
import { useLongPress } from './UserContextMenu';
import { toReadableArabicError } from '../lib/firebase';
import {
  computeAppActivityStats,
  FIXED_APP_NAME,
  type DirectMessageThread,
  type FriendRequest,
  type UserFriend,
  type UserMembership,
  type UserPresence,
  type UserProfile,
} from '../types/chat';

export interface HomePartyMember {
  uid: string;
  displayName: string;
  photoURL: string;
  isCreator?: boolean;
  isOnline?: boolean;
  activeMinutes?: number;
}

interface HomeScreenProps {
  currentUid: string;
  displayName: string;
  photoURL: string;
  userProfile: UserProfile | null;
  myPresence?: UserPresence | null;
  friendPresenceMap: Record<string, UserPresence>;
  memberships: UserMembership[];
  blockedServerIds: Set<string>;
  serverActiveCounts: Record<string, number>;
  friends: UserFriend[];
  onlineFriendUids: Set<string>;
  blockedUids: Set<string>;
  dmThreads: Record<string, DirectMessageThread>;
  incomingRequests?: FriendRequest[];
  unreadNotifCount?: number;
  unreadFriendsCount?: number;
  activePartyCallId?: string | null;
  activePartyMembers?: HomePartyMember[];
  onAcceptFriendRequest?: (req: FriendRequest) => Promise<void>;
  onDeclineFriendRequest?: (requestId: string) => Promise<void>;
  onSendFriendRequest?: (targetInput: string) => Promise<void>;
  onNotifyToast?: (msg: string) => void;
  onSelectServer: (serverId: string) => void;
  onRejoinKickedServer: (membership: UserMembership) => void;
  onBlockServer: (membership: UserMembership) => void;
  onOpenCreateServer: () => void;
  onOpenJoinInvite: () => void;
  onSelectFriendDm: (friend: UserFriend) => void;
  onCallFriend: (friend: UserFriend) => void;
  onOpenFriendsPage: () => void;
  onOpenServersPage: () => void;
  onOpenSettingsPage: () => void;
  onOpenNotificationsModal: () => void;
  onOpenMobileNav: () => void;
  onLeaveActiveParty?: () => Promise<void> | void;
  onOpenUserContextMenu: (
    e: { clientX: number; clientY: number },
    target: { uid: string; displayName: string; photoURL: string; numericId?: string }
  ) => void;
}

const SERVER_CARD_ARTWORKS = [
  cardCelestialImg,
  cardNeonAgentImg,
  cardArenaDuelImg,
  cardRealmCraftImg,
  heroSquadImg,
];

const CircularProgressRing: React.FC<{
  value: number;
  percent: number;
  size?: number;
  strokeWidth?: number;
  title?: string;
}> = ({ value, percent, size = 38, strokeWidth = 2.75, title }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      title={title}
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="#2E2B42"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="#8B68FF"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
        />
      </svg>
      <span className="absolute text-[11px] font-bold text-white tabular-nums">{value}</span>
    </div>
  );
};

const AvatarProgressRing: React.FC<{
  src: string;
  name: string;
  percent: number;
}> = ({ src, name, percent }) => {
  const size = 66;
  const strokeWidth = 3;
  const clamped = Math.max(4, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90">
        <defs>
          <linearGradient id="profileRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#6E78FF" />
            <stop offset="100%" stopColor="#A855F7" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="#2A273D"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="url(#profileRingGrad)"
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
        />
      </svg>
      <Avatar src={src} name={name} size="lg" className="!h-[54px] !w-[54px]" />
    </div>
  );
};

const FriendLevelCard: React.FC<{
  friend: UserFriend;
  isOnline: boolean;
  isBlocked: boolean;
  activeMinutes: number;
  onOpenDm: () => void;
  onCall: () => void;
  onOpenMenu: (pos: { clientX: number; clientY: number }) => void;
}> = ({ friend, isOnline, isBlocked, activeMinutes, onOpenDm, onCall, onOpenMenu }) => {
  const longPress = useLongPress((pos) => onOpenMenu(pos));
  const stats = computeAppActivityStats(activeMinutes);
  const subtitle = isBlocked
    ? 'محظور'
    : stats.totalHours > 0
    ? `${stats.rankTitle} · ${stats.totalHours} س`
    : stats.totalMinutes > 0
    ? `${stats.rankTitle} · ${stats.totalMinutes} د`
    : isOnline
    ? 'متصل الآن'
    : 'غير متصل';

  return (
    <div
      onClick={onOpenDm}
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenMenu({ clientX: e.clientX, clientY: e.clientY });
      }}
      {...longPress}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenDm();
        }
      }}
      className="group rounded-2xl bg-[#1D1B2A] hover:bg-[#242134] border border-white/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <Avatar src={friend.photoURL} name={friend.displayName} size="md" className="!h-10 !w-10 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-bold text-white truncate">{friend.displayName}</span>
            {isOnline && !isBlocked && (
              <span
                title="متصل الآن"
                className="h-2 w-2 rounded-full bg-[#38E8C6] shrink-0"
              />
            )}
          </div>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">{subtitle}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {!isBlocked && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCall();
            }}
            title={`اتصال مباشر بـ ${friend.displayName}`}
            aria-label={`اتصال بـ ${friend.displayName}`}
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.05] text-slate-300 opacity-0 group-hover:opacity-100 hover:bg-[#38E8C6] hover:text-[#111018] transition-all cursor-pointer"
          >
            <Phone className="h-3.5 w-3.5" />
          </button>
        )}
        <CircularProgressRing
          value={stats.progressOutOf100}
          percent={stats.ringPercent}
          title={`المستوى ${stats.tierLevel} · ${stats.progressOutOf100}/100 ساعة (${stats.totalHours} ساعة إجمالًا)`}
        />
      </div>
    </div>
  );
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  currentUid,
  displayName,
  photoURL,
  userProfile,
  myPresence,
  friendPresenceMap,
  memberships,
  blockedServerIds,
  serverActiveCounts,
  friends,
  onlineFriendUids,
  blockedUids,
  dmThreads,
  incomingRequests = [],
  unreadNotifCount = 0,
  unreadFriendsCount = 0,
  activePartyCallId,
  activePartyMembers = [],
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onSendFriendRequest,
  onNotifyToast,
  onSelectServer,
  onRejoinKickedServer,
  onBlockServer,
  onOpenCreateServer,
  onOpenJoinInvite,
  onSelectFriendDm,
  onCallFriend,
  onOpenFriendsPage,
  onOpenServersPage,
  onOpenSettingsPage,
  onOpenNotificationsModal,
  onOpenMobileNav,
  onLeaveActiveParty,
  onOpenUserContextMenu,
}) => {
  const [heroSlide, setHeroSlide] = useState(0);
  const [friendFilter, setFriendFilter] = useState<'online' | 'all'>('online');
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const [showAddFriendModal, setShowAddFriendModal] = useState(false);
  const [friendIdInput, setFriendIdInput] = useState('');
  const [sendingFriendReq, setSendingFriendReq] = useState(false);
  const [addFriendError, setAddFriendError] = useState<string | null>(null);
  const [showAllFriendsModal, setShowAllFriendsModal] = useState(false);
  const [allFriendsQuery, setAllFriendsQuery] = useState('');
  const [showMessageSearch, setShowMessageSearch] = useState(false);
  const [messageSearchQuery, setMessageSearchQuery] = useState('');
  const [showMobileRightDrawer, setShowMobileRightDrawer] = useState(false);

  const onlineSectionRef = useRef<HTMLElement | null>(null);
  const serversSectionRef = useRef<HTMLElement | null>(null);

  const visibleServers = useMemo(
    () => memberships.filter((m) => !blockedServerIds.has(m.serverId)),
    [memberships, blockedServerIds]
  );

  const visibleIncoming = useMemo(
    () => incomingRequests.filter((r) => !blockedUids.has(r.fromUid)),
    [incomingRequests, blockedUids]
  );

  const nonBlockedFriends = useMemo(
    () => friends.filter((f) => !blockedUids.has(f.uid)),
    [friends, blockedUids]
  );

  const onlineFriends = useMemo(
    () =>
      nonBlockedFriends
        .filter((f) => onlineFriendUids.has(f.uid))
        .sort(
          (a, b) =>
            (friendPresenceMap[b.uid]?.activeMinutes || 0) -
            (friendPresenceMap[a.uid]?.activeMinutes || 0)
        ),
    [nonBlockedFriends, onlineFriendUids, friendPresenceMap]
  );

  const sortedAllFriends = useMemo(
    () =>
      [...nonBlockedFriends].sort((a, b) => {
        const aOn = onlineFriendUids.has(a.uid) ? 1 : 0;
        const bOn = onlineFriendUids.has(b.uid) ? 1 : 0;
        if (aOn !== bOn) return bOn - aOn;
        return (
          (friendPresenceMap[b.uid]?.activeMinutes || 0) -
          (friendPresenceMap[a.uid]?.activeMinutes || 0)
        );
      }),
    [nonBlockedFriends, onlineFriendUids, friendPresenceMap]
  );

  const displayedFriendCards = useMemo(() => {
    const base = friendFilter === 'online' ? onlineFriends : sortedAllFriends;
    return base.slice(0, 5);
  }, [friendFilter, onlineFriends, sortedAllFriends]);

  const filteredModalFriends = useMemo(() => {
    const q = allFriendsQuery.trim().toLowerCase();
    if (!q) return sortedAllFriends;
    return sortedAllFriends.filter(
      (f) =>
        f.displayName.toLowerCase().includes(q) ||
        (f.numericId || '').includes(q)
    );
  }, [sortedAllFriends, allFriendsQuery]);

  const filteredMessageFriends = useMemo(() => {
    const q = messageSearchQuery.trim().toLowerCase();
    const sorted = [...nonBlockedFriends].sort((a, b) => {
      const aTime = dmThreads[a.dmId]?.updatedAt?.toMillis?.() ?? 0;
      const bTime = dmThreads[b.dmId]?.updatedAt?.toMillis?.() ?? 0;
      if (aTime !== bTime) return bTime - aTime;
      return (onlineFriendUids.has(b.uid) ? 1 : 0) - (onlineFriendUids.has(a.uid) ? 1 : 0);
    });
    if (!q) return sorted;
    return sorted.filter((f) => f.displayName.toLowerCase().includes(q));
  }, [nonBlockedFriends, dmThreads, onlineFriendUids, messageSearchQuery]);

  const myActivity = computeAppActivityStats(myPresence?.activeMinutes || 0);

  const partyDisplayList: HomePartyMember[] = useMemo(() => {
    if (activePartyMembers.length > 0) return activePartyMembers;
    const selfMember: HomePartyMember = {
      uid: currentUid,
      displayName,
      photoURL,
      isCreator: true,
      isOnline: true,
      activeMinutes: myPresence?.activeMinutes || 0,
    };
    const topOnline: HomePartyMember[] = onlineFriends.slice(0, 2).map((f) => ({
      uid: f.uid,
      displayName: f.displayName,
      photoURL: f.photoURL,
      isOnline: true,
      activeMinutes: friendPresenceMap[f.uid]?.activeMinutes || 0,
    }));
    return [selfMember, ...topOnline];
  }, [
    activePartyMembers,
    currentUid,
    displayName,
    photoURL,
    myPresence?.activeMinutes,
    onlineFriends,
    friendPresenceMap,
  ]);

  const partyCode = activePartyCallId
    ? activePartyCallId.slice(-6)
    : userProfile?.numericId
    ? userProfile.numericId
    : currentUid.slice(0, 6);

  const handleCopyCodeOrInvite = () => {
    const textToCopy = activePartyCallId
      ? `${window.location.origin}/?call=${encodeURIComponent(activePartyCallId)}`
      : userProfile?.numericId || currentUid;
    navigator.clipboard
      ?.writeText(textToCopy)
      .then(() => {
        onNotifyToast?.(
          activePartyCallId ? 'تم نسخ رابط المكالمة السريع' : `تم نسخ الآي دي: ${textToCopy}`
        );
      })
      .catch(() => {});
  };

  const handleSubmitAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSendFriendRequest) return;
    const trimmed = friendIdInput.trim();
    if (!trimmed) {
      setAddFriendError('أدخل الآي دي الرقمي (10 أرقام) أو رابط الحساب.');
      return;
    }
    setSendingFriendReq(true);
    setAddFriendError(null);
    try {
      await onSendFriendRequest(trimmed);
      setFriendIdInput('');
      setShowAddFriendModal(false);
      onNotifyToast?.('تم إرسال طلب الصداقة بنجاح!');
    } catch (err) {
      setAddFriendError(toReadableArabicError(err, 'تعذّر إرسال طلب الصداقة.'));
    } finally {
      setSendingFriendReq(false);
    }
  };

  const heroSlides = [
    {
      kicker: FIXED_APP_NAME,
      title: `${FIXED_APP_NAME} : ساحة التواصل والأصدقاء`,
      body: 'تواصل بالصوت والفيديو وبث الشاشة مع أصدقائك أو انضم إلى سيرفراتك المفضلة بجودة عالية.',
      ctaLabel: onlineFriends[0] ? `اتصال سريع مع ${onlineFriends[0].displayName}` : 'إنشاء سيرفر جديد',
      onCta: () => {
        if (onlineFriends[0]) {
          onCallFriend(onlineFriends[0]);
        } else {
          onOpenCreateServer();
        }
      },
    },
    {
      kicker: visibleServers[0] ? 'أحدث سيرفراتك' : 'مجتمعاتك الخاصة',
      title: visibleServers[0] ? visibleServers[0].serverName : 'أنشئ سيرفرك الخاص الآن',
      body: visibleServers[0]
        ? 'ادخل مباشرة إلى قنواتك النصية والصوتية وتابع نشاط الأعضاء المتصلين الآن في السيرفر.'
        : 'ادعُ أصدقاءك إلى سيرفر متكامل يضم القنوات الصوتية والدردشة وبوت الموسيقى.',
      ctaLabel: visibleServers[0] ? 'دخول السيرفر' : 'إنشاء سيرفر',
      onCta: () => {
        if (visibleServers[0]) {
          onSelectServer(visibleServers[0].serverId);
        } else {
          onOpenCreateServer();
        }
      },
    },
    {
      kicker: 'تقدّم الساعات والمستويات',
      title: `المستوى ${myActivity.tierLevel} · ${myActivity.progressOutOf100}/100 ساعة`,
      body: 'كل ساعة تقضيها متصلاً في التطبيق ترفع عدادك نحو المئة لتطوير رتبتك بين أصدقائك.',
      ctaLabel: 'استعراض الأصدقاء',
      onCta: () => setShowAllFriendsModal(true),
    },
  ];
  const currentHero = heroSlides[heroSlide] || heroSlides[0];

  const RightSidebarContent = (
    <div className="flex flex-col h-full bg-[#161420] text-slate-100">
      {/* Top Half: Party / Active Call */}
      <div className="p-4 border-b border-white/[0.06] space-y-3.5 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div dir="rtl" className="text-right min-w-0">
            <h2 className="text-[15px] font-bold text-white leading-tight">الفريق والمكالمة</h2>
            <p className="text-[11px] text-slate-400 mt-0.5 truncate">
              {activePartyCallId
                ? `${partyDisplayList.length} في المكالمة · متصل`
                : `${onlineFriends.length} أصدقاء جاهزون · ${FIXED_APP_NAME}`}
            </p>
          </div>
          {activePartyCallId ? (
            <button
              type="button"
              onClick={() => onLeaveActiveParty?.()}
              title="مغادرة المكالمة"
              aria-label="مغادرة المكالمة"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-400 transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenSettingsPage}
              title="الإعدادات"
              aria-label="الإعدادات"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <Settings className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Invite Code / Quick Actions Bar */}
        <div className="flex items-center gap-2">
          <div className="flex-1 min-w-0 flex items-center justify-between gap-2 rounded-xl bg-[#222030] border border-white/[0.06] px-3 py-1.5">
            <span className="text-xs font-mono font-semibold text-slate-200 truncate" dir="ltr">
              {partyCode}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleCopyCodeOrInvite}
                title="نسخ المعرّف أو الرابط"
                aria-label="نسخ المعرّف أو الرابط"
                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleCopyCodeOrInvite}
                title="مشاركة"
                aria-label="مشاركة"
                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onlineFriends[0]) {
                onCallFriend(onlineFriends[0]);
              } else {
                setShowAddFriendModal(true);
              }
            }}
            title="بدء مكالمة سريعة"
            aria-label="بدء مكالمة سريعة"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <Gamepad2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenSettingsPage}
            title="إعدادات الصوت"
            aria-label="إعدادات الصوت"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>

        {/* Party Members List */}
        <div className="space-y-2">
          {partyDisplayList.map((member) => {
            const memberStats = computeAppActivityStats(member.activeMinutes || 0);
            const friendObj = friends.find((f) => f.uid === member.uid);
            return (
              <div
                key={member.uid}
                className="flex items-center justify-between gap-2 rounded-xl px-1.5 py-1 hover:bg-white/[0.04] transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Avatar src={member.photoURL} name={member.displayName} size="sm" className="!h-9 !w-9 shrink-0" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-white truncate">{member.displayName}</span>
                      {member.isOnline && (
                        <span className="h-2 w-2 rounded-full bg-[#38E8C6] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      {memberStats.rankTitle} · {memberStats.progressOutOf100}/100
                    </p>
                  </div>
                </div>

                {member.isCreator ? (
                  <Crown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                ) : friendObj ? (
                  <button
                    type="button"
                    onClick={() => onCallFriend(friendObj)}
                    title={`اتصال بـ ${member.displayName}`}
                    aria-label={`اتصال بـ ${member.displayName}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-[#38E8C6] transition-colors cursor-pointer"
                  >
                    <MoreVertical className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            );
          })}

          {partyDisplayList.length < 3 && (
            <button
              type="button"
              onClick={() => setShowAddFriendModal(true)}
              className="w-full flex items-center gap-2.5 rounded-xl px-1.5 py-1 text-left hover:bg-white/[0.04] transition-colors cursor-pointer"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#222030] text-slate-400">
                <Compass className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-300 truncate">بانتظار الأصدقاء...</p>
                <p className="text-[11px] text-slate-500 truncate">أضف صديقًا للانضمام إليك</p>
              </div>
            </button>
          )}
        </div>

        {/* Find a new mate button */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setShowAddFriendModal(true)}
            className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-[#29273A] hover:bg-[#333048] border border-white/[0.06] py-2.5 px-3 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5 text-slate-200" />
            <span>البحث عن صديق جديد</span>
          </button>
          <button
            type="button"
            onClick={onOpenJoinInvite}
            title="الانضمام عبر رابط دعوة"
            aria-label="الانضمام عبر رابط دعوة"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#29273A] hover:bg-[#333048] border border-white/[0.06] text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <Link2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Half: Messages */}
      <div className="flex-1 min-h-0 flex flex-col p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5">
            <h2 className="text-[15px] font-bold text-white">الرسائل</h2>
            <button
              type="button"
              onClick={onOpenFriendsPage}
              className="text-[11px] font-semibold text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              عرض الكل
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setShowMessageSearch((v) => !v);
              setMessageSearchQuery('');
            }}
            aria-label="بحث في الرسائل"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" />
          </button>
        </div>

        {showMessageSearch && (
          <div className="shrink-0">
            <input
              type="text"
              value={messageSearchQuery}
              onChange={(e) => setMessageSearchQuery(e.target.value)}
              placeholder="ابحث عن صديق..."
              dir="rtl"
              className="w-full rounded-xl bg-[#222030] border border-white/10 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#7B61FF]"
            />
          </div>
        )}

        <div className="flex-1 overflow-y-auto space-y-1.5 pr-0.5">
          {filteredMessageFriends.length === 0 ? (
            <div className="rounded-xl bg-[#1D1B2A] border border-white/[0.05] p-4 text-center space-y-2">
              <p className="text-xs text-slate-400">
                {nonBlockedFriends.length === 0
                  ? 'لا توجد رسائل خاصة بعد.'
                  : 'لم يتم العثور على صديق مطابق.'}
              </p>
              {nonBlockedFriends.length === 0 && (
                <button
                  type="button"
                  onClick={() => setShowAddFriendModal(true)}
                  className="text-[11px] font-bold text-[#8B68FF] hover:underline cursor-pointer"
                >
                  + أضف صديقًا بالآي دي
                </button>
              )}
            </div>
          ) : (
            filteredMessageFriends.map((friend) => {
              const isOnline = onlineFriendUids.has(friend.uid);
              const lastMsg = dmThreads[friend.dmId]?.lastMessageText;
              const stats = computeAppActivityStats(friendPresenceMap[friend.uid]?.activeMinutes || 0);

              return (
                <div
                  key={friend.uid}
                  onClick={() => {
                    setShowMobileRightDrawer(false);
                    onSelectFriendDm(friend);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectFriendDm(friend);
                    }
                  }}
                  className="group flex items-center justify-between gap-2.5 rounded-xl px-2 py-1.5 hover:bg-white/[0.05] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <Avatar
                      src={friend.photoURL}
                      name={friend.displayName}
                      size="sm"
                      className="!h-9 !w-9 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white truncate">
                          {friend.displayName}
                        </span>
                        {isOnline && (
                          <span className="h-2 w-2 rounded-full bg-[#38E8C6] shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {lastMsg || `${stats.rankTitle} · ${stats.progressOutOf100}/100`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCallFriend(friend);
                    }}
                    title={`اتصال مباشر بـ ${friend.displayName}`}
                    aria-label={`اتصال بـ ${friend.displayName}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 group-hover:text-slate-200 hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div
      dir="ltr"
      className="relative flex-1 flex h-full w-full min-h-0 bg-[#12111A] text-slate-100 overflow-hidden select-none sm:select-auto"
    >
      {/* 1. LEFT SIDEBAR (Matches reference Menu -> Home/Games/Social/General -> Bottom Avatar Ring) */}
      <aside
        aria-label="القائمة الرئيسية"
        className="hidden lg:flex w-[212px] shrink-0 flex-col justify-between bg-[#161420] border-r border-white/[0.05] py-5"
      >
        <div className="space-y-7">
          {/* App Emblem */}
          <div className="px-6 flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onlineSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="flex items-center gap-2.5 group cursor-pointer"
            >
              <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#6B7BFF] to-[#A855F7] p-[2px] shadow-[0_6px_18px_rgba(123,97,255,0.35)] overflow-hidden">
                <img
                  src="/app-icon.png?v=2"
                  alt={FIXED_APP_NAME}
                  className="h-full w-full rounded-[10px] object-cover"
                />
              </div>
              <span className="font-display text-sm font-bold text-white tracking-tight">
                {FIXED_APP_NAME}
              </span>
            </button>
          </div>

          {/* Nav Groups */}
          <nav className="space-y-6">
            <div className="space-y-2">
              <p className="px-6 text-[11px] font-medium text-slate-500">القائمة</p>
              <button
                type="button"
                onClick={() => onlineSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="relative w-full px-6 py-1.5 flex items-center gap-2.5 text-[13px] font-bold text-white cursor-pointer"
              >
                <span className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full bg-[#7B61FF]" />
                <Home className="h-4 w-4 text-[#8B68FF]" />
                <span>الرئيسية</span>
              </button>
              <button
                type="button"
                onClick={onOpenServersPage}
                className="w-full px-6 py-1.5 flex items-center gap-2.5 text-[13px] font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <Compass className="h-4 w-4" />
                <span>السيرفرات</span>
              </button>
            </div>

            <div className="space-y-2">
              <p className="px-6 text-[11px] font-medium text-slate-500">التواصل</p>
              <button
                type="button"
                onClick={onOpenFriendsPage}
                className="w-full px-6 py-1.5 flex items-center justify-between text-[13px] font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <MessageSquare className="h-4 w-4" />
                  <span>الرسائل</span>
                </span>
                {unreadFriendsCount > 0 && (
                  <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#7B61FF] px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadFriendsCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onlineFriends[0]) {
                    onCallFriend(onlineFriends[0]);
                  } else {
                    setShowAllFriendsModal(true);
                  }
                }}
                className="w-full px-6 py-1.5 flex items-center gap-2.5 text-[13px] font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <PhoneCall className="h-4 w-4" />
                <span>المكالمات</span>
              </button>
            </div>

            <div className="space-y-2">
              <p className="px-6 text-[11px] font-medium text-slate-500">عام</p>
              <button
                type="button"
                onClick={onOpenSettingsPage}
                className="w-full px-6 py-1.5 flex items-center gap-2.5 text-[13px] font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                <Settings className="h-4 w-4" />
                <span>الإعدادات</span>
              </button>
            </div>
          </nav>
        </div>

        {/* Bottom User Profile Ring Card */}
        <button
          type="button"
          onClick={() => {
            const copyTarget = userProfile?.numericId || currentUid;
            navigator.clipboard
              ?.writeText(copyTarget)
              .then(() => onNotifyToast?.(`تم نسخ الآي دي: ${copyTarget}`))
              .catch(() => {});
          }}
          title={`اضغط لنسخ الآي دي · ${myActivity.totalHours} ساعة (${myActivity.progressOutOf100}/100 للمستوى التالي)`}
          className="mx-4 p-3 rounded-2xl hover:bg-white/[0.04] flex flex-col items-center text-center gap-2 transition-colors cursor-pointer"
        >
          <AvatarProgressRing src={photoURL} name={displayName} percent={myActivity.ringPercent} />
          <div className="min-w-0 w-full">
            <p className="text-[13px] font-bold text-white truncate">{displayName}</p>
            <p className="text-[11px] text-slate-400 tabular-nums truncate mt-0.5">
              {myActivity.rankTitle} - {myActivity.progressOutOf100}
            </p>
          </div>
        </button>
      </aside>

      {/* 2. CENTER DASHBOARD COLUMN */}
      <div className="flex-1 min-w-0 flex flex-col bg-[#12111A] overflow-hidden">
        {/* Top Header Bar */}
        <header className="h-16 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 border-b border-white/[0.04]">
          <div className="flex items-center gap-3 sm:gap-6 min-w-0">
            <button
              type="button"
              onClick={onOpenMobileNav}
              aria-label="فتح القائمة"
              className="flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1C1A29] text-slate-200 hover:bg-[#272438] cursor-pointer"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowAddFriendModal(true)}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-4 py-2 text-xs font-bold text-white shadow-[0_6px_20px_rgba(94,92,230,0.35)] hover:brightness-110 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Gamepad2 className="h-4 w-4 shrink-0" />
              <span>البحث عن أصدقاء</span>
            </button>

            <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-400">
              <button
                type="button"
                onClick={() => onlineSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                المتصلون الآن
              </button>
              <button
                type="button"
                onClick={() => serversSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                السيرفرات الحديثة
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Party Pill + Overlapping Avatars */}
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1280) {
                  setShowMobileRightDrawer(true);
                } else if (onlineFriends[0]) {
                  onCallFriend(onlineFriends[0]);
                } else {
                  setShowAddFriendModal(true);
                }
              }}
              className="flex items-center gap-2.5 rounded-full hover:bg-white/[0.04] px-2 py-1 transition-colors cursor-pointer"
            >
              <div className="hidden sm:block text-right">
                <div className="flex items-center justify-end gap-1.5">
                  <span className="text-xs font-bold text-white">المكالمة</span>
                  <span className="h-1.5 w-1.5 rounded-full bg-[#38E8C6]" />
                </div>
                <p className="text-[10px] text-slate-400 leading-none mt-0.5">اضغط للفتح</p>
              </div>
              <div className="flex items-center -space-x-2">
                {partyDisplayList.slice(0, 2).map((m) => (
                  <Avatar
                    key={m.uid}
                    src={m.photoURL}
                    name={m.displayName}
                    size="sm"
                    className="!h-8 !w-8 ring-2 ring-[#12111A]"
                  />
                ))}
                {partyDisplayList.length > 2 && (
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#242134] text-[10px] font-bold text-slate-200 ring-2 ring-[#12111A] tabular-nums">
                    +{partyDisplayList.length - 2}
                  </span>
                )}
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenNotificationsModal}
              title="الإشعارات"
              aria-label="الإشعارات"
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1C1A29] text-slate-300 hover:bg-[#272438] hover:text-white transition-colors cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white tabular-nums">
                  {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1280) {
                  setShowMobileRightDrawer(true);
                } else {
                  onOpenFriendsPage();
                }
              }}
              title="الرسائل"
              aria-label="الرسائل"
              className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1C1A29] text-slate-300 hover:bg-[#272438] hover:text-white transition-colors cursor-pointer"
            >
              <MessageCircle className="h-4 w-4" />
              {unreadFriendsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#7B61FF] px-1 text-[9px] font-bold text-white tabular-nums">
                  {unreadFriendsCount > 99 ? '99+' : unreadFriendsCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Center Canvas */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 pb-6 pt-3 space-y-6">
          {/* 1. Hero Featured Banner */}
          <section
            aria-label="الواجهة الرئيسية"
            className="relative rounded-[22px] overflow-hidden min-h-[205px] sm:min-h-[225px] bg-[#241E22] border border-white/[0.07] flex items-center"
          >
            <img
              src={heroSquadImg}
              alt={FIXED_APP_NAME}
              referrerPolicy="no-referrer"
              className="absolute inset-0 h-full w-full object-cover object-right"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#1A1618]/95 via-[#251E22]/75 to-transparent" />

            <div dir="rtl" className="relative z-10 w-full p-5 sm:p-7 flex flex-col justify-between min-h-[205px] sm:min-h-[225px]">
              <div className="max-w-md space-y-2.5 text-right">
                <div className="flex items-center gap-2">
                  <img
                    src="/app-icon.png?v=2"
                    alt=""
                    className="h-7 w-7 rounded-lg object-cover ring-1 ring-white/20"
                  />
                  <span className="text-xs font-bold tracking-wide text-[#FF6B6B]">
                    {currentHero.kicker}
                  </span>
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug">
                  {currentHero.title}
                </h1>
                <p className="text-xs sm:text-[13px] text-slate-200/85 leading-relaxed max-w-sm">
                  {currentHero.body}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={currentHero.onCta}
                    className="inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm border border-white/15 px-3.5 py-1.5 text-xs font-bold text-white transition-colors cursor-pointer"
                  >
                    <span>{currentHero.ctaLabel}</span>
                  </button>
                </div>
              </div>

              {/* Carousel indicator dots */}
              <div dir="ltr" className="flex items-center gap-1.5 pt-4">
                {heroSlides.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`شريحة ${idx + 1}`}
                    onClick={() => setHeroSlide(idx)}
                    className={`h-1.5 rounded-full transition-all cursor-pointer ${
                      heroSlide === idx ? 'w-6 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* Pending Incoming Friend Requests Banner */}
          {visibleIncoming.length > 0 && (
            <section
              dir="rtl"
              aria-label="طلبات الصداقة الواردة"
              className="rounded-2xl bg-[#1D1B2A] border border-[#7B61FF]/35 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#B3A4FF] flex items-center gap-1.5">
                  <UserPlus className="h-4 w-4" />
                  <span>طلبات صداقة واردة ({visibleIncoming.length})</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenFriendsPage}
                  className="text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  صفحة الطلبات
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {visibleIncoming.map((req) => (
                  <div
                    key={req.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#252236] px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Avatar src={req.fromPhotoURL} name={req.fromName} size="sm" />
                      <span className="text-xs font-bold text-white truncate">{req.fromName}</span>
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
                              onNotifyToast?.(toReadableArabicError(err, 'تعذّر قبول الطلب.'));
                            } finally {
                              setBusyReqId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#38E8C6] px-2.5 py-1 text-[11px] font-bold text-[#111018] hover:brightness-110 disabled:opacity-50 cursor-pointer"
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
                              onNotifyToast?.(toReadableArabicError(err, 'تعذّر رفض الطلب.'));
                            } finally {
                              setBusyReqId(null);
                            }
                          }}
                          aria-label={`رفض طلب ${req.fromName}`}
                          className="flex h-6 w-6 items-center justify-center rounded-lg bg-white/10 text-slate-300 hover:bg-rose-500 hover:text-white cursor-pointer"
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

          {/* 2. Middle Split: Online Friends (with 0-100 Hours Rings) + Create Your Own Team */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
            {/* Online Friends Grid (7 cols) */}
            <section ref={onlineSectionRef} aria-label="الأصدقاء المتصلون الآن" className="xl:col-span-7 flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 rounded-lg bg-[#1B1927] p-1 border border-white/[0.05]">
                  <button
                    type="button"
                    onClick={() => setFriendFilter('online')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      friendFilter === 'online'
                        ? 'bg-[#2B283D] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    متصلون ({onlineFriends.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFriendFilter('all')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      friendFilter === 'all'
                        ? 'bg-[#2B283D] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    الكل ({nonBlockedFriends.length})
                  </button>
                </div>

                <h2 dir="rtl" className="font-display text-base sm:text-lg font-bold text-white">
                  الأصدقاء المتصلون الآن
                </h2>
              </div>

              {displayedFriendCards.length === 0 ? (
                <div
                  dir="rtl"
                  className="flex-1 rounded-2xl bg-[#1D1B2A] border border-white/[0.06] p-5 flex flex-col items-center justify-center text-center gap-3 min-h-[180px]"
                >
                  <p className="text-xs text-slate-400">
                    {nonBlockedFriends.length === 0
                      ? 'لا يوجد أصدقاء مضافون بعد. أضف أصدقاءك لمتابعة نشاطهم والاتصال بهم.'
                      : 'لا يوجد أصدقاء متصلون حاليًا.'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddFriendModal(true)}
                      className="rounded-xl bg-[#7B61FF] hover:bg-[#6A4FF0] px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                    >
                      + إضافة صديق بالآي دي
                    </button>
                    {nonBlockedFriends.length > 0 && friendFilter === 'online' && (
                      <button
                        type="button"
                        onClick={() => setFriendFilter('all')}
                        className="rounded-xl bg-white/10 hover:bg-white/15 px-3 py-2 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                      >
                        عرض جميع الأصدقاء
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {displayedFriendCards.map((friend) => (
                    <FriendLevelCard
                      key={friend.uid}
                      friend={friend}
                      isOnline={onlineFriendUids.has(friend.uid)}
                      isBlocked={blockedUids.has(friend.uid)}
                      activeMinutes={friendPresenceMap[friend.uid]?.activeMinutes || 0}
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

                  {/* 6th Tile matching the screenshot's "..." More card */}
                  <button
                    type="button"
                    onClick={() => setShowAllFriendsModal(true)}
                    title="عرض جميع الأصدقاء ومستويات الساعات"
                    aria-label="عرض جميع الأصدقاء ومستويات الساعات"
                    className="rounded-2xl bg-[#1D1B2A] hover:bg-[#242134] border border-white/[0.06] px-3.5 py-2.5 min-h-[60px] flex items-center justify-center gap-2 text-slate-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <MoreHorizontal className="h-6 w-6" />
                  </button>
                </div>
              )}
            </section>

            {/* Create Your Own Team Promo Card (5 cols) */}
            <section
              aria-label="إنشاء مجتمعك الخاص"
              className="xl:col-span-5 relative rounded-[22px] bg-[#191724] border border-white/[0.06] p-5 overflow-hidden flex items-center justify-between min-h-[210px]"
            >
              <img
                src={promoFoxImg}
                alt="أنشئ مجتمعك الخاص"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute -right-4 top-1/2 -translate-y-1/2 h-[220px] w-[240px] object-contain opacity-95 mix-blend-lighten"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#191724] via-[#191724]/80 to-transparent" />

              <div dir="rtl" className="relative z-10 max-w-[60%] space-y-2.5 text-right">
                <h2 className="font-display text-lg sm:text-xl font-bold text-white leading-snug">
                  أنشئ سيرفرك الخاص
                </h2>
                <p className="text-xs text-slate-300/80 leading-relaxed">
                  نظّم غرفك الصوتية والنصية وتابع ساعات نشاط فريقك بسهولة.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={onOpenCreateServer}
                    className="rounded-xl bg-white hover:bg-slate-100 text-[#13111C] px-5 py-2.5 text-xs font-bold shadow-sm transition-colors cursor-pointer"
                  >
                    ابدأ الآن
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* 3. Bottom Section: Recent Servers / Rooms (5 Tall Portrait Cards matching Recent Games) */}
          <section ref={serversSectionRef} aria-label="السيرفرات والغرف" className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenJoinInvite}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#1C1A29] hover:bg-[#272438] border border-white/[0.06] px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <Link2 className="h-3 w-3 text-[#8B68FF]" />
                  <span>انضمام بدعوة</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenCreateServer}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#7B61FF]/20 hover:bg-[#7B61FF]/35 border border-[#7B61FF]/40 px-2.5 py-1.5 text-[11px] font-bold text-[#C7B9FF] transition-colors cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                  <span>سيرفر جديد</span>
                </button>
              </div>
              <h2 dir="rtl" className="font-display text-base sm:text-lg font-bold text-white">
                السيرفرات والغرف ({visibleServers.length})
              </h2>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
              {Array.from({ length: Math.max(5, Math.min(visibleServers.length, 5)) }).map((_, idx) => {
                const srv = visibleServers[idx];
                const fallbackArt = SERVER_CARD_ARTWORKS[idx % SERVER_CARD_ARTWORKS.length];

                if (!srv) {
                  return (
                    <button
                      key={`create-slot-${idx}`}
                      type="button"
                      onClick={idx % 2 === 0 ? onOpenCreateServer : onOpenJoinInvite}
                      className="group relative aspect-[3/4] rounded-[20px] overflow-hidden border border-white/[0.08] bg-[#1A1826] text-right transition-transform hover:-translate-y-0.5 cursor-pointer"
                    >
                      <img
                        src={fallbackArt}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover opacity-55 group-hover:opacity-75 group-hover:scale-105 transition-all duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#111018]/95 via-[#111018]/35 to-transparent" />
                      <div dir="rtl" className="absolute inset-x-0 bottom-0 p-3 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white truncate">
                          {idx % 2 === 0 ? 'إنشاء سيرفر' : 'انضمام بدعوة'}
                        </span>
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
                          {idx % 2 === 0 ? <Plus className="h-3.5 w-3.5" /> : <Link2 className="h-3 w-3" />}
                        </span>
                      </div>
                    </button>
                  );
                }

                const activeCount = srv.kicked ? 0 : serverActiveCounts[srv.serverId] || 0;
                return (
                  <div
                    key={srv.serverId}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      onBlockServer(srv);
                    }}
                    className="group relative aspect-[3/4] rounded-[20px] overflow-hidden border border-white/[0.08] bg-[#1A1826]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (srv.kicked) {
                          onRejoinKickedServer(srv);
                        } else {
                          onSelectServer(srv.serverId);
                        }
                      }}
                      className="h-full w-full text-right cursor-pointer"
                    >
                      <img
                        src={srv.coverImage || fallbackArt}
                        alt={srv.serverName}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0D0C14]/95 via-[#0D0C14]/30 to-transparent" />

                      {activeCount > 0 && !srv.kicked && (
                        <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[#38E8C6] px-2 py-0.5 text-[10px] font-bold text-[#111018] tabular-nums shadow">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#111018]" />
                          {activeCount}
                        </span>
                      )}

                      {srv.kicked && (
                        <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-[#111018]">
                          <RotateCcw className="h-2.5 w-2.5" />
                          إعادة دخول
                        </span>
                      )}

                      <div dir="rtl" className="absolute inset-x-0 bottom-0 p-3">
                        <p className="text-xs sm:text-sm font-bold text-white truncate">
                          {srv.serverName}
                        </p>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* 3. RIGHT SIDEBAR (Party + Messages) */}
      <aside
        aria-label="الفريق والرسائل"
        className="hidden xl:flex w-[295px] shrink-0 flex-col border-l border-white/[0.05] bg-[#161420] overflow-hidden"
      >
        {RightSidebarContent}
      </aside>

      {/* Mobile/Tablet Right Drawer for Party & Messages */}
      {showMobileRightDrawer && (
        <div className="fixed inset-0 z-50 flex justify-end xl:hidden">
          <div
            className="flex-1 bg-black/80"
            onClick={() => setShowMobileRightDrawer(false)}
          />
          <div className="relative w-[300px] max-w-[88vw] h-full bg-[#161420] border-l border-white/10 shadow-2xl">
            <button
              type="button"
              onClick={() => setShowMobileRightDrawer(false)}
              aria-label="إغلاق لوحة الرسائل والفريق"
              className="absolute top-3 left-3 z-20 flex h-8 w-8 items-center justify-center rounded-lg bg-[#242134] text-slate-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            {RightSidebarContent}
          </div>
        </div>
      )}

      {/* Modal: Add Friend / Find Players by 10-Digit ID */}
      {showAddFriendModal && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setShowAddFriendModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#1B1928] p-5 text-white shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-[#8B68FF]" />
                <h3 className="font-display text-base font-bold">إضافة صديق جديد</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddFriendModal(false)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitAddFriend} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  أدخل الآي دي الرقمي (10 أرقام) أو رابط الملف الشخصي
                </label>
                <input
                  type="text"
                  value={friendIdInput}
                  onChange={(e) => setFriendIdInput(e.target.value)}
                  placeholder="مثال: 4829103847"
                  dir="ltr"
                  className="w-full rounded-xl bg-[#12111A] border border-white/10 px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#7B61FF]"
                />
              </div>
              {addFriendError && (
                <p className="text-xs text-rose-400 font-semibold">{addFriendError}</p>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddFriendModal(false)}
                  className="rounded-xl bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={sendingFriendReq}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  {sendingFriendReq && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>إرسال طلب صداقة</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: All Friends & Hours Progress (100-hour tiers) */}
      {showAllFriendsModal && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setShowAllFriendsModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl border border-white/10 bg-[#1B1928] text-white shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold">
                  جميع الأصدقاء ومؤشر الساعات ({sortedAllFriends.length})
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  يكتمل العداد عند 100 ساعة ليتجدد المستوى وترتفع الرتبة
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllFriendsModal(false)}
                aria-label="إغلاق"
                className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/5 text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 border-b border-white/[0.05]">
              <input
                type="text"
                value={allFriendsQuery}
                onChange={(e) => setAllFriendsQuery(e.target.value)}
                placeholder="ابحث بالاسم أو الآي دي..."
                className="w-full rounded-xl bg-[#12111A] border border-white/10 px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#7B61FF]"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredModalFriends.length === 0 ? (
                <p className="col-span-full text-center text-xs text-slate-400 py-8">
                  لا يوجد أصدقاء مطابقون.
                </p>
              ) : (
                filteredModalFriends.map((friend) => (
                  <FriendLevelCard
                    key={friend.uid}
                    friend={friend}
                    isOnline={onlineFriendUids.has(friend.uid)}
                    isBlocked={blockedUids.has(friend.uid)}
                    activeMinutes={friendPresenceMap[friend.uid]?.activeMinutes || 0}
                    onOpenDm={() => {
                      setShowAllFriendsModal(false);
                      onSelectFriendDm(friend);
                    }}
                    onCall={() => {
                      setShowAllFriendsModal(false);
                      onCallFriend(friend);
                    }}
                    onOpenMenu={(pos) =>
                      onOpenUserContextMenu(pos, {
                        uid: friend.uid,
                        displayName: friend.displayName,
                        photoURL: friend.photoURL,
                        numericId: friend.numericId,
                      })
                    }
                  />
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
