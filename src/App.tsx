import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  Bell,
  BellOff,
  Bot,
  Crown,
  ExternalLink,
  EyeOff,
  Hash,
  HeadphoneOff,
  Headphones,
  Home,
  Link2,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  MessageSquarePlus,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Moon,
  Music,
  Paperclip,
  PhoneOff,
  Play,
  Plus,
  Power,
  RotateCcw,
  SendHorizontal,
  Settings,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { APP_LIMITS } from './config/limits';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  toReadableArabicError,
} from './lib/firebase';
import {
  acceptFriendRequest,
  addParticipantToPrivateCall,
  addServerSound,
  addUserMeme,
  addUserSound,
  banMember,
  blockServer,
  blockUser,
  changeUserNumericId,
  checkNumericIdAvailability,
  clearServerActivePresence,
  createChannel,
  createNewInvite,
  createServer,
  declineOrCancelFriendRequest,
  declinePrivateCall,
  deleteChannel,
  deleteDirectMessage,
  deleteMessage,
  deleteNotification,
  deleteServer,
  deleteServerSound,
  deleteUserMeme,
  deleteUserSound,
  disconnectMemberFromVoice,
  endPrivateCall,
  ensureDirectMessageThread,
  inviteFriendToServer,
  joinServerByInvite,
  kickMemberFull,
  leaveServer,
  lookupInvite,
  markAllNotificationsRead,
  markCallNotificationsAsMissedOrDeclined,
  markNotificationRead,
  markPrivateCallMissed,
  markTargetRead,
  moveMemberToVoiceChannel,
  playOrQueueServerMusic,
  refreshFriendProfile,
  rejoinKickedServer,
  removeFriend,
  removeStaleMembership,
  requestChannelAccess,
  resetServerState,
  resolveUserTarget,
  respondChannelAccessRequest,
  safeDisplayName,
  safePhotoURL,
  saveAppSettings,
  saveAudioSettings,
  saveNotificationSettings,
  sendDirectMessage,
  sendFriendRequest,
  sendMessage,
  setMemberModeration,
  setMemberRole,
  setMemberVolumePreference,
  setServerActivePresence,
  setServerDisabled,
  setUserPresence,
  skipServerMusic,
  softKickMember,
  startPrivateCall,
  stopServerMusic,
  syncUserProfile,
  toggleServerMusicPlayState,
  unbanMember,
  unblockServer,
  unblockUser,
  updateAccountProfile,
  updateChannelPrivacy,
  updatePrivateCallTitle,
  updateServerProfile,
  updateVipPermissions,
} from './lib/chatService';
import {
  closeNativeCallNotifications,
  ensureMessagingServiceWorker,
  registerFcmForUser,
  showNativeCallNotification,
  subscribeForegroundFcm,
} from './lib/fcm';
import {
  playAudioDataUrl,
  prepareFileForChunkedUpload,
  type PreparedChunkedMedia,
} from './lib/mediaUtils';
import { parseMediaUrl, parseMusicBotCommand } from './lib/musicUtils';
import {
  installAudioUnlockListeners,
  playNotificationSound,
  startIncomingRingtone,
  stopIncomingRingtone,
} from './lib/soundEffects';
import {
  BACKGROUND_PRESETS,
  DEFAULT_APP_SETTINGS,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_NOTIFICATION_SETTINGS,
  FIXED_APP_NAME,
  VALIDATION_LIMITS,
  resolveVipPermissions,
  type AppSettings,
  type AudioSettings,
  type BlockCategory,
  type BlockedServer,
  type ChannelAccessRequest,
  type ChannelType,
  type ChannelVisibility,
  type ChatMessage,
  type ChatServer,
  type DirectMessage,
  type DirectMessageThread,
  type FriendRequest,
  type MemberRole,
  type MemberVolume,
  type NotificationSettings,
  type PrivateCall,
  type ReadState,
  type SavedRecentAccount,
  type ServerActivePresence,
  type ServerBan,
  type ServerInvite,
  type ServerMember,
  type ServerMusicState,
  type SoundClip,
  type TextChannel,
  type UserBlock,
  type UserFriend,
  type UserMeme,
  type UserMembership,
  type UserNotification,
  type UserPresence,
  type UserProfile,
  type VoiceParticipant,
} from './types/chat';
import { useVoiceChannel } from './hooks/useVoiceChannel';
import { usePrivateCall } from './hooks/usePrivateCall';
import { AuthScreen } from './components/AuthScreen';
import { Avatar } from './components/Avatar';
import { DirectMessagePane, FriendsSidebar } from './components/FriendsView';
import { HomeScreen } from './components/HomeScreen';
import {
  BannedMembersModal,
  ChangeNumericIdModal,
  ChannelPrivacyModal,
  ConfirmActionModal,
  CreateChannelModal,
  CreateServerModal,
  InviteFriendToServerModal,
  InviteFriendsModal,
  JoinInviteModal,
  MemberActionModal,
  ProfileCardModal,
  RemoveMemberChoiceModal,
  ServerSettingsModal,
} from './components/Modals';
import { MusicBotPlayer } from './components/MusicBotPlayer';
import { NotificationsPanel } from './components/NotificationsPanel';
import { OfflineBanner } from './components/OfflineBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  AddCallParticipantModal,
  IncomingCallModal,
  PrivateCallStage,
} from './components/PrivateCallStage';
import {
  DetachedStreamOverlay,
  openDetachedStreamWindow,
  type DetachedStreamInfo,
} from './components/DetachedStreamOverlay';
import {
  HoldToRecordMicButton,
  MessageAttachmentView,
  RenderLinkedText,
} from './components/RichMessageContent';
import { SettingsView, type OwnedServerVipGroup } from './components/SettingsView';
import {
  UserContextMenu,
  useLongPress,
  type UserContextTarget,
} from './components/UserContextMenu';
import { VoiceStage } from './components/VoiceStage';

const RECENT_ACCOUNTS_KEY = 'majlis_recent_accounts';
const AUDIO_SETTINGS_KEY = 'thabet_audio_settings';
const DISMISSED_CALLS_KEY_PREFIX = 'thabet_dismissed_calls_';

function loadDismissedCallIds(uid: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${DISMISSED_CALLS_KEY_PREFIX}${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === 'string').slice(-100));
  } catch {
    return new Set();
  }
}

function saveDismissedCallIds(uid: string, ids: Set<string>): void {
  try {
    const trimmed = Array.from(ids).slice(-100);
    localStorage.setItem(`${DISMISSED_CALLS_KEY_PREFIX}${uid}`, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

function loadSavedAudioSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (!raw) return DEFAULT_AUDIO_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return {
      noiseSuppression:
        parsed.noiseSuppression === undefined ? true : Boolean(parsed.noiseSuppression),
      micDeviceId: typeof parsed.micDeviceId === 'string' ? parsed.micDeviceId : '',
    };
  } catch {
    return DEFAULT_AUDIO_SETTINGS;
  }
}

function loadRecentAccounts(): SavedRecentAccount[] {
  try {
    const raw = localStorage.getItem(RECENT_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedRecentAccount[]) : [];
  } catch {
    return [];
  }
}

function saveRecentAccountEntry(entry: SavedRecentAccount): SavedRecentAccount[] {
  const existing = loadRecentAccounts().filter((a) => a.uid !== entry.uid);
  const next = [entry, ...existing].slice(0, 6);
  try {
    localStorage.setItem(RECENT_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
  return next;
}

function formatMessageTime(ts: Timestamp | null): string {
  if (!ts) return 'الآن';
  const date = ts.toDate();
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  const timeStr = new Intl.DateTimeFormat('ar-SA', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);

  if (sameDay) return timeStr;

  const dateStr = new Intl.DateTimeFormat('ar-SA', {
    month: 'short',
    day: 'numeric',
  }).format(date);

  return `${dateStr} · ${timeStr}`;
}

interface MemberRowItemProps {
  member: ServerMember;
  currentUid: string;
  canModerateVoice: boolean;
  canRemoveMember: boolean;
  localVol: number;
  onSelect: () => void;
  onToggleServerMute: () => void;
  onOpenRemove: () => void;
  onOpenContextMenu: (pos: { clientX: number; clientY: number }) => void;
}

const MemberRowItem: React.FC<MemberRowItemProps> = ({
  member,
  currentUid,
  canModerateVoice,
  canRemoveMember,
  localVol,
  onSelect,
  onToggleServerMute,
  onOpenRemove,
  onOpenContextMenu,
}) => {
  const isMutedByOwner = Boolean(member.serverMuted);
  const isDeafenedByOwner = Boolean(member.serverDeafened);
  const longPress = useLongPress((pos) => onOpenContextMenu(pos));
  const hasAnyMod = canModerateVoice || canRemoveMember;

  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        onOpenContextMenu({ clientX: e.clientX, clientY: e.clientY });
      }}
      {...longPress}
      className="group flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 hover:bg-slate-200 dark:hover:bg-white/[0.06] transition-colors"
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex-1 flex items-center gap-2.5 min-w-0 text-right cursor-pointer"
      >
        <Avatar src={member.photoURL} name={member.displayName} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold truncate text-slate-900 dark:text-slate-100">
              {member.displayName}
            </span>
            {member.role === 'owner' && (
              <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-label="مالك السيرفر" />
            )}
            {member.role === 'vip' && (
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-violet-500" aria-label="رتبة VIP" />
            )}
            {isMutedByOwner && (
              <MicOff className="h-3 w-3 shrink-0 text-red-500" aria-label="المايك مكتوم" />
            )}
            {isDeafenedByOwner && (
              <HeadphoneOff
                className="h-3 w-3 shrink-0 text-red-500"
                aria-label="الصوت معزول"
              />
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5">
            <span>
              {member.role === 'owner'
                ? 'مالك السيرفر'
                : member.role === 'vip'
                ? 'VIP · مشرف'
                : isDeafenedByOwner
                ? 'معزول الصوت'
                : isMutedByOwner
                ? 'مايك مكتوم'
                : member.uid === currentUid
                ? 'أنت'
                : 'عضو'}
            </span>
            {member.uid !== currentUid && localVol !== 100 && (
              <span className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">
                ({localVol}%)
              </span>
            )}
          </p>
        </div>
      </button>

      {hasAnyMod ? (
        <div className="flex items-center gap-0.5 shrink-0 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity">
          <button
            type="button"
            title="إدارة العضو والصوت"
            aria-label={`إدارة ${member.displayName}`}
            onClick={onSelect}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-indigo-500/15 hover:text-indigo-500 transition-colors cursor-pointer"
          >
            <Sliders className="h-3.5 w-3.5" />
          </button>
          {canModerateVoice && (
            <button
              type="button"
              title={isMutedByOwner ? 'إلغاء كتم المايك' : 'كتم المايكروفون'}
              aria-label={isMutedByOwner ? `إلغاء كتم مايك ${member.displayName}` : `كتم مايك ${member.displayName}`}
              onClick={onToggleServerMute}
              className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                isMutedByOwner
                  ? 'bg-red-500/15 text-red-500'
                  : 'text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-800 dark:hover:text-white'
              }`}
            >
              {isMutedByOwner ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            </button>
          )}
          {canRemoveMember && (
            <button
              type="button"
              title={`إزالة أو حظر ${member.displayName}`}
              aria-label={`إزالة أو حظر ${member.displayName}`}
              onClick={onOpenRemove}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-500 transition-colors cursor-pointer"
            >
              <UserMinus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ) : (
        member.uid !== currentUid && (
          <button
            type="button"
            title="التحكم في مستوى الصوت"
            aria-label={`مستوى صوت ${member.displayName}`}
            onClick={onSelect}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 hover:bg-indigo-500/15 hover:text-indigo-500 transition-all cursor-pointer"
          >
            <Sliders className="h-3.5 w-3.5" />
          </button>
        )
      )}
    </div>
  );
};

interface ChannelMessageItemProps {
  msg: ChatMessage;
  serverId: string;
  channelId: string;
  isSenderOwner: boolean;
  isSenderVip: boolean;
  canDelete: boolean;
  formatTime: (ts: Timestamp | null) => string;
  onOpenSenderAction: () => void;
  onOpenContextMenu: (pos: { clientX: number; clientY: number }) => void;
  onPlayBotLink: () => void;
  onDelete: () => void;
}

const ChannelMessageItem: React.FC<ChannelMessageItemProps> = ({
  msg,
  serverId,
  channelId,
  isSenderOwner,
  isSenderVip,
  canDelete,
  formatTime,
  onOpenSenderAction,
  onOpenContextMenu,
  onPlayBotLink,
  onDelete,
}) => {
  const longPress = useLongPress((pos) => {
    if (!msg.isBot) onOpenContextMenu(pos);
  });

  return (
    <article className="group flex items-start justify-between gap-3 rounded-xl px-2.5 py-2 -mx-2.5 hover:bg-slate-100/80 dark:hover:bg-white/[0.04] transition-colors">
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenSenderAction}
          onContextMenu={(e) => {
            if (msg.isBot) return;
            e.preventDefault();
            onOpenContextMenu({ clientX: e.clientX, clientY: e.clientY });
          }}
          {...longPress}
          className="shrink-0 cursor-pointer"
        >
          <Avatar
            src={msg.senderPhotoURL}
            name={msg.senderName}
            size="md"
            className="mt-0.5"
          />
        </button>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-baseline gap-2">
            <button
              type="button"
              onClick={onOpenSenderAction}
              onContextMenu={(e) => {
                if (msg.isBot) return;
                e.preventDefault();
                onOpenContextMenu({ clientX: e.clientX, clientY: e.clientY });
              }}
              className="text-sm font-bold text-slate-900 dark:text-white hover:underline cursor-pointer"
            >
              {msg.senderName}
            </button>
            {msg.isBot && (
              <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300">
                <Bot className="h-3 w-3" />
                <span>بوت الموسيقى</span>
              </span>
            )}
            {isSenderOwner && !msg.isBot && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                <Crown className="h-3 w-3" />
                <span>المالك</span>
              </span>
            )}
            {!isSenderOwner && isSenderVip && !msg.isBot && (
              <span className="inline-flex items-center gap-1 rounded-md bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-bold text-violet-600 dark:text-violet-300">
                <Sparkles className="h-3 w-3" />
                <span>VIP</span>
              </span>
            )}
            <span aria-hidden="true" className="text-slate-300 dark:text-white/20 text-xs">
              ·
            </span>
            <time className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {formatTime(msg.createdAt)}
            </time>
          </div>
          {msg.text && <RenderLinkedText text={msg.text} />}
          {(msg.attachmentId || msg.voiceNoteId) && (
            <MessageAttachmentView
              message={msg}
              scope="channel"
              serverId={serverId}
              channelId={channelId}
            />
          )}
          {msg.mediaLinkUrl && (
            <div className="max-w-md rounded-xl border border-indigo-500/25 bg-slate-100 dark:bg-[#101521] p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
                    <Link2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {msg.mediaLinkTitle || 'رابط وسائط'}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                      {msg.mediaLinkUrl}
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={onPlayBotLink}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                >
                  <Play className="h-3 w-3" />
                  <span>تشغيل في البوت</span>
                </button>
                <a
                  href={msg.mediaLinkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10"
                >
                  <ExternalLink className="h-3 w-3" />
                  <span>فتح الرابط</span>
                </a>
              </div>
            </div>
          )}
          {msg.memeUrl && (
            <div className="max-w-xs rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0B0E14]">
              <img
                src={msg.memeUrl}
                alt={msg.memeTitle || 'ميم'}
                className="w-full max-h-64 object-contain"
              />
              {msg.memeTitle && (
                <p className="px-2.5 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {msg.memeTitle}
                </p>
              )}
            </div>
          )}
          {msg.soundUrl && (
            <button
              type="button"
              onClick={() => playAudioDataUrl(msg.soundUrl!)}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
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

      {canDelete && (
        <button
          type="button"
          title="حذف الرسالة"
          aria-label="حذف الرسالة"
          onClick={onDelete}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-500 transition-all cursor-pointer"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </article>
  );
};

export default function App() {
  // Theme state (default: dark mode for comfortable night chat)
  const [isDark, setIsDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('majlis_theme');
    return saved ? saved === 'dark' : true;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('majlis_theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [recentAccounts, setRecentAccounts] = useState<SavedRecentAccount[]>(() =>
    loadRecentAccounts()
  );
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // URL param handling (?invite=, ?profile=, & ?call=)
  const [pendingInviteCode, setPendingInviteCode] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite');
  });
  const [pendingProfileId, setPendingProfileId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('profile');
  });
  const [pendingCallId, setPendingCallId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('call');
  });

  // View mode ('home' | 'servers' | 'friends' | 'settings') — opens on Home screen directly
  const [viewMode, setViewMode] = useState<'home' | 'servers' | 'friends' | 'settings'>('home');

  // App personalization, audio settings, blocked servers & user libraries
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => loadSavedAudioSettings());
  const [blocks, setBlocks] = useState<UserBlock[]>([]);
  const [blockedServers, setBlockedServers] = useState<BlockedServer[]>([]);
  const [memberVolumes, setMemberVolumes] = useState<Record<string, number>>({});
  const [userMemes, setUserMemes] = useState<UserMeme[]>([]);
  const [userSounds, setUserSounds] = useState<SoundClip[]>([]);
  const [serverSounds, setServerSounds] = useState<SoundClip[]>([]);

  // Presence & Server Active Counts
  const [friendPresenceMap, setFriendPresenceMap] = useState<Record<string, UserPresence>>({});
  const [serverActiveCounts, setServerActiveCounts] = useState<Record<string, number>>({});
  const [presenceTick, setPresenceTick] = useState(() => Date.now());
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );

  // Servers & channels state
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);
  const [activeServer, setActiveServer] = useState<ChatServer | null>(null);
  const [channelsByServer, setChannelsByServer] = useState<Record<string, TextChannel[]>>({});
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [members, setMembers] = useState<ServerMember[]>([]);
  const [bans, setBans] = useState<ServerBan[]>([]);
  const [channelAccessRequests, setChannelAccessRequests] = useState<ChannelAccessRequest[]>([]);
  const [serverMusicState, setServerMusicState] = useState<ServerMusicState | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [voiceChannelMessages, setVoiceChannelMessages] = useState<ChatMessage[]>([]);
  const [requestingAccessChannelId, setRequestingAccessChannelId] = useState<string | null>(null);
  const [uploadingChannelFile, setUploadingChannelFile] = useState(false);

  // Friends & DMs state
  const [friends, setFriends] = useState<UserFriend[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequest[]>([]);
  const [dmThreads, setDmThreads] = useState<Record<string, DirectMessageThread>>({});
  const [selectedFriendUid, setSelectedFriendUid] = useState<string | null>(null);
  const [dmMessages, setDmMessages] = useState<DirectMessage[]>([]);
  const [dmLoading, setDmLoading] = useState(false);

  // Notifications, settings, & read states
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(
    DEFAULT_NOTIFICATION_SETTINGS
  );
  const [readStates, setReadStates] = useState<Record<string, ReadState>>({});
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);

  // Composer & (+) Link Player state
  const [messageInput, setMessageInput] = useState('');
  const [channelMediaDrawer, setChannelMediaDrawer] = useState<'none' | 'memes' | 'sounds' | 'link'>('none');
  const [plusLinkUrl, setPlusLinkUrl] = useState('');
  const [plusLinkTitle, setPlusLinkTitle] = useState('');
  const [plusLinkError, setPlusLinkError] = useState<string | null>(null);
  const [plusLinkSubmitting, setPlusLinkSubmitting] = useState(false);
  const [sending, setSending] = useState(false);
  const [rejoining, setRejoining] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Responsive drawer & panel state
  const [showMembersPanel, setShowMembersPanel] = useState(true);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileMembersOpen, setMobileMembersOpen] = useState(false);

  // Modals & Context Menu state
  const [showCreateServer, setShowCreateServer] = useState(false);
  const [showCreateChannel, setShowCreateChannel] = useState(false);
  const [createChannelDefaultType, setCreateChannelDefaultType] = useState<ChannelType>('text');
  const [channelPrivacyTarget, setChannelPrivacyTarget] = useState<TextChannel | null>(null);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showBannedModal, setShowBannedModal] = useState(false);
  const [showServerSettings, setShowServerSettings] = useState(false);
  const [inviteFriendTarget, setInviteFriendTarget] = useState<UserFriend | null>(null);
  const [removeMemberTarget, setRemoveMemberTarget] = useState<ServerMember | null>(null);
  const [memberActionTarget, setMemberActionTarget] = useState<ServerMember | null>(null);
  const [profileCardTarget, setProfileCardTarget] = useState<UserProfile | null>(null);
  const [showChangeNumericIdModal, setShowChangeNumericIdModal] = useState(false);
  const [profileSyncError, setProfileSyncError] = useState<string | null>(null);
  const [contextMenuState, setContextMenuState] = useState<{
    x: number;
    y: number;
    target: UserContextTarget;
  } | null>(null);
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [voiceParticipantsByChannel, setVoiceParticipantsByChannel] = useState<
    Record<string, VoiceParticipant[]>
  >({});

  // Private 1-on-1 calls & Mini-community ("مجتمع صغير") state
  const [activePrivateCalls, setActivePrivateCalls] = useState<PrivateCall[]>([]);
  const [activePrivateCallsLoaded, setActivePrivateCallsLoaded] = useState(false);
  const [callLiveParticipantsMap, setCallLiveParticipantsMap] = useState<
    Record<string, { loaded: boolean; remoteCount: number }>
  >({});
  const [callClockMs, setCallClockMs] = useState(() => Date.now());
  const [dismissedCallIds, setDismissedCallIds] = useState<Set<string>>(() => new Set());
  const [incomingCallerProfiles, setIncomingCallerProfiles] = useState<Record<string, UserProfile>>({});
  const [showAddCallParticipant, setShowAddCallParticipant] = useState(false);

  // Voice desktop view controls (hide chat + detached stream overlay) & VIP settings cache
  const [isVoiceChatHidden, setIsVoiceChatHidden] = useState(false);
  const [detachedStream, setDetachedStream] = useState<DetachedStreamInfo | null>(null);
  const [ownedServerMembersMap, setOwnedServerMembersMap] = useState<Record<string, ServerMember[]>>({});

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const prevChannelCountsRef = useRef<Record<string, number>>({});
  const initializedChannelMsgsKeyRef = useRef<string | null>(null);
  const seenChannelMsgIdsRef = useRef<Set<string>>(new Set());
  const initializedDmMsgsKeyRef = useRef<string | null>(null);
  const seenDmMsgIdsRef = useRef<Set<string>>(new Set());
  const initializedNotifsRef = useRef(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const initializedIncomingReqRef = useRef(false);
  const seenIncomingReqIdsRef = useRef<Set<string>>(new Set());
  const notifiedFriendReqFromUidsRef = useRef<Set<string>>(new Set());
  const syncingProfileRef = useRef(false);
  const notifiedCallIdsRef = useRef<Set<string>>(new Set());
  const dismissedCallIdsRef = useRef<Set<string>>(new Set());
  const autoMissedCallIdsRef = useRef<Set<string>>(new Set());
  const convertedMissedNotifIdsRef = useRef<Set<string>>(new Set());
  const fetchedCallerProfileUidsRef = useRef<Set<string>>(new Set());
  const recentlyCreatedServersRef = useRef<Map<string, { membership: UserMembership; expiresAt: number }>>(
    new Map()
  );

  const viewModeRef = useRef(viewMode);
  const selectedServerIdRef = useRef(selectedServerId);
  const selectedChannelIdRef = useRef(selectedChannelId);
  const selectedFriendUidRef = useRef(selectedFriendUid);
  const notificationSettingsRef = useRef(notificationSettings);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    selectedServerIdRef.current = selectedServerId;
  }, [selectedServerId]);

  useEffect(() => {
    selectedChannelIdRef.current = selectedChannelId;
  }, [selectedChannelId]);

  useEffect(() => {
    selectedFriendUidRef.current = selectedFriendUid;
  }, [selectedFriendUid]);

  useEffect(() => {
    notificationSettingsRef.current = notificationSettings;
  }, [notificationSettings]);

  const appDisplayName = FIXED_APP_NAME;

  useEffect(() => {
    document.title = FIXED_APP_NAME;
  }, []);

  const switchViewMode = useCallback((mode: 'home' | 'servers' | 'friends' | 'settings') => {
    setViewMode(mode);
    setMobileNavOpen(false);
    setMobileMembersOpen(false);
    setChannelMediaDrawer('none');
    setPlusLinkError(null);
    setMemberActionTarget(null);
    setContextMenuState(null);
  }, []);

  const voice = useVoiceChannel(user, userProfile, memberVolumes, audioSettings);
  const privateCall = usePrivateCall(user, userProfile, memberVolumes, audioSettings);
  const activePrivateCallIdRef = useRef<string | null>(null);

  useEffect(() => {
    installAudioUnlockListeners();
  }, []);

  useEffect(() => {
    activePrivateCallIdRef.current = privateCall.activeCallId;
  }, [privateCall.activeCallId]);

  useEffect(() => {
    if (!voice.activeVoice) {
      setIsVoiceChatHidden(false);
    }
  }, [voice.activeVoice]);

  useEffect(() => {
    if (!voice.activeVoice && !privateCall.activeCallId) {
      setDetachedStream(null);
    }
  }, [voice.activeVoice, privateCall.activeCallId]);

  useEffect(() => {
    if (!detachedStream) return;
    const tracks = detachedStream.stream.getVideoTracks();
    const handleEnded = () => setDetachedStream(null);
    tracks.forEach((t) => t.addEventListener('ended', handleEnded));
    return () => {
      tracks.forEach((t) => t.removeEventListener('ended', handleEnded));
    };
  }, [detachedStream]);

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const triggerBrowserNotification = useCallback((title: string, body: string) => {
    if (
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted' ||
      !notificationSettingsRef.current.enableBrowserNotifications
    ) {
      return;
    }
    try {
      new Notification(title, {
        body,
        icon: '/pwa-192x192.png?v=2',
      });
    } catch {
      // Ignore browser notification errors in restricted iframes
    }
  }, []);

  useEffect(() => {
    if (voice.errorMessage) {
      notify(voice.errorMessage);
      voice.clearError();
    }
  }, [voice.errorMessage, voice.clearError, notify]);

  useEffect(() => {
    if (privateCall.errorMessage) {
      notify(privateCall.errorMessage);
      privateCall.clearError();
    }
  }, [privateCall.errorMessage, privateCall.clearError, notify]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setProfileSyncError(null);
      if (nextUser) {
        const persistedDismissed = loadDismissedCallIds(nextUser.uid);
        dismissedCallIdsRef.current = persistedDismissed;
        setDismissedCallIds(persistedDismissed);
        setUserProfile((prev) => (prev?.uid === nextUser.uid ? prev : null));
        try {
          const synced = await syncUserProfile(nextUser);
          setUserProfile(synced);
          setProfileSyncError(null);
          setRecentAccounts(
            saveRecentAccountEntry({
              uid: nextUser.uid,
              numericId: synced.numericId,
              displayName: synced.displayName,
              email: nextUser.email || undefined,
              photoURL: synced.photoURL,
              lastUsedAt: Date.now(),
            })
          );
        } catch (err) {
          console.error('[auth syncUserProfile error]', err);
          const readable = toReadableArabicError(
            err,
            'تعذّر إنشاء وحفظ معرّف حسابك. تحقق من الاتصال وحاول مجددًا.'
          );
          setProfileSyncError(readable);
          notify(readable);
        }
      } else {
        setUserProfile(null);
        setShowChangeNumericIdModal(false);
        setProfileSyncError(null);
        setAppSettings(DEFAULT_APP_SETTINGS);
        setBlocks([]);
        setBlockedServers([]);
        setFriendPresenceMap({});
        setServerActiveCounts({});
        setMemberVolumes({});
        setUserMemes([]);
        setUserSounds([]);
        setServerSounds([]);
        setMemberships([]);
        setMembershipsLoaded(false);
        setSelectedServerId(null);
        setActiveServer(null);
        setChannelsByServer({});
        setSelectedChannelId(null);
        setMembers([]);
        setBans([]);
        setChannelAccessRequests([]);
        setServerMusicState(null);
        setMessages([]);
        setVoiceChannelMessages([]);
        setPlusLinkUrl('');
        setPlusLinkTitle('');
        setPlusLinkError(null);
        setFriends([]);
        setIncomingRequests([]);
        setOutgoingRequests([]);
        setDmThreads({});
        setSelectedFriendUid(null);
        setDmMessages([]);
        setNotifications([]);
        setReadStates({});
        setActivePrivateCalls([]);
        setActivePrivateCallsLoaded(false);
        setCallLiveParticipantsMap({});
        setDismissedCallIds(new Set());
        dismissedCallIdsRef.current = new Set();
        autoMissedCallIdsRef.current.clear();
        convertedMissedNotifIdsRef.current.clear();
        setIncomingCallerProfiles({});
        setShowAddCallParticipant(false);
        setIsVoiceChatHidden(false);
        setDetachedStream(null);
        setOwnedServerMembersMap({});
        stopIncomingRingtone();
        setContextMenuState(null);
        initializedChannelMsgsKeyRef.current = null;
        seenChannelMsgIdsRef.current.clear();
        initializedDmMsgsKeyRef.current = null;
        seenDmMsgIdsRef.current.clear();
        initializedNotifsRef.current = false;
        seenNotifIdsRef.current.clear();
        initializedIncomingReqRef.current = false;
        seenIncomingReqIdsRef.current.clear();
        notifiedFriendReqFromUidsRef.current.clear();
        syncingProfileRef.current = false;
        notifiedCallIdsRef.current.clear();
        fetchedCallerProfileUidsRef.current.clear();
        recentlyCreatedServersRef.current.clear();
        prevChannelCountsRef.current = {};
      }
    });
    return () => unsub();
  }, [notify]);

  // Listen to live user profile (keeps 10-digit ID, displayName, and avatar updated permanently)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (!snap.exists()) {
          if (!syncingProfileRef.current) {
            syncingProfileRef.current = true;
            syncUserProfile(user)
              .then((prof) => setUserProfile(prof))
              .catch((err) => console.error('[profile self-heal error]', err))
              .finally(() => {
                syncingProfileRef.current = false;
              });
          }
          return;
        }
        const prof = snap.data() as UserProfile;
        setUserProfile(prof);
        if (!prof.numericId && !syncingProfileRef.current) {
          syncingProfileRef.current = true;
          syncUserProfile(user)
            .then((repaired) => setUserProfile(repaired))
            .catch((err) => console.error('[numericId self-heal error]', err))
            .finally(() => {
              syncingProfileRef.current = false;
            });
        }
        setRecentAccounts(
          saveRecentAccountEntry({
            uid: user.uid,
            numericId: prof.numericId,
            displayName: prof.displayName,
            email: user.email || undefined,
            photoURL: prof.photoURL,
            lastUsedAt: Date.now(),
          })
        );
      },
      (err) => {
        console.error('[profile snapshot error]', err);
      }
    );
    return () => unsub();
  }, [authReady, user]);

  // Listen to custom app settings (app name + background customization)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid, 'settings', 'app'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<AppSettings>;
          setAppSettings({
            ...DEFAULT_APP_SETTINGS,
            ...data,
          });
        } else {
          setAppSettings(DEFAULT_APP_SETTINGS);
        }
      },
      () => {}
    );
    return () => unsub();
  }, [authReady, user]);

  // Listen to audio settings (noise suppression & mic deviceId)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid, 'settings', 'audio'),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as Partial<AudioSettings>;
        const next: AudioSettings = {
          noiseSuppression:
            data.noiseSuppression === undefined ? true : Boolean(data.noiseSuppression),
          micDeviceId: typeof data.micDeviceId === 'string' ? data.micDeviceId : '',
        };
        setAudioSettings(next);
        try {
          localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota issues
        }
      },
      () => {}
    );
    return () => unsub();
  }, [authReady, user]);

  // Listen to user blocks (blocked users + blocked friends)
  useEffect(() => {
    if (!authReady || !user) return;
    const q = query(collection(db, 'users', user.uid, 'blocks'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => setBlocks(snap.docs.map((d) => d.data() as UserBlock)),
      () => {}
    );
    return () => unsub();
  }, [authReady, user]);

  // Listen to user's blocked servers list
  useEffect(() => {
    if (!authReady || !user) return;
    const q = query(
      collection(db, 'users', user.uid, 'blockedServers'),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => setBlockedServers(snap.docs.map((d) => d.data() as BlockedServer)),
      () => {}
    );
    return () => unsub();
  }, [authReady, user]);

  // Listen to per-user local volume preferences (0% to 200%)
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = onSnapshot(
      collection(db, 'users', user.uid, 'memberVolumes'),
      (snap) => {
        const next: Record<string, number> = {};
        snap.docs.forEach((d) => {
          const mv = d.data() as MemberVolume;
          next[mv.targetUid] = mv.volume;
        });
        setMemberVolumes(next);
      },
      () => {}
    );
    return () => unsub();
  }, [authReady, user]);

  // Listen to user's personal memes library (up to 30)
  useEffect(() => {
    if (!authReady || !user) return;
    const q = query(collection(db, 'users', user.uid, 'memes'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => setUserMemes(snap.docs.map((d) => d.data() as UserMeme)),
      () => {}
    );
    return () => unsub();
  }, [authReady, user]);

  // Listen to user's personal soundboard clips (up to 30, <= 10s each)
  useEffect(() => {
    if (!authReady || !user) return;
    const q = query(collection(db, 'users', user.uid, 'sounds'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => setUserSounds(snap.docs.map((d) => d.data() as SoundClip)),
      () => {}
    );
    return () => unsub();
  }, [authReady, user]);

  // Automatically open Join Modal when signed in with ?invite=CODE
  useEffect(() => {
    if (authReady && user && pendingInviteCode) {
      setShowJoinModal(true);
    }
  }, [authReady, user, pendingInviteCode]);

  // Automatically open Profile Card when signed in with ?profile=ID
  useEffect(() => {
    if (!authReady || !user || !pendingProfileId) return;
    let active = true;
    resolveUserTarget(pendingProfileId)
      .then((found) => {
        if (!active) return;
        if (found) {
          setProfileCardTarget(found);
        } else {
          notify('لم يتم العثور على ملف شخصي بهذا الرابط.');
        }
      })
      .catch((err) => {
        if (!active) return;
        notify(toReadableArabicError(err, 'تعذّر فتح رابط الملف الشخصي.'));
      })
      .finally(() => {
        if (!active) return;
        setPendingProfileId(null);
        if (window.location.search.includes('profile=')) {
          window.history.replaceState({}, '', '/');
        }
      });
    return () => {
      active = false;
    };
  }, [authReady, user, pendingProfileId, notify]);

  // Listen to user's server memberships (query without server-side orderBy so pending/missing joinedAt docs are never omitted)
  useEffect(() => {
    if (!authReady || !user) return;
    const path = `users/${user.uid}/memberships`;
    const membershipsQuery = collection(db, 'users', user.uid, 'memberships');

    const unsub = onSnapshot(
      membershipsQuery,
      (snapshot) => {
        const now = Date.now();
        const serverMap = new Map<string, UserMembership>();

        snapshot.docs.forEach((d) => {
          const data = d.data() as Partial<UserMembership>;
          const srvId = data.serverId || d.id;
          if (!srvId) return;
          recentlyCreatedServersRef.current.delete(srvId);
          serverMap.set(srvId, {
            serverId: srvId,
            userId: data.userId || user.uid,
            serverName: data.serverName || 'سيرفر',
            serverIconColor: data.serverIconColor || '#5865F2',
            coverImage: data.coverImage,
            role: data.role || 'member',
            kicked: Boolean(data.kicked),
            joinedAt: data.joinedAt ?? null,
          });
        });

        recentlyCreatedServersRef.current.forEach((entry, srvId) => {
          if (entry.expiresAt <= now) {
            recentlyCreatedServersRef.current.delete(srvId);
            return;
          }
          if (!serverMap.has(srvId)) {
            serverMap.set(srvId, entry.membership);
          }
        });

        const list = Array.from(serverMap.values()).sort((a, b) => {
          const aMs =
            a.joinedAt && typeof a.joinedAt.toMillis === 'function'
              ? a.joinedAt.toMillis()
              : Number.MAX_SAFE_INTEGER;
          const bMs =
            b.joinedAt && typeof b.joinedAt.toMillis === 'function'
              ? b.joinedAt.toMillis()
              : Number.MAX_SAFE_INTEGER;
          return aMs - bMs;
        });

        setMemberships(list);
        setMembershipsLoaded(true);

        setSelectedServerId((prev) => {
          if (
            prev &&
            (list.some((m) => m.serverId === prev) || recentlyCreatedServersRef.current.has(prev))
          ) {
            return prev;
          }
          const firstActive = list.find((m) => !m.kicked);
          return firstActive ? firstActive.serverId : list[0]?.serverId ?? null;
        });
      },
      (error) => {
        setMembershipsLoaded(true);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return () => unsub();
  }, [authReady, user]);

  // Listen to user's notification settings
  useEffect(() => {
    if (!authReady || !user) return;
    const settingsRef = doc(db, 'users', user.uid, 'settings', 'notifications');
    const unsub = onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<NotificationSettings>;
          setNotificationSettings({
            ...DEFAULT_NOTIFICATION_SETTINGS,
            ...data,
            mutedServerIds: data.mutedServerIds || [],
            mutedChannelIds: data.mutedChannelIds || [],
            mutedDmIds: data.mutedDmIds || [],
          });
        } else {
          setNotificationSettings(DEFAULT_NOTIFICATION_SETTINGS);
        }
      },
      () => {}
    );
    return () => unsub();
  }, [authReady, user]);

  // Listen to user's readStates
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = onSnapshot(
      collection(db, 'users', user.uid, 'readStates'),
      (snapshot) => {
        const next: Record<string, ReadState> = {};
        snapshot.docs.forEach((d) => {
          const rs = d.data() as ReadState;
          next[rs.targetId] = rs;
        });
        setReadStates(next);
      },
      () => {}
    );
    return () => unsub();
  }, [authReady, user]);

  const blockedUids = useMemo(() => new Set(blocks.map((b) => b.uid)), [blocks]);
  const blockedUidsRef = useRef(blockedUids);
  useEffect(() => {
    blockedUidsRef.current = blockedUids;
  }, [blockedUids]);

  // Listen to user's notifications in real time (sort client-side so pending server timestamps never drop docs)
  useEffect(() => {
    if (!authReady || !user) return;
    const notifCol = collection(db, 'users', user.uid, 'notifications');
    const unsub = onSnapshot(
      notifCol,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => d.data() as UserNotification)
          .sort((a, b) => {
            const aMs =
              a.createdAt && typeof a.createdAt.toMillis === 'function'
                ? a.createdAt.toMillis()
                : Date.now();
            const bMs =
              b.createdAt && typeof b.createdAt.toMillis === 'function'
                ? b.createdAt.toMillis()
                : Date.now();
            return bMs - aMs;
          })
          .slice(0, 50);
        setNotifications(list);

        if (!initializedNotifsRef.current) {
          list.forEach((n) => seenNotifIdsRef.current.add(n.id));
          initializedNotifsRef.current = true;
          return;
        }

        snapshot.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const n = change.doc.data() as UserNotification;
          if (seenNotifIdsRef.current.has(n.id)) return;
          seenNotifIdsRef.current.add(n.id);
          if (n.read) return;
          if (blockedUidsRef.current.has(n.fromUid)) return;

          const curSettings = notificationSettingsRef.current;
          if (n.type === 'friend_request') {
            if (!curSettings.enableFriendRequests) return;
            if (notifiedFriendReqFromUidsRef.current.has(n.fromUid)) return;
            notifiedFriendReqFromUidsRef.current.add(n.fromUid);
          }
          if (n.type === 'server_invite' && !curSettings.enableServerInvites) return;
          if (n.type === 'call_invite') {
            if (!n.callId) return;
            if (activePrivateCallIdRef.current === n.callId) return;
            if (dismissedCallIdsRef.current.has(n.callId)) return;
            const ageMs =
              n.createdAt && typeof n.createdAt.toMillis === 'function'
                ? Date.now() - n.createdAt.toMillis()
                : 0;
            if (ageMs > APP_LIMITS.CALL_RING_TTL_MS) return;
          }
          if (n.type === 'missed_call') return;
          if (n.type === 'dm_message') {
            if (!curSettings.enableDirectMessages) return;
            if (n.dmId && curSettings.mutedDmIds.includes(n.dmId)) return;
            if (viewModeRef.current === 'friends' && selectedFriendUidRef.current === n.fromUid) return;
          }

          notify(`${n.title}: ${n.body}`);
          triggerBrowserNotification(n.title, n.body);
          if (n.type !== 'call_invite') {
            playNotificationSound(n.type === 'dm_message' ? 'message' : 'request');
          }
          if (n.type === 'call_invite' && n.callId) {
            showNativeCallNotification({
              title: n.title,
              body: n.body,
              callId: n.callId,
              onClick: () => {
                if (n.callId && !dismissedCallIdsRef.current.has(n.callId)) {
                  setPendingCallId(n.callId);
                }
              },
            });
          }
        });
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/notifications`);
        } catch (wrapped) {
          notify(toReadableArabicError(wrapped, 'تعذّر تحميل الإشعارات'));
        }
      }
    );
    return () => unsub();
  }, [authReady, user, notify, triggerBrowserNotification]);

  // Register FCM messaging service worker & foreground listener (no permission popup on boot)
  useEffect(() => {
    if (!authReady || !user) return;
    let cancelled = false;
    let unsubFg = () => {};
    ensureMessagingServiceWorker().then(() => {
      if (cancelled) return;
      if (typeof Notification !== 'undefined') {
        setPushPermission(Notification.permission);
        if (Notification.permission === 'granted') {
          registerFcmForUser(user.uid).catch(() => {});
        }
      }
    });
    subscribeForegroundFcm((payload) => {
      const title = payload.notification?.title || payload.data?.title || FIXED_APP_NAME;
      const body = payload.notification?.body || payload.data?.body || '';
      const callId = payload.data?.callId;
      if (callId && dismissedCallIdsRef.current.has(callId)) return;
      if (body) notify(`${title}: ${body}`);
      if (callId) {
        showNativeCallNotification({
          title,
          body,
          callId,
          onClick: () => {
            if (!dismissedCallIdsRef.current.has(callId)) {
              setPendingCallId(callId);
            }
          },
        });
      }
    }).then((unsub) => {
      if (cancelled) {
        unsub();
      } else {
        unsubFg = unsub;
      }
    });

    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OPEN_CALL' && typeof event.data.callId === 'string' && event.data.callId) {
        if (!dismissedCallIdsRef.current.has(event.data.callId)) {
          setPendingCallId(event.data.callId);
        }
      }
    };
    const swContainer = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined;
    swContainer?.addEventListener('message', onSwMessage);

    return () => {
      cancelled = true;
      unsubFg();
      swContainer?.removeEventListener('message', onSwMessage);
    };
  }, [authReady, user, notify]);

  // Maintain user online presence heartbeat (only marks offline on unmount/signout/pagehide)
  useEffect(() => {
    if (!authReady || !user) return;
    const currentServer =
      viewModeRef.current === 'servers' ? selectedServerIdRef.current || undefined : undefined;
    setUserPresence({ uid: user.uid, online: true, activeServerId: currentServer });
    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        setUserPresence({
          uid: user.uid,
          online: true,
          activeServerId:
            viewModeRef.current === 'servers' ? selectedServerIdRef.current || undefined : undefined,
        });
      }
      setPresenceTick(Date.now());
    }, 45_000);

    const onVisibility = () => {
      setUserPresence({
        uid: user.uid,
        online: document.visibilityState !== 'hidden',
        activeServerId:
          viewModeRef.current === 'servers' ? selectedServerIdRef.current || undefined : undefined,
      });
    };
    const onPageHide = () => {
      setUserPresence({ uid: user.uid, online: false });
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      setUserPresence({ uid: user.uid, online: false });
    };
  }, [authReady, user]);

  // Sync activeServerId in presence without setting online:false on tab switches
  useEffect(() => {
    if (!authReady || !user) return;
    const activeSrv = viewMode === 'servers' ? selectedServerId || undefined : undefined;
    setUserPresence({ uid: user.uid, online: true, activeServerId: activeSrv });
  }, [authReady, user, viewMode, selectedServerId]);

  // Listen to online presence of each friend
  const friendUidsKey = useMemo(
    () =>
      friends
        .map((f) => f.uid)
        .sort()
        .join(','),
    [friends]
  );

  useEffect(() => {
    if (!authReady || !user || friends.length === 0) {
      setFriendPresenceMap({});
      return;
    }
    const unsubs = friends.map((f) =>
      onSnapshot(
        doc(db, 'presence', f.uid),
        (snap) => {
          setFriendPresenceMap((prev) => {
            if (!snap.exists()) {
              const copy = { ...prev };
              delete copy[f.uid];
              return copy;
            }
            return { ...prev, [f.uid]: snap.data() as UserPresence };
          });
        },
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [authReady, user, friendUidsKey]);

  const onlineFriendUids = useMemo(() => {
    const set = new Set<string>();
    friends.forEach((f) => {
      const p = friendPresenceMap[f.uid];
      if (!p || !p.online) return;
      const seenMs = p.lastSeenAt ? p.lastSeenAt.toMillis() : presenceTick;
      if (presenceTick - seenMs < APP_LIMITS.PRESENCE_STALE_MS) {
        set.add(f.uid);
      }
    });
    return set;
  }, [friends, friendPresenceMap, presenceTick]);

  const dismissCallIds = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const next = new Set(dismissedCallIdsRef.current);
      let changed = false;
      ids.forEach((id) => {
        if (id && !next.has(id)) {
          next.add(id);
          changed = true;
        }
      });
      if (!changed) return;
      dismissedCallIdsRef.current = next;
      setDismissedCallIds(next);
      if (user) {
        saveDismissedCallIds(user.uid, next);
      }
    },
    [user]
  );

  // Listen to incoming / active private 1-on-1 & mini-community calls
  useEffect(() => {
    if (!authReady || !user) {
      setActivePrivateCalls([]);
      setActivePrivateCallsLoaded(false);
      setCallLiveParticipantsMap({});
      return;
    }
    setActivePrivateCallsLoaded(false);
    setCallLiveParticipantsMap({});
    const q = query(
      collection(db, 'privateCalls'),
      where('invitedUids', 'array-contains', user.uid),
      where('status', '==', 'active')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PrivateCall);
        setCallClockMs(Date.now());
        setActivePrivateCalls(list);
        setActivePrivateCallsLoaded(true);
      },
      () => {
        setActivePrivateCalls([]);
        setActivePrivateCallsLoaded(true);
      }
    );
    return () => unsub();
  }, [authReady, user]);

  // Periodically advance call freshness clock while active calls exist so expired calls stop ringing
  useEffect(() => {
    if (activePrivateCalls.length === 0) return;
    const timer = window.setInterval(() => {
      setCallClockMs(Date.now());
    }, 5000);
    return () => window.clearInterval(timer);
  }, [activePrivateCalls.length]);

  // Verify live remote participants inside candidate fresh incoming calls so stale/abandoned calls never ring
  const candidateIncomingCallsKey = useMemo(() => {
    if (!user) return '';
    return activePrivateCalls
      .filter((c) => {
        if (c.status !== 'active' || c.creatorId === user.uid) return false;
        if (dismissedCallIds.has(c.id)) return false;
        if ((c.declinedUids || []).includes(user.uid)) return false;
        if (c.id === privateCall.activeCallId || c.id === privateCall.joiningCallId) return false;
        const tsMs =
          c.updatedAt && typeof c.updatedAt.toMillis === 'function'
            ? c.updatedAt.toMillis()
            : c.createdAt && typeof c.createdAt.toMillis === 'function'
            ? c.createdAt.toMillis()
            : 0;
        return tsMs === 0 || callClockMs - tsMs <= APP_LIMITS.CALL_RING_TTL_MS;
      })
      .map((c) => c.id)
      .sort()
      .join(',');
  }, [
    activePrivateCalls,
    user,
    dismissedCallIds,
    privateCall.activeCallId,
    privateCall.joiningCallId,
    callClockMs,
  ]);

  useEffect(() => {
    if (!authReady || !user || !candidateIncomingCallsKey) {
      setCallLiveParticipantsMap({});
      return;
    }
    const callIds = candidateIncomingCallsKey.split(',').filter(Boolean);
    const unsubs = callIds.map((callId) =>
      onSnapshot(
        collection(db, 'privateCalls', callId, 'participants'),
        (snap) => {
          const remoteCount = snap.docs.filter((d) => d.id !== user.uid).length;
          setCallLiveParticipantsMap((prev) => ({
            ...prev,
            [callId]: { loaded: true, remoteCount },
          }));
        },
        () => {
          setCallLiveParticipantsMap((prev) => ({
            ...prev,
            [callId]: { loaded: true, remoteCount: 0 },
          }));
        }
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [authReady, user, candidateIncomingCallsKey]);

  // Resolve creator profiles for incoming private calls
  useEffect(() => {
    if (!authReady || !user || activePrivateCalls.length === 0) return;
    const missingCreatorIds = Array.from(
      new Set(
        activePrivateCalls
          .map((c) => c.creatorId)
          .filter((uid) => uid !== user.uid && !fetchedCallerProfileUidsRef.current.has(uid))
      )
    );
    if (missingCreatorIds.length === 0) return;
    missingCreatorIds.forEach((uid) => fetchedCallerProfileUidsRef.current.add(uid));

    let cancelled = false;
    Promise.all(
      missingCreatorIds.map(async (uid) => {
        try {
          const snap = await getDoc(doc(db, 'users', uid));
          return snap.exists() ? (snap.data() as UserProfile) : null;
        } catch {
          return null;
        }
      })
    ).then((profiles) => {
      if (cancelled) return;
      const updates: Record<string, UserProfile> = {};
      profiles.forEach((p) => {
        if (p) updates[p.uid] = p;
      });
      if (Object.keys(updates).length > 0) {
        setIncomingCallerProfiles((prev) => ({ ...prev, ...updates }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, user, activePrivateCalls]);

  // Only genuinely LIVE incoming calls (fresh heartbeat/timestamp AND live remote caller connected) may ring
  const liveIncomingCalls = useMemo(() => {
    if (!user) return [];
    return activePrivateCalls.filter((c) => {
      if (c.status !== 'active') return false;
      if (c.creatorId === user.uid) return false;
      if (c.id === privateCall.activeCallId || c.id === privateCall.joiningCallId) return false;
      if (dismissedCallIds.has(c.id)) return false;
      if ((c.declinedUids || []).includes(user.uid)) return false;
      if (blockedUids.has(c.creatorId)) return false;
      const tsMs =
        c.updatedAt && typeof c.updatedAt.toMillis === 'function'
          ? c.updatedAt.toMillis()
          : c.createdAt && typeof c.createdAt.toMillis === 'function'
          ? c.createdAt.toMillis()
          : 0;
      if (tsMs === 0 || callClockMs - tsMs > APP_LIMITS.CALL_RING_TTL_MS) return false;
      const liveInfo = callLiveParticipantsMap[c.id];
      return Boolean(liveInfo?.loaded && liveInfo.remoteCount > 0);
    });
  }, [
    activePrivateCalls,
    privateCall.activeCallId,
    privateCall.joiningCallId,
    dismissedCallIds,
    blockedUids,
    callClockMs,
    callLiveParticipantsMap,
    user,
  ]);

  const liveIncomingCallIds = useMemo(
    () => new Set(liveIncomingCalls.map((c) => c.id)),
    [liveIncomingCalls]
  );

  // Auto-mark stale offline/expired active calls as missed & convert stale call_invite notifications to missed_call
  useEffect(() => {
    if (!authReady || !user || !activePrivateCallsLoaded) return;

    activePrivateCalls.forEach((c) => {
      if (c.status !== 'active' || c.creatorId === user.uid) return;
      if (c.id === privateCall.activeCallId || c.id === privateCall.joiningCallId) return;
      const tsMs =
        c.updatedAt && typeof c.updatedAt.toMillis === 'function'
          ? c.updatedAt.toMillis()
          : c.createdAt && typeof c.createdAt.toMillis === 'function'
          ? c.createdAt.toMillis()
          : 0;
      if (tsMs === 0) return;
      const ageMs = callClockMs - tsMs;
      const liveInfo = callLiveParticipantsMap[c.id];
      const isExpired =
        ageMs > APP_LIMITS.CALL_RING_TTL_MS ||
        Boolean(liveInfo?.loaded && liveInfo.remoteCount === 0 && ageMs > 12_000);
      if (isExpired && !autoMissedCallIdsRef.current.has(c.id)) {
        autoMissedCallIdsRef.current.add(c.id);
        closeNativeCallNotifications(c.id);
        markPrivateCallMissed({ callId: c.id }).catch(() => {});
      }
    });

    const staleMissedNotifs: UserNotification[] = [];
    const staleDeclinedNotifs: UserNotification[] = [];

    notifications.forEach((n) => {
      if (n.type !== 'call_invite') return;
      if (convertedMissedNotifIdsRef.current.has(n.id)) return;
      const cid = n.callId || '';
      if (cid && (cid === privateCall.activeCallId || cid === privateCall.joiningCallId)) return;

      if (cid && dismissedCallIdsRef.current.has(cid)) {
        convertedMissedNotifIdsRef.current.add(n.id);
        staleDeclinedNotifs.push(n);
        return;
      }

      const matchingCall = cid ? activePrivateCalls.find((c) => c.id === cid) : undefined;
      if (!matchingCall) {
        const notifTs =
          n.createdAt && typeof n.createdAt.toMillis === 'function'
            ? n.createdAt.toMillis()
            : 0;
        const notifAgeMs = notifTs > 0 ? callClockMs - notifTs : 999_999;
        if (notifAgeMs > 5_000) {
          convertedMissedNotifIdsRef.current.add(n.id);
          if (cid) closeNativeCallNotifications(cid);
          staleMissedNotifs.push(n);
        }
        return;
      }

      if ((matchingCall.declinedUids || []).includes(user.uid)) {
        convertedMissedNotifIdsRef.current.add(n.id);
        closeNativeCallNotifications(matchingCall.id);
        staleDeclinedNotifs.push(n);
        return;
      }

      const callTs =
        matchingCall.updatedAt && typeof matchingCall.updatedAt.toMillis === 'function'
          ? matchingCall.updatedAt.toMillis()
          : matchingCall.createdAt && typeof matchingCall.createdAt.toMillis === 'function'
          ? matchingCall.createdAt.toMillis()
          : 0;
      const callAgeMs = callTs > 0 ? callClockMs - callTs : 0;
      const liveInfo = callLiveParticipantsMap[matchingCall.id];
      const isCallDead =
        (callTs > 0 && callAgeMs > APP_LIMITS.CALL_RING_TTL_MS) ||
        Boolean(liveInfo?.loaded && liveInfo.remoteCount === 0 && callAgeMs > 12_000);
      if (isCallDead) {
        convertedMissedNotifIdsRef.current.add(n.id);
        closeNativeCallNotifications(matchingCall.id);
        staleMissedNotifs.push(n);
      }
    });

    if (staleMissedNotifs.length > 0) {
      markCallNotificationsAsMissedOrDeclined({
        uid: user.uid,
        notifications: staleMissedNotifs,
        mode: 'missed',
      }).catch(() => {});
    }
    if (staleDeclinedNotifs.length > 0) {
      markCallNotificationsAsMissedOrDeclined({
        uid: user.uid,
        notifications: staleDeclinedNotifs,
        mode: 'declined',
      }).catch(() => {});
    }
  }, [
    authReady,
    user,
    activePrivateCallsLoaded,
    activePrivateCalls,
    callLiveParticipantsMap,
    callClockMs,
    notifications,
    privateCall.activeCallId,
    privateCall.joiningCallId,
  ]);

  // Active incoming call ringtone controller
  const incomingCall = useMemo(() => liveIncomingCalls[0] || null, [liveIncomingCalls]);

  useEffect(() => {
    if (incomingCall) {
      startIncomingRingtone();
    } else {
      stopIncomingRingtone();
    }
    return () => {
      stopIncomingRingtone();
    };
  }, [incomingCall?.id]);

  // Listen to channels of ALL non-kicked joined servers (for instant unread counts & alerts)
  const activeMembershipsKey = useMemo(
    () =>
      memberships
        .filter((m) => !m.kicked)
        .map((m) => m.serverId)
        .sort()
        .join(','),
    [memberships]
  );

  useEffect(() => {
    if (!authReady || !user) return;
    const activeList = memberships.filter((m) => !m.kicked);
    if (activeList.length === 0) {
      setChannelsByServer({});
      return;
    }

    const unsubs = activeList.map((m) => {
      const isPrivileged = m.role === 'owner' || m.role === 'vip';
      const q = isPrivileged
        ? collection(db, 'servers', m.serverId, 'channels')
        : query(
            collection(db, 'servers', m.serverId, 'channels'),
            where('visibility', 'in', ['public', 'private'])
          );
      return onSnapshot(
        q,
        (snapshot) => {
          const list = snapshot.docs
            .map((d) => d.data() as TextChannel)
            .sort((a, b) => {
              const aMs =
                a.createdAt && typeof a.createdAt.toMillis === 'function'
                  ? a.createdAt.toMillis()
                  : Number.MAX_SAFE_INTEGER;
              const bMs =
                b.createdAt && typeof b.createdAt.toMillis === 'function'
                  ? b.createdAt.toMillis()
                  : Number.MAX_SAFE_INTEGER;
              return aMs - bMs;
            });
          if (list.length === 0 && recentlyCreatedServersRef.current.has(m.serverId)) {
            return;
          }
          setChannelsByServer((prev) => ({
            ...prev,
            [m.serverId]: list,
          }));

          // Trigger real-time notification on newly arrived server channel messages
          list.forEach((ch) => {
            if (ch.type === 'voice') return;
            const count = ch.messageCount || 0;
            const prevCount = prevChannelCountsRef.current[ch.id];
            prevChannelCountsRef.current[ch.id] = count;

            if (prevCount === undefined || count <= prevCount) return;
            if (!ch.lastMessageSenderId || ch.lastMessageSenderId === user.uid) return;
            if (blockedUidsRef.current.has(ch.lastMessageSenderId)) return;

            const isFocused =
              viewModeRef.current === 'servers' &&
              selectedServerIdRef.current === ch.serverId &&
              selectedChannelIdRef.current === ch.id;
            if (isFocused) return;

            const curSettings = notificationSettingsRef.current;
            if (!curSettings.enableServerMessages) return;
            if (curSettings.mutedServerIds.includes(ch.serverId)) return;
            if (curSettings.mutedChannelIds.includes(ch.id)) return;

            const title = `${m.serverName} · #${ch.name}`;
            const body = `${ch.lastMessageSenderName || 'عضو'}: ${ch.lastMessageText || 'رسالة جديدة'}`;
            notify(`${title} — ${body}`);
            triggerBrowserNotification(title, body);
            playNotificationSound('message');
          });
        },
        () => {
          // Gracefully ignore if membership was revoked concurrently
        }
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, activeMembershipsKey, notify, triggerBrowserNotification]);

  const blockedServerIds = useMemo(
    () => new Set(blockedServers.map((s) => s.serverId)),
    [blockedServers]
  );

  const visibleMemberships = useMemo(
    () => memberships.filter((m) => !blockedServerIds.has(m.serverId)),
    [memberships, blockedServerIds]
  );

  // Maintain activePresence on whichever server the user is actively viewing or connected to via voice
  const activePresenceServerId = useMemo(() => {
    if (voice.activeVoice?.serverId) return voice.activeVoice.serverId;
    if (viewMode === 'servers' && selectedServerId) {
      const mem = memberships.find((m) => m.serverId === selectedServerId);
      if (mem && !mem.kicked && !blockedServerIds.has(mem.serverId)) return selectedServerId;
    }
    return null;
  }, [voice.activeVoice?.serverId, viewMode, selectedServerId, memberships, blockedServerIds]);

  useEffect(() => {
    if (!authReady || !user || !activePresenceServerId) return;
    const inVoice = Boolean(voice.activeVoice?.serverId === activePresenceServerId);
    setServerActivePresence({ serverId: activePresenceServerId, uid: user.uid, inVoice });
    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        setServerActivePresence({ serverId: activePresenceServerId, uid: user.uid, inVoice });
      }
    }, 45_000);
    return () => {
      window.clearInterval(interval);
      clearServerActivePresence({ serverId: activePresenceServerId, uid: user.uid });
    };
  }, [authReady, user, activePresenceServerId, voice.activeVoice?.serverId]);

  // Listen to activePresence count per joined non-kicked server (displayed as badge on HomeScreen)
  useEffect(() => {
    if (!authReady || !user) {
      setServerActiveCounts({});
      return;
    }
    const activeList = visibleMemberships.filter((m) => !m.kicked);
    if (activeList.length === 0) {
      setServerActiveCounts({});
      return;
    }
    const unsubs = activeList.map((m) =>
      onSnapshot(
        collection(db, 'servers', m.serverId, 'activePresence'),
        (snap) => {
          const now = Date.now();
          const count = snap.docs.filter((d) => {
            const p = d.data() as ServerActivePresence;
            if (!p.updatedAt) return true;
            return now - p.updatedAt.toMillis() < APP_LIMITS.PRESENCE_STALE_MS;
          }).length;
          setServerActiveCounts((prev) =>
            prev[m.serverId] === count ? prev : { ...prev, [m.serverId]: count }
          );
        },
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [authReady, user, activeMembershipsKey, blockedServers.length]);

  const selectedMembership = useMemo(
    () => memberships.find((m) => m.serverId === selectedServerId) || null,
    [memberships, selectedServerId]
  );

  const isSelectedServerActive = Boolean(
    selectedServerId &&
      selectedMembership &&
      !selectedMembership.kicked &&
      !blockedServerIds.has(selectedServerId)
  );

  // Sync selectedChannelId with channels of selectedServerId
  const channels = useMemo(
    () => (isSelectedServerActive && selectedServerId ? channelsByServer[selectedServerId] || [] : []),
    [channelsByServer, isSelectedServerActive, selectedServerId]
  );

  useEffect(() => {
    const textOnly = channels.filter((c) => c.type !== 'voice');
    setSelectedChannelId((prev) => {
      if (prev && textOnly.some((c) => c.id === prev)) return prev;
      return textOnly.length > 0 ? textOnly[0].id : null;
    });
  }, [channels]);

  // Listen to active server document (verify against server before removing stale membership)
  useEffect(() => {
    if (!authReady || !user || !isSelectedServerActive || !selectedServerId) {
      setActiveServer(null);
      return;
    }

    let cancelled = false;
    const serverRef = doc(db, 'servers', selectedServerId);
    const unsub = onSnapshot(
      serverRef,
      (snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          setActiveServer(snap.data() as ChatServer);
          return;
        }
        if (snap.metadata.fromCache || recentlyCreatedServersRef.current.has(selectedServerId)) {
          return;
        }
        getDocFromServer(serverRef)
          .then((serverSnap) => {
            if (cancelled) return;
            if (serverSnap.exists()) {
              setActiveServer(serverSnap.data() as ChatServer);
            } else {
              setActiveServer(null);
              removeStaleMembership({ serverId: selectedServerId, uid: user.uid }).catch(() => {});
            }
          })
          .catch(() => {
            // Keep state safe on transient offline/network errors
          });
      },
      () => {
        if (!cancelled && !recentlyCreatedServersRef.current.has(selectedServerId)) {
          setActiveServer(null);
        }
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, user, isSelectedServerActive, selectedServerId]);

  // Listen to active server's soundboard (up to 50 clips)
  useEffect(() => {
    if (!authReady || !user || !isSelectedServerActive || !selectedServerId) {
      setServerSounds([]);
      return;
    }
    const q = query(
      collection(db, 'servers', selectedServerId, 'sounds'),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => setServerSounds(snap.docs.map((d) => d.data() as SoundClip)),
      () => setServerSounds([])
    );
    return () => unsub();
  }, [authReady, user, isSelectedServerActive, selectedServerId]);

  // Listen to synchronized server Music Bot state
  useEffect(() => {
    if (!authReady || !user || !isSelectedServerActive || !selectedServerId) {
      setServerMusicState(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'servers', selectedServerId, 'music', 'state'),
      (snap) => {
        if (!snap.exists()) {
          setServerMusicState(null);
          return;
        }
        setServerMusicState(snap.data() as ServerMusicState);
      },
      () => setServerMusicState(null)
    );
    return () => unsub();
  }, [authReady, user, isSelectedServerActive, selectedServerId]);

  const textChannels = useMemo(
    () => channels.filter((c) => c.type !== 'voice'),
    [channels]
  );

  const voiceChannels = useMemo(
    () => channels.filter((c) => c.type === 'voice'),
    [channels]
  );

  const voiceChannelIdsKey = useMemo(
    () =>
      voiceChannels
        .map((v) => v.id)
        .sort()
        .join(','),
    [voiceChannels]
  );

  // Listen to active voice participants for every voice channel in the selected server
  useEffect(() => {
    if (!authReady || !user || !isSelectedServerActive || !selectedServerId || !voiceChannelIdsKey) {
      setVoiceParticipantsByChannel({});
      return;
    }

    const ids = voiceChannelIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map((vcId) => {
      const q = query(
        collection(db, 'servers', selectedServerId, 'channels', vcId, 'voiceParticipants'),
        orderBy('joinedAt', 'asc')
      );
      return onSnapshot(
        q,
        (snapshot) => {
          const list = snapshot.docs.map((d) => d.data() as VoiceParticipant);
          setVoiceParticipantsByChannel((prev) => ({
            ...prev,
            [vcId]: list,
          }));
        },
        () => {}
      );
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, user, isSelectedServerActive, selectedServerId, voiceChannelIdsKey]);

  // Listen to members of active server
  useEffect(() => {
    if (!authReady || !user || !isSelectedServerActive || !selectedServerId) {
      setMembers([]);
      return;
    }

    const q = collection(db, 'servers', selectedServerId, 'members');

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => d.data() as ServerMember)
          .sort((a, b) => {
            const aMs =
              a.joinedAt && typeof a.joinedAt.toMillis === 'function'
                ? a.joinedAt.toMillis()
                : Number.MAX_SAFE_INTEGER;
            const bMs =
              b.joinedAt && typeof b.joinedAt.toMillis === 'function'
                ? b.joinedAt.toMillis()
                : Number.MAX_SAFE_INTEGER;
            return aMs - bMs;
          });
        setMembers(list);
      },
      () => {
        setMembers([]);
      }
    );

    return () => unsub();
  }, [authReady, user, isSelectedServerActive, selectedServerId]);

  const isServerOwner = Boolean(user && activeServer && activeServer.ownerId === user.uid);
  const myMemberRecord = useMemo(
    () => members.find((m) => m.uid === user?.uid) || null,
    [members, user?.uid]
  );
  const myMemberRole: MemberRole = isServerOwner
    ? 'owner'
    : myMemberRecord?.role || (selectedMembership?.role as MemberRole) || 'member';
  const isServerVip = !isServerOwner && myMemberRole === 'vip';
  const isServerPrivileged = isServerOwner || isServerVip;
  const myVipPermissions = useMemo(
    () => resolveVipPermissions(myMemberRole, myMemberRecord?.vipPermissions),
    [myMemberRole, myMemberRecord?.vipPermissions]
  );
  const canBanMembers = myVipPermissions.banMembers;
  const canKickMembers = myVipPermissions.kickMembers;
  const canModerateVoice = myVipPermissions.moderateVoice;
  const canDeleteMessages = myVipPermissions.deleteMessages;
  const canManageChannels = myVipPermissions.manageChannels;
  const canManageServer = myVipPermissions.manageServer;
  const canManageSounds = myVipPermissions.manageSounds;
  const canRemoveMembers = canKickMembers || canBanMembers;

  // Listen to members of all servers owned by the user when inside Settings -> VIP permissions tab
  const ownedServerIdsKey = useMemo(
    () =>
      memberships
        .filter((m) => !m.kicked && m.role === 'owner')
        .map((m) => m.serverId)
        .sort()
        .join(','),
    [memberships]
  );

  useEffect(() => {
    if (!authReady || !user || viewMode !== 'settings' || !ownedServerIdsKey) {
      setOwnedServerMembersMap({});
      return;
    }
    const ids = ownedServerIdsKey.split(',').filter(Boolean);
    const unsubs = ids.map((srvId) =>
      onSnapshot(
        collection(db, 'servers', srvId, 'members'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ServerMember)
            .sort((a, b) => {
              const aMs =
                a.joinedAt && typeof a.joinedAt.toMillis === 'function'
                  ? a.joinedAt.toMillis()
                  : Number.MAX_SAFE_INTEGER;
              const bMs =
                b.joinedAt && typeof b.joinedAt.toMillis === 'function'
                  ? b.joinedAt.toMillis()
                  : Number.MAX_SAFE_INTEGER;
              return aMs - bMs;
            });
          setOwnedServerMembersMap((prev) => ({ ...prev, [srvId]: list }));
        },
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [authReady, user, viewMode, ownedServerIdsKey]);

  const ownedServersWithMembers = useMemo<OwnedServerVipGroup[]>(() => {
    return memberships
      .filter((m) => !m.kicked && m.role === 'owner')
      .map((m) => ({
        serverId: m.serverId,
        serverName: m.serverName,
        serverIconColor: m.serverIconColor,
        members:
          m.serverId === selectedServerId && members.length > 0
            ? members
            : ownedServerMembersMap[m.serverId] || [],
      }));
  }, [memberships, selectedServerId, members, ownedServerMembersMap]);

  // Listen to bans & channel access requests according to granular permissions
  useEffect(() => {
    if (!authReady || !user || !isSelectedServerActive || !selectedServerId || !canBanMembers) {
      setBans([]);
      return;
    }
    const q = query(
      collection(db, 'servers', selectedServerId, 'bans'),
      orderBy('createdAt', 'desc')
    );
    const unsubBans = onSnapshot(
      q,
      (snapshot) => {
        setBans(snapshot.docs.map((d) => d.data() as ServerBan));
      },
      () => setBans([])
    );
    return () => unsubBans();
  }, [authReady, user, isSelectedServerActive, selectedServerId, canBanMembers]);

  useEffect(() => {
    if (!authReady || !user || !isSelectedServerActive || !selectedServerId || !canManageChannels) {
      setChannelAccessRequests([]);
      return;
    }
    const reqQ = query(
      collection(db, 'servers', selectedServerId, 'channelAccessRequests'),
      orderBy('createdAt', 'desc')
    );
    const unsubReqs = onSnapshot(
      reqQ,
      (snapshot) => {
        setChannelAccessRequests(snapshot.docs.map((d) => d.data() as ChannelAccessRequest));
      },
      () => setChannelAccessRequests([])
    );
    return () => unsubReqs();
  }, [authReady, user, isSelectedServerActive, selectedServerId, canManageChannels]);

  const canAccessChannel = useCallback(
    (ch: TextChannel | null | undefined) => {
      if (!ch) return false;
      const vis = ch.visibility || 'public';
      if (vis === 'public') return true;
      if (isServerPrivileged) return true;
      if (!user) return false;
      return Boolean(
        ch.createdBy === user.uid ||
          ch.allowedUids?.includes(user.uid) ||
          ch.privilegedUids?.includes(user.uid)
      );
    },
    [isServerPrivileged, user]
  );

  const visibleTextChannels = useMemo(
    () => textChannels.filter((ch) => ch.visibility !== 'hidden' || canAccessChannel(ch)),
    [textChannels, canAccessChannel]
  );

  const visibleVoiceChannels = useMemo(
    () => voiceChannels.filter((vc) => vc.visibility !== 'hidden' || canAccessChannel(vc)),
    [voiceChannels, canAccessChannel]
  );

  // Listen to real-time messages of active channel (only if accessible)
  const selectedChannelObj = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) || null,
    [channels, selectedChannelId]
  );
  const canAccessSelectedChannel = canAccessChannel(selectedChannelObj);

  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !isSelectedServerActive ||
      !selectedServerId ||
      !selectedChannelId ||
      !canAccessSelectedChannel
    ) {
      setMessages([]);
      setMessagesLoading(false);
      return;
    }

    setMessagesLoading(true);
    const channelKey = `${selectedServerId}:${selectedChannelId}`;
    initializedChannelMsgsKeyRef.current = null;
    seenChannelMsgIdsRef.current.clear();

    const q = query(
      collection(db, 'servers', selectedServerId, 'channels', selectedChannelId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(150)
    );

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => d.data() as ChatMessage);
        setMessages(list);
        setMessagesLoading(false);

        if (initializedChannelMsgsKeyRef.current !== channelKey) {
          list.forEach((m) => seenChannelMsgIdsRef.current.add(m.id));
          initializedChannelMsgsKeyRef.current = channelKey;
          return;
        }

        const curSettings = notificationSettingsRef.current;
        const isMuted =
          !curSettings.enableServerMessages ||
          curSettings.mutedServerIds.includes(selectedServerId) ||
          curSettings.mutedChannelIds.includes(selectedChannelId);

        snapshot.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const m = change.doc.data() as ChatMessage;
          if (seenChannelMsgIdsRef.current.has(m.id)) return;
          seenChannelMsgIdsRef.current.add(m.id);
          if (m.senderId === user.uid) return;
          if (blockedUidsRef.current.has(m.senderId)) return;
          if (isMuted) return;

          const isMedia = Boolean(
            m.attachmentId || m.voiceNoteId || m.memeUrl || m.soundUrl || m.mediaLinkUrl
          );
          playNotificationSound(isMedia ? 'media' : 'message');
        });
      },
      () => {
        setMessagesLoading(false);
      }
    );

    return () => unsub();
  }, [
    authReady,
    user,
    isSelectedServerActive,
    selectedServerId,
    selectedChannelId,
    canAccessSelectedChannel,
  ]);

  // Listen to linked text chat messages of active voice channel
  useEffect(() => {
    if (!authReady || !user || !voice.activeVoice) {
      setVoiceChannelMessages([]);
      return;
    }
    const q = query(
      collection(
        db,
        'servers',
        voice.activeVoice.serverId,
        'channels',
        voice.activeVoice.channelId,
        'messages'
      ),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => setVoiceChannelMessages(snap.docs.map((d) => d.data() as ChatMessage)),
      () => setVoiceChannelMessages([])
    );
    return () => unsub();
  }, [authReady, user, voice.activeVoice]);

  // Friends listener (sort client-side so newly accepted friends with pending timestamps appear immediately)
  useEffect(() => {
    if (!authReady || !user) return;
    const friendsCol = collection(db, 'users', user.uid, 'friends');
    const unsub = onSnapshot(
      friendsCol,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => d.data() as UserFriend)
          .sort((a, b) => {
            const aMs =
              a.createdAt && typeof a.createdAt.toMillis === 'function'
                ? a.createdAt.toMillis()
                : Number.MAX_SAFE_INTEGER;
            const bMs =
              b.createdAt && typeof b.createdAt.toMillis === 'function'
                ? b.createdAt.toMillis()
                : Number.MAX_SAFE_INTEGER;
            return aMs - bMs;
          });
        setFriends(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/friends`);
        } catch (wrapped) {
          notify(toReadableArabicError(wrapped, 'تعذّر تحميل قائمة الأصدقاء'));
        }
      }
    );
    return () => unsub();
  }, [authReady, user, notify]);

  // Friend requests listeners (incoming + outgoing) + instant in-app alert guarantee
  useEffect(() => {
    if (!authReady || !user) return;
    const inQ = query(collection(db, 'friendRequests'), where('toUid', '==', user.uid));
    const outQ = query(collection(db, 'friendRequests'), where('fromUid', '==', user.uid));

    const unsubIn = onSnapshot(
      inQ,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as FriendRequest)
          .sort((a, b) => {
            const aMs =
              a.createdAt && typeof a.createdAt.toMillis === 'function'
                ? a.createdAt.toMillis()
                : Date.now();
            const bMs =
              b.createdAt && typeof b.createdAt.toMillis === 'function'
                ? b.createdAt.toMillis()
                : Date.now();
            return bMs - aMs;
          });
        setIncomingRequests(list);

        if (!initializedIncomingReqRef.current) {
          list.forEach((r) => seenIncomingReqIdsRef.current.add(r.id));
          initializedIncomingReqRef.current = true;
          const visible = list.filter((r) => !blockedUidsRef.current.has(r.fromUid));
          if (visible.length > 0 && notificationSettingsRef.current.enableFriendRequests) {
            const summary =
              visible.length === 1
                ? `لديك طلب صداقة وارد من ${visible[0].fromName}`
                : `لديك ${visible.length} طلبات صداقة واردة`;
            visible.forEach((r) => notifiedFriendReqFromUidsRef.current.add(r.fromUid));
            notify(summary);
          }
          return;
        }

        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const req = change.doc.data() as FriendRequest;
          if (seenIncomingReqIdsRef.current.has(req.id)) return;
          seenIncomingReqIdsRef.current.add(req.id);
          if (blockedUidsRef.current.has(req.fromUid)) return;
          if (!notificationSettingsRef.current.enableFriendRequests) return;
          if (notifiedFriendReqFromUidsRef.current.has(req.fromUid)) return;
          notifiedFriendReqFromUidsRef.current.add(req.fromUid);
          notify(`طلب صداقة جديد من ${req.fromName}`);
          triggerBrowserNotification('طلب صداقة جديد', `أرسل لك ${req.fromName} طلب صداقة`);
          playNotificationSound('request');
        });
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'friendRequests');
        } catch (wrapped) {
          notify(toReadableArabicError(wrapped, 'تعذّر تحميل طلبات الصداقة الواردة'));
        }
      }
    );
    const unsubOut = onSnapshot(
      outQ,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as FriendRequest)
          .sort((a, b) => {
            const aMs =
              a.createdAt && typeof a.createdAt.toMillis === 'function'
                ? a.createdAt.toMillis()
                : Date.now();
            const bMs =
              b.createdAt && typeof b.createdAt.toMillis === 'function'
                ? b.createdAt.toMillis()
                : Date.now();
            return bMs - aMs;
          });
        setOutgoingRequests(list);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'friendRequests');
        } catch (wrapped) {
          notify(toReadableArabicError(wrapped, 'تعذّر تحميل طلبات الصداقة المرسلة'));
        }
      }
    );

    return () => {
      unsubIn();
      unsubOut();
    };
  }, [authReady, user, notify, triggerBrowserNotification]);

  // DM threads listener
  useEffect(() => {
    if (!authReady || !user) return;
    const q = query(
      collection(db, 'directMessages'),
      where('participants', 'array-contains', user.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const next: Record<string, DirectMessageThread> = {};
        snap.docs.forEach((d) => {
          const thread = d.data() as DirectMessageThread;
          next[thread.id] = thread;
        });
        setDmThreads(next);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'directMessages')
    );
    return () => unsub();
  }, [authReady, user]);

  const selectedFriend = useMemo(
    () => friends.find((f) => f.uid === selectedFriendUid) || null,
    [friends, selectedFriendUid]
  );

  // Listen to active DM messages
  useEffect(() => {
    if (!authReady || !user || viewMode !== 'friends' || !selectedFriend) {
      setDmMessages([]);
      setDmLoading(false);
      return;
    }

    let cancelled = false;
    setDmLoading(true);
    const dmKey = selectedFriend.dmId;
    initializedDmMsgsKeyRef.current = null;
    seenDmMsgIdsRef.current.clear();

    ensureDirectMessageThread({ uid: user.uid, friendUid: selectedFriend.uid }).catch(() => {});
    refreshFriendProfile({ uid: user.uid, friend: selectedFriend }).catch(() => {});

    const q = query(
      collection(db, 'directMessages', dmKey, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(150)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (cancelled) return;
        const list = snap.docs.map((d) => d.data() as DirectMessage);
        setDmMessages(list);
        setDmLoading(false);

        if (initializedDmMsgsKeyRef.current !== dmKey) {
          list.forEach((m) => seenDmMsgIdsRef.current.add(m.id));
          initializedDmMsgsKeyRef.current = dmKey;
          return;
        }

        const curSettings = notificationSettingsRef.current;
        const isMuted =
          !curSettings.enableDirectMessages || curSettings.mutedDmIds.includes(dmKey);

        snap.docChanges().forEach((change) => {
          if (change.type !== 'added') return;
          const m = change.doc.data() as DirectMessage;
          if (seenDmMsgIdsRef.current.has(m.id)) return;
          seenDmMsgIdsRef.current.add(m.id);
          if (m.senderId === user.uid) return;
          if (blockedUidsRef.current.has(m.senderId)) return;
          if (isMuted) return;

          const isMedia = Boolean(
            m.attachmentId || m.voiceNoteId || m.memeUrl || m.soundUrl
          );
          playNotificationSound(isMedia ? 'media' : 'message');
        });
      },
      () => {
        if (!cancelled) setDmLoading(false);
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, user, viewMode, selectedFriend]);

  // Auto-mark active channel as read when viewing it
  const activeChannel = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) || null,
    [channels, selectedChannelId]
  );

  useEffect(() => {
    if (!user || viewMode !== 'servers' || !activeChannel || activeChannel.type === 'voice') return;
    const total = activeChannel.messageCount || 0;
    const currentRead = readStates[activeChannel.id]?.lastReadCount ?? -1;
    if (total > currentRead) {
      markTargetRead({ uid: user.uid, targetId: activeChannel.id, lastReadCount: total }).catch(
        () => {}
      );
    }
  }, [user, viewMode, activeChannel, readStates]);

  // Auto-mark active DM as read when viewing it
  useEffect(() => {
    if (!user || viewMode !== 'friends' || !selectedFriend) return;
    const thread = dmThreads[selectedFriend.dmId];
    if (!thread) return;
    const total = thread.messageCount || 0;
    const currentRead = readStates[selectedFriend.dmId]?.lastReadCount ?? -1;
    if (total > currentRead) {
      markTargetRead({ uid: user.uid, targetId: selectedFriend.dmId, lastReadCount: total }).catch(
        () => {}
      );
    }
  }, [user, viewMode, selectedFriend, dmThreads, readStates]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedChannelId]);

  // Compute unread counts
  const channelUnreadMap = useMemo(() => {
    const map: Record<string, number> = {};
    Object.values(channelsByServer).forEach((list) => {
      list.forEach((ch) => {
        if (ch.type === 'voice') return;
        if (viewMode === 'servers' && ch.id === selectedChannelId) {
          map[ch.id] = 0;
          return;
        }
        const total = ch.messageCount || 0;
        const read = readStates[ch.id]?.lastReadCount ?? 0;
        map[ch.id] = Math.max(0, total - read);
      });
    });
    return map;
  }, [channelsByServer, readStates, viewMode, selectedChannelId]);

  const serverUnreadMap = useMemo(() => {
    const map: Record<string, number> = {};
    Object.entries(channelsByServer).forEach(([srvId, list]) => {
      map[srvId] = list.reduce((sum, ch) => sum + (channelUnreadMap[ch.id] || 0), 0);
    });
    return map;
  }, [channelsByServer, channelUnreadMap]);

  const totalDmUnread = useMemo(() => {
    return friends.reduce((sum, f) => {
      if ((viewMode === 'friends' && selectedFriendUid === f.uid) || blockedUids.has(f.uid)) {
        return sum;
      }
      const total = dmThreads[f.dmId]?.messageCount || 0;
      const read = readStates[f.dmId]?.lastReadCount ?? 0;
      return sum + Math.max(0, total - read);
    }, 0);
  }, [friends, dmThreads, readStates, viewMode, selectedFriendUid, blockedUids]);

  const visibleIncomingRequests = useMemo(
    () => incomingRequests.filter((r) => !blockedUids.has(r.fromUid)),
    [incomingRequests, blockedUids]
  );

  const friendsBadgeCount = visibleIncomingRequests.length + totalDmUnread;
  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read && !blockedUids.has(n.fromUid)).length,
    [notifications, blockedUids]
  );

  const ownerMembers = useMemo(() => members.filter((m) => m.role === 'owner'), [members]);
  const vipMembers = useMemo(() => members.filter((m) => m.role === 'vip'), [members]);
  const regularMembers = useMemo(
    () => members.filter((m) => m.role !== 'owner' && m.role !== 'vip'),
    [members]
  );

  // Combined soundboard clips for voice + chat
  const allSoundClips = useMemo(
    () => [...serverSounds, ...userSounds],
    [serverSounds, userSounds]
  );

  // Visible channel messages (filter blocked senders locally)
  const visibleChannelMessages = useMemo(
    () => messages.filter((m) => !blockedUids.has(m.senderId)),
    [messages, blockedUids]
  );

  // Map uid -> voiceChannelId for members currently in voice in this server
  const memberVoiceChannelMap = useMemo(() => {
    const map: Record<string, string> = {};
    Object.entries(voiceParticipantsByChannel).forEach(([vcId, list]) => {
      list.forEach((p) => {
        map[p.uid] = vcId;
      });
    });
    return map;
  }, [voiceParticipantsByChannel]);

  const activeServerIds = useMemo(
    () => memberships.filter((m) => !m.kicked).map((m) => m.serverId),
    [memberships]
  );

  const currentDisplayName = user ? safeDisplayName(user, userProfile) : 'مستخدم';
  const currentPhotoURL = user ? safePhotoURL(user, userProfile) : '';

  const activeBgPreset = useMemo(
    () => BACKGROUND_PRESETS.find((p) => p.id === appSettings.backgroundPreset) || null,
    [appSettings.backgroundPreset]
  );

  const hasCustomBackdrop =
    (appSettings.backgroundPreset === 'custom' && Boolean(appSettings.customBackgroundImage)) ||
    Boolean(activeBgPreset?.accentStyle);

  // Handlers
  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('popup-closed-by-user')) {
        setAuthError('تم إغلاق نافذة تسجيل الدخول قبل الإتمام.');
      } else if (msg.includes('unauthorized-domain')) {
        setAuthError('هذا النطاق غير مضاف في قائمة النطاقات المصرح بها في Firebase Auth.');
      } else {
        setAuthError('تعذّر تسجيل الدخول بحساب Google. حاول مرة أخرى.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSwitchAccount = async () => {
    try {
      if (voice.activeVoice) {
        await voice.leaveChannel();
      }
      if (privateCall.activeCallId) {
        await privateCall.leaveCall();
      }
      await signInWithPopup(auth, googleProvider);
      notify('تم التبديل بين الحسابات بنجاح');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        notify('تعذّر التبديل بين الحسابات. حاول مجددًا.');
      }
    }
  };

  const handleSignOut = async () => {
    stopIncomingRingtone();
    setDetachedStream(null);
    if (voice.activeVoice) {
      await voice.leaveChannel();
    }
    if (privateCall.activeCallId) {
      await privateCall.leaveCall();
    }
    await signOut(auth);
  };

  const handleStartPrivateCall = useCallback(
    async (target: { uid: string; displayName: string; photoURL?: string }) => {
      if (!user) return;
      stopIncomingRingtone();
      if (voice.activeVoice) {
        await voice.leaveChannel();
      }
      if (privateCall.activeCallId) {
        await privateCall.leaveCall();
      }
      const callId = await startPrivateCall({
        user,
        profile: userProfile,
        target,
      });
      dismissCallIds([callId]);
      const joined = await privateCall.joinCall(callId);
      if (!joined) {
        await endPrivateCall({ callId }).catch(() => {});
        return;
      }
      notify(`بدأ الاتصال الخاص مع ${target.displayName}`);
    },
    [user, userProfile, voice, privateCall, dismissCallIds, notify]
  );

  const handleJoinPrivateCall = useCallback(
    async (callId: string) => {
      if (!user) return;
      if (dismissedCallIdsRef.current.has(callId)) {
        notify('تم إلغاء هذه المكالمة بالفعل.');
        return;
      }
      stopIncomingRingtone();
      closeNativeCallNotifications(callId);
      if (voice.activeVoice) {
        await voice.leaveChannel();
      }
      if (privateCall.activeCallId && privateCall.activeCallId !== callId) {
        await privateCall.leaveCall();
      }
      dismissCallIds([callId]);
      const joined = await privateCall.joinCall(callId);
      if (joined) {
        const unreadCallNotifs = notifications.filter(
          (n) => !n.read && n.type === 'call_invite' && n.callId === callId
        );
        unreadCallNotifs.forEach((n) => {
          markNotificationRead({ uid: user.uid, notifId: n.id }).catch(() => {});
        });
      }
    },
    [user, voice, privateCall, dismissCallIds, notifications, notify]
  );

  const handleDeclineIncomingCall = useCallback(
    async (call: PrivateCall) => {
      stopIncomingRingtone();
      if (!user) return;

      const targetCreatedMs =
        call.createdAt && typeof call.createdAt.toMillis === 'function'
          ? call.createdAt.toMillis()
          : Date.now();
      const relatedPendingIds = activePrivateCalls
        .filter((c) => {
          if (c.id === call.id || c.creatorId !== call.creatorId) return false;
          const cMs =
            c.createdAt && typeof c.createdAt.toMillis === 'function' ? c.createdAt.toMillis() : 0;
          return cMs <= targetCreatedMs;
        })
        .map((c) => c.id);
      const idsToDismiss = Array.from(new Set([call.id, ...relatedPendingIds]));
      dismissCallIds(idsToDismiss);

      if (pendingCallId && idsToDismiss.includes(pendingCallId)) {
        setPendingCallId(null);
      }
      idsToDismiss.forEach((id) => {
        closeNativeCallNotifications(id);
      });

      const callsToDecline = [
        call,
        ...activePrivateCalls.filter((c) => c.id !== call.id && idsToDismiss.includes(c.id)),
      ];
      const matchingNotifs = notifications.filter(
        (n) => n.type === 'call_invite' && n.callId && idsToDismiss.includes(n.callId)
      );

      try {
        await Promise.all([
          ...callsToDecline.map((c) => declinePrivateCall({ call: c, uid: user.uid })),
          matchingNotifs.length > 0
            ? markCallNotificationsAsMissedOrDeclined({
                uid: user.uid,
                notifications: matchingNotifs,
                mode: 'declined',
              })
            : Promise.resolve(),
        ]);
        notify('تم رفض المكالمة');
      } catch (err) {
        console.error('[handleDeclineIncomingCall error]', err);
      }
    },
    [user, activePrivateCalls, notifications, pendingCallId, dismissCallIds, notify]
  );

  // Auto-join private call when opened with ?call=ID or notification click
  useEffect(() => {
    if (!authReady || !user || !pendingCallId) return;
    const callToJoin = pendingCallId;
    setPendingCallId(null);
    if (window.location.search.includes('call=')) {
      window.history.replaceState({}, '', '/');
    }
    if (dismissedCallIdsRef.current.has(callToJoin)) {
      notify('تم إلغاء هذه المكالمة بالفعل.');
      return;
    }
    handleJoinPrivateCall(callToJoin).catch((err) =>
      notify(err instanceof Error ? err.message : 'تعذّر الانضمام إلى المكالمة.')
    );
  }, [authReady, user, pendingCallId, handleJoinPrivateCall, notify]);

  const handleCreateServer = async (name: string, color: string) => {
    if (!user) return;
    const { serverId, channelId, server, membership, defaultChannel } = await createServer({
      name,
      iconColor: color,
      user,
      profile: userProfile,
    });
    recentlyCreatedServersRef.current.set(serverId, {
      membership,
      expiresAt: Date.now() + 30_000,
    });
    setMemberships((prev) =>
      prev.some((m) => m.serverId === serverId) ? prev : [...prev, membership]
    );
    setMembershipsLoaded(true);
    setActiveServer(server);
    setChannelsByServer((prev) => ({
      ...prev,
      [serverId]: prev[serverId]?.length ? prev[serverId] : [defaultChannel],
    }));
    switchViewMode('servers');
    setSelectedServerId(serverId);
    setSelectedChannelId(channelId);
    notify(`تم إنشاء سيرفر "${name}" بنجاح`);
  };

  const handleCreateChannel = async (
    name: string,
    description: string,
    type: ChannelType,
    visibility: ChannelVisibility = 'public',
    allowedUids: string[] = []
  ) => {
    if (!user || !selectedServerId) return;
    const privilegedUids = members
      .filter((m) => m.role === 'owner' || m.role === 'vip')
      .map((m) => m.uid);
    const channelId = await createChannel({
      serverId: selectedServerId,
      name,
      description,
      type,
      visibility,
      allowedUids,
      privilegedUids: Array.from(new Set([user.uid, ...privilegedUids])),
      user,
    });
    if (type !== 'voice') {
      setSelectedChannelId(channelId);
    }
    setMobileNavOpen(false);
    notify(
      type === 'voice'
        ? `تم إنشاء القناة الصوتية "${name.replace(/\s+/g, '-')}"`
        : `تم إنشاء قناة #${name.replace(/\s+/g, '-')}`
    );
  };

  const handleJoinInvite = async (invite: ServerInvite) => {
    if (!user) return;
    const serverId = await joinServerByInvite({ invite, user, profile: userProfile });
    switchViewMode('servers');
    setSelectedServerId(serverId);
    setPendingInviteCode(null);
    if (window.location.search.includes('invite=')) {
      window.history.replaceState({}, '', '/');
    }
    notify(`انضممت إلى سيرفر "${invite.serverName}"`);
  };

  const handleRejoinKicked = async (membership: UserMembership) => {
    if (!user || rejoining) return;
    setRejoining(true);
    try {
      await rejoinKickedServer({ membership, user, profile: userProfile });
      switchViewMode('servers');
      setSelectedServerId(membership.serverId);
      notify(`تمت إعادة دخولك إلى سيرفر "${membership.serverName}"`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر إعادة الدخول إلى السيرفر');
    } finally {
      setRejoining(false);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!user || !selectedServerId || !selectedChannelId || sending) return;
    const text = messageInput.trim();
    if (!text) return;

    setSending(true);
    setMessageInput('');
    try {
      await sendMessage({
        serverId: selectedServerId,
        channelId: selectedChannelId,
        text,
        user,
        profile: userProfile,
      });

      const musicCmd = parseMusicBotCommand(text);
      if (musicCmd) {
        try {
          if (musicCmd.type === 'help') {
            await sendMessage({
              serverId: selectedServerId,
              channelId: selectedChannelId,
              text:
                'أوامر بوت الموسيقى:\n• /play <الرابط> أو شغل <الرابط> — لتشغيل أغنية أو فيديو أو إضافته لقائمة الانتظار\n• /pause — إيقاف مؤقت | /resume — استئناف\n• /skip — تخطي للتالي | /stop — إيقاف ومسح القائمة\nكما يمكنك الضغط على زر (+) بجانب مربع الكتابة للصق أي رابط وتشغيله مباشرة.',
              user,
              profile: userProfile,
              isBot: true,
            });
          } else if (musicCmd.type === 'play_missing_url') {
            await sendMessage({
              serverId: selectedServerId,
              channelId: selectedChannelId,
              text: 'يرجى كتابة رابط الأغنية أو الفيديو بعد الأمر، مثال: /play https://youtube.com/... أو استخدام زر (+) بجانب مربع الكتابة.',
              user,
              profile: userProfile,
              isBot: true,
            });
          } else if (musicCmd.type === 'play') {
            const parsed = parseMediaUrl(musicCmd.rawUrl, musicCmd.customTitle);
            if (!parsed) {
              await sendMessage({
                serverId: selectedServerId,
                channelId: selectedChannelId,
                text: 'الرابط غير صالح. تأكد من إدخال رابط يبدأ بـ http:// أو https:// (مثل يوتيوب أو MP3 أو MP4).',
                user,
                profile: userProfile,
                isBot: true,
              });
            } else {
              const res = await playOrQueueServerMusic({
                serverId: selectedServerId,
                user,
                profile: userProfile,
                media: parsed,
              });
              await sendMessage({
                serverId: selectedServerId,
                channelId: selectedChannelId,
                text:
                  res.status === 'queued'
                    ? `تمت إضافة "${parsed.title}" إلى قائمة انتظار بوت الموسيقى (الترتيب #${res.queueLength}).`
                    : `بدأ بوت الموسيقى الآن تشغيل: ${parsed.title}`,
                user,
                profile: userProfile,
                isBot: true,
                mediaLinkUrl: parsed.url,
                mediaLinkTitle: parsed.title,
              });
            }
          } else if (musicCmd.type === 'pause') {
            if (!serverMusicState || serverMusicState.sourceType === 'none' || !serverMusicState.trackUrl) {
              await sendMessage({
                serverId: selectedServerId,
                channelId: selectedChannelId,
                text: 'لا يوجد مقطع قيد التشغيل حاليًا لإيقافه مؤقتًا.',
                user,
                profile: userProfile,
                isBot: true,
              });
            } else {
              await toggleServerMusicPlayState({
                serverId: selectedServerId,
                user,
                profile: userProfile,
                isPlaying: false,
              });
              await sendMessage({
                serverId: selectedServerId,
                channelId: selectedChannelId,
                text: 'تم إيقاف بوت الموسيقى مؤقتًا.',
                user,
                profile: userProfile,
                isBot: true,
              });
            }
          } else if (musicCmd.type === 'resume') {
            if (!serverMusicState || serverMusicState.sourceType === 'none' || !serverMusicState.trackUrl) {
              await sendMessage({
                serverId: selectedServerId,
                channelId: selectedChannelId,
                text: 'لا يوجد مقطع متوقف حاليًا لاستئنافه.',
                user,
                profile: userProfile,
                isBot: true,
              });
            } else {
              await toggleServerMusicPlayState({
                serverId: selectedServerId,
                user,
                profile: userProfile,
                isPlaying: true,
              });
              await sendMessage({
                serverId: selectedServerId,
                channelId: selectedChannelId,
                text: 'تم استئناف التشغيل في بوت الموسيقى.',
                user,
                profile: userProfile,
                isBot: true,
              });
            }
          } else if (musicCmd.type === 'skip') {
            const skipped = await skipServerMusic({
              serverId: selectedServerId,
              user,
              profile: userProfile,
            });
            await sendMessage({
              serverId: selectedServerId,
              channelId: selectedChannelId,
              text: skipped.skippedTo
                ? `تم التخطي إلى المقطع التالي: ${skipped.skippedTo}`
                : 'تم تخطي المقطع الحالي وانتهت قائمة الانتظار.',
              user,
              profile: userProfile,
              isBot: true,
            });
          } else if (musicCmd.type === 'stop') {
            await stopServerMusic({
              serverId: selectedServerId,
              user,
              profile: userProfile,
            });
            await sendMessage({
              serverId: selectedServerId,
              channelId: selectedChannelId,
              text: 'تم إيقاف بوت الموسيقى ومسح قائمة الانتظار.',
              user,
              profile: userProfile,
              isBot: true,
            });
          }
        } catch (botErr) {
          notify(botErr instanceof Error ? botErr.message : 'تعذّر تنفيذ أمر بوت الموسيقى');
        }
      }
    } finally {
      setSending(false);
    }
  };

  const handlePlusLinkSubmit = async (mode: 'bot' | 'share') => {
    if (!user || !selectedServerId || !selectedChannelId || plusLinkSubmitting) return;
    setPlusLinkError(null);
    const parsed = parseMediaUrl(plusLinkUrl, plusLinkTitle);
    if (!parsed) {
      setPlusLinkError('يرجى لصق رابط صحيح يبدأ بـ http:// أو https:// (مثل يوتيوب أو MP3 أو MP4).');
      return;
    }

    setPlusLinkSubmitting(true);
    try {
      if (mode === 'bot') {
        const res = await playOrQueueServerMusic({
          serverId: selectedServerId,
          user,
          profile: userProfile,
          media: parsed,
        });
        await sendMessage({
          serverId: selectedServerId,
          channelId: selectedChannelId,
          text:
            res.status === 'queued'
              ? `تمت إضافة "${parsed.title}" إلى قائمة انتظار بوت الموسيقى (الترتيب #${res.queueLength}).`
              : `بدأ بوت الموسيقى تشغيل: ${parsed.title}`,
          user,
          profile: userProfile,
          isBot: true,
          mediaLinkUrl: parsed.url,
          mediaLinkTitle: parsed.title,
        });
        notify(
          res.status === 'queued'
            ? `تمت إضافة "${parsed.title}" لقائمة الانتظار`
            : `بدأ تشغيل "${parsed.title}" في البوت`
        );
      } else {
        const caption = messageInput.trim() || 'مشاركة رابط وسائط';
        await sendMessage({
          serverId: selectedServerId,
          channelId: selectedChannelId,
          text: caption,
          user,
          profile: userProfile,
          mediaLinkUrl: parsed.url,
          mediaLinkTitle: parsed.title,
        });
        if (messageInput.trim()) {
          setMessageInput('');
        }
        notify('تمت مشاركة الرابط في القناة');
      }
      setPlusLinkUrl('');
      setPlusLinkTitle('');
      setChannelMediaDrawer('none');
    } catch (err) {
      setPlusLinkError(err instanceof Error ? err.message : 'تعذّر تشغيل أو إرسال الرابط.');
    } finally {
      setPlusLinkSubmitting(false);
    }
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleEnablePushNotifications = useCallback(async () => {
    if (!user) return;
    const res = await registerFcmForUser(user.uid);
    setPushPermission(res.permission);
    if (res.permission === 'granted') {
      await saveNotificationSettings({
        uid: user.uid,
        settings: { ...notificationSettings, enableBrowserNotifications: true },
      });
      notify(res.token ? 'تم تفعيل الإشعارات الفورية بنجاح' : res.reason || 'تم تفعيل الإشعارات');
    } else {
      notify(res.reason || 'لم يتم منح إذن الإشعارات.');
    }
  }, [user, notificationSettings, notify]);

  const handleRequestBrowserPermission = handleEnablePushNotifications;

  const handleChannelFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user || !selectedServerId || !selectedChannelId || activeServer?.disabled) return;
    setUploadingChannelFile(true);
    try {
      const media = await prepareFileForChunkedUpload(file);
      await sendMessage({
        serverId: selectedServerId,
        channelId: selectedChannelId,
        text: messageInput.trim(),
        user,
        profile: userProfile,
        attachment: media,
      });
      setMessageInput('');
      notify(media.mime.startsWith('image/') ? 'تم إرسال الصورة' : 'تم إرسال الملف');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذّر رفع الملف');
    } finally {
      setUploadingChannelFile(false);
    }
  };

  const handleSendVoiceNoteInChannel = async (voiceNote: {
    media: PreparedChunkedMedia;
    durationSec: number;
  }) => {
    if (!user || !selectedServerId || !selectedChannelId || activeServer?.disabled) return;
    await sendMessage({
      serverId: selectedServerId,
      channelId: selectedChannelId,
      text: '',
      user,
      profile: userProfile,
      voiceNote,
    });
  };

  const handleOpenUserContextMenu = useCallback(
    (
      pos: { clientX: number; clientY: number },
      target: { uid: string; displayName: string; photoURL: string; numericId?: string }
    ) => {
      const foundMember = members.find((m) => m.uid === target.uid);
      setContextMenuState({
        x: pos.clientX,
        y: pos.clientY,
        target: {
          uid: target.uid,
          displayName: foundMember?.displayName || target.displayName,
          photoURL: foundMember?.photoURL || target.photoURL,
          numericId: foundMember?.numericId || target.numericId,
          member: foundMember,
        },
      });
    },
    [members]
  );

  const handleOpenMemberActionByUid = useCallback(
    (uid: string) => {
      const foundMember = members.find((m) => m.uid === uid);
      if (foundMember) {
        setMemberActionTarget(foundMember);
        return;
      }
      const foundVoice = voice.participants.find((p) => p.uid === uid);
      if (foundVoice) {
        setMemberActionTarget({
          uid: foundVoice.uid,
          displayName: foundVoice.displayName,
          photoURL: foundVoice.photoURL,
          role: activeServer?.ownerId === foundVoice.uid ? 'owner' : 'member',
          serverMuted: foundVoice.serverMuted,
          serverDeafened: foundVoice.serverDeafened,
          joinedAt: foundVoice.joinedAt,
        });
      }
    },
    [members, voice.participants, activeServer]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B0E14] text-slate-500 dark:text-slate-400">
        <div className="text-center space-y-3">
          <div className="mx-auto h-10 w-10 rounded-xl bg-indigo-600/20 flex items-center justify-center overflow-hidden">
            <img src="/app-icon.png?v=2" alt={appDisplayName} className="h-10 w-10 object-cover" />
          </div>
          <p className="text-sm font-medium">جارٍ تجهيز {appDisplayName}...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen
          onSignIn={handleSignIn}
          signingIn={signingIn}
          error={authError}
          pendingInviteCode={pendingInviteCode}
          pendingProfileId={pendingProfileId}
          isDark={isDark}
          onToggleTheme={() => setIsDark((d) => !d)}
        />
        <OfflineBanner />
      </>
    );
  }

  if (!userProfile || !userProfile.numericId) {
    return (
      <div
        dir="rtl"
        className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-[#0B0E14] text-slate-800 dark:text-slate-200"
      >
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-6 text-center space-y-4 shadow-xl">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-indigo-600/15 flex items-center justify-center overflow-hidden">
            <img src="/app-icon.png?v=2" alt={appDisplayName} className="h-12 w-12 object-cover" />
          </div>
          {profileSyncError ? (
            <>
              <div className="space-y-1.5">
                <h2 className="font-display text-base font-bold text-rose-600 dark:text-rose-400">
                  تعذّر حفظ معرّف الحساب
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {profileSyncError}
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    setProfileSyncError(null);
                    try {
                      const synced = await syncUserProfile(user);
                      setUserProfile(synced);
                      setRecentAccounts(
                        saveRecentAccountEntry({
                          uid: user.uid,
                          numericId: synced.numericId,
                          displayName: synced.displayName,
                          email: user.email || undefined,
                          photoURL: synced.photoURL,
                          lastUsedAt: Date.now(),
                        })
                      );
                    } catch (err) {
                      setProfileSyncError(
                        toReadableArabicError(
                          err,
                          'تعذّر إنشاء وحفظ معرّف حسابك. تحقق من الاتصال وحاول مجددًا.'
                        )
                      );
                    }
                  }}
                  className="w-full rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 text-sm font-semibold transition-colors cursor-pointer"
                >
                  إعادة المحاولة
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleSignOut().catch(() => {});
                  }}
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                >
                  تسجيل الخروج
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <div className="mx-auto h-6 w-6 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin" />
              <p className="text-sm font-semibold">جارٍ تجهيز حسابك وحفظ المعرّف...</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                يتم الآن إنشاء معرّفك الفريد المكوّن من 10 أرقام وتوثيقه في قاعدة البيانات.
              </p>
            </div>
          )}
        </div>
        <OfflineBanner />
      </div>
    );
  }

  const renderMemberRow = (member: ServerMember) => {
    const canActOnTarget =
      (isServerOwner && member.uid !== user.uid && member.role !== 'owner') ||
      (isServerVip && member.uid !== user.uid && member.role === 'member');
    const isMutedByOwner = Boolean(member.serverMuted);
    const isDeafenedByOwner = Boolean(member.serverDeafened);
    const localVol = memberVolumes[member.uid] ?? 100;

    return (
      <MemberRowItem
        key={member.uid}
        member={member}
        currentUid={user.uid}
        canModerateVoice={canActOnTarget && canModerateVoice}
        canRemoveMember={canActOnTarget && canRemoveMembers}
        localVol={localVol}
        onSelect={() => setMemberActionTarget(member)}
        onToggleServerMute={() =>
          setMemberModeration({
            serverId: selectedServerId!,
            targetUid: member.uid,
            serverMuted: !isMutedByOwner,
            serverDeafened: isDeafenedByOwner,
            voiceChannelId: memberVoiceChannelMap[member.uid],
          }).then(() =>
            notify(
              !isMutedByOwner
                ? `تم كتم مايك ${member.displayName}`
                : `تم إلغاء كتم مايك ${member.displayName}`
            )
          )
        }
        onOpenRemove={() => setRemoveMemberTarget(member)}
        onOpenContextMenu={(pos) =>
          handleOpenUserContextMenu(pos, {
            uid: member.uid,
            displayName: member.displayName,
            photoURL: member.photoURL,
            numericId: member.numericId,
          })
        }
      />
    );
  };

  const isActiveServerMuted = Boolean(
    selectedServerId && notificationSettings.mutedServerIds.includes(selectedServerId)
  );

  // Solid Opaque Navigation Columns (eliminates transparent overlap bugs completely)
  const NavigationColumns = (
    <div className="flex h-full bg-slate-200 dark:bg-[#080B10]">
      {/* Column 1 (Rightmost in RTL): Server Rail */}
      <aside
        aria-label="قائمة السيرفرات"
        className="w-[72px] shrink-0 flex flex-col items-center py-3 gap-2.5 bg-slate-200 dark:bg-[#080B10] border-l border-slate-300 dark:border-white/[0.06] overflow-y-auto"
      >
        {/* Home Screen Button */}
        <div className="relative flex items-center justify-center w-full">
          {viewMode === 'home' && (
            <span aria-hidden="true" className="absolute right-0 h-8 w-1 rounded-l-full bg-indigo-500" />
          )}
          <button
            type="button"
            title="الشاشة الرئيسية"
            aria-label="الشاشة الرئيسية"
            onClick={() => switchViewMode('home')}
            className={`relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden transition-all cursor-pointer ${
              viewMode === 'home'
                ? 'rounded-xl ring-2 ring-indigo-500 bg-[#080B10]'
                : 'rounded-2xl bg-[#080B10] border border-slate-200 dark:border-white/10 hover:rounded-xl hover:ring-2 hover:ring-indigo-500/70'
            }`}
          >
            <img
              src="/app-icon.png?v=2"
              alt={appDisplayName}
              className="h-full w-full object-cover"
            />
          </button>
        </div>

        {/* Prominent Settings Button */}
        <div className="relative flex items-center justify-center w-full">
          {viewMode === 'settings' && (
            <span aria-hidden="true" className="absolute right-0 h-8 w-1 rounded-l-full bg-indigo-500" />
          )}
          <button
            type="button"
            title="الإعدادات والتخصيص"
            aria-label="الإعدادات والتخصيص"
            onClick={() => switchViewMode('settings')}
            className={`relative flex h-12 w-12 shrink-0 items-center justify-center transition-all cursor-pointer ${
              viewMode === 'settings'
                ? 'rounded-xl bg-indigo-600 text-white'
                : 'rounded-2xl bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10 hover:rounded-xl hover:bg-indigo-600 hover:text-white'
            }`}
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>

        {/* Friends & Direct Messages Button */}
        <div className="relative flex items-center justify-center w-full">
          {viewMode === 'friends' && (
            <span aria-hidden="true" className="absolute right-0 h-8 w-1 rounded-l-full bg-indigo-500" />
          )}
          <button
            type="button"
            title="الأصدقاء والرسائل الخاصة"
            aria-label="الأصدقاء والرسائل الخاصة"
            onClick={() => switchViewMode('friends')}
            className={`relative flex h-12 w-12 shrink-0 items-center justify-center transition-all cursor-pointer ${
              viewMode === 'friends'
                ? 'rounded-xl bg-indigo-600 text-white'
                : 'rounded-2xl bg-white dark:bg-[#161B26] text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-white/10 hover:rounded-xl hover:bg-indigo-600 hover:text-white'
            }`}
          >
            <Users className="h-5 w-5" />
            {friendsBadgeCount > 0 && (
              <span className="absolute -top-1 -left-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white tabular-nums ring-2 ring-slate-200 dark:ring-[#080B10]">
                {friendsBadgeCount > 99 ? '99+' : friendsBadgeCount}
              </span>
            )}
          </button>
        </div>

        <button
          type="button"
          title="إنشاء سيرفر جديد"
          aria-label="إنشاء سيرفر جديد"
          onClick={() => {
            setMobileNavOpen(false);
            setShowCreateServer(true);
          }}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white dark:bg-[#161B26] text-emerald-600 dark:text-emerald-400 border border-slate-200 dark:border-white/10 hover:rounded-xl hover:bg-emerald-600 hover:text-white dark:hover:bg-emerald-600 dark:hover:text-white transition-all cursor-pointer"
        >
          <Plus className="h-5 w-5" />
        </button>

        <button
          type="button"
          title="الانضمام عبر رابط دعوة"
          aria-label="الانضمام عبر رابط دعوة"
          onClick={() => {
            setMobileNavOpen(false);
            setShowJoinModal(true);
          }}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white dark:bg-[#161B26] text-indigo-600 dark:text-indigo-400 border border-slate-200 dark:border-white/10 hover:rounded-xl hover:bg-indigo-600 hover:text-white dark:hover:bg-indigo-600 dark:hover:text-white transition-all cursor-pointer"
        >
          <Link2 className="h-5 w-5" />
        </button>

        <div className="w-8 h-px bg-slate-300 dark:bg-white/10 my-1 shrink-0" />

        <div className="flex-1 flex flex-col items-center gap-2.5 w-full px-2">
          {visibleMemberships.map((m) => {
            const active = viewMode === 'servers' && m.serverId === selectedServerId;
            const unreadCount = m.kicked ? 0 : serverUnreadMap[m.serverId] || 0;
            const activeSrvCount = m.kicked ? 0 : serverActiveCounts[m.serverId] || 0;

            return (
              <div key={m.serverId} className="relative flex items-center justify-center w-full">
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 h-8 w-1 rounded-l-full bg-indigo-500"
                  />
                )}
                <button
                  type="button"
                  title={
                    m.kicked
                      ? `${m.serverName} (تم إخراجك — اضغط لإعادة الدخول)`
                      : m.serverName
                  }
                  aria-label={m.serverName}
                  onClick={() => {
                    switchViewMode('servers');
                    setSelectedServerId(m.serverId);
                    setSelectedChannelId(null);
                  }}
                  style={{ backgroundColor: m.serverIconColor }}
                  className={`relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden text-base font-bold text-white transition-all cursor-pointer ${
                    active
                      ? 'rounded-xl ring-2 ring-indigo-400 ring-offset-2 ring-offset-slate-200 dark:ring-offset-[#080B10]'
                      : 'rounded-2xl opacity-90 hover:opacity-100 hover:rounded-xl'
                  } ${m.kicked ? 'opacity-60 grayscale-[35%]' : ''}`}
                >
                  {m.coverImage ? (
                    <img src={m.coverImage} alt={m.serverName} className="h-full w-full object-cover" />
                  ) : (
                    m.serverName.trim().charAt(0)
                  )}
                </button>
                {m.kicked ? (
                  <span className="pointer-events-none absolute -bottom-1 left-1 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-white ring-2 ring-slate-200 dark:ring-[#080B10]">
                    <RotateCcw className="h-3 w-3" />
                  </span>
                ) : unreadCount > 0 ? (
                  <span className="pointer-events-none absolute -top-1 left-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white tabular-nums ring-2 ring-slate-200 dark:ring-[#080B10]">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                ) : activeSrvCount > 0 ? (
                  <span
                    title={`${activeSrvCount} متصل الآن`}
                    className="pointer-events-none absolute -top-1 left-1 inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 ring-2 ring-slate-200 dark:ring-[#080B10]"
                  />
                ) : null}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setIsDark((d) => !d)}
          title={isDark ? 'الوضع الفاتح' : 'الوضع المظلم'}
          aria-label={isDark ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع المظلم'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </aside>

      {/* Column 2: Channels Sidebar OR Friends Sidebar OR Settings Overview Sidebar */}
      <aside
        aria-label={
          viewMode === 'settings'
            ? 'ملخص الإعدادات'
            : viewMode === 'friends'
            ? 'الأصدقاء والرسائل'
            : 'القنوات'
        }
        className="w-64 shrink-0 flex flex-col bg-slate-100 dark:bg-[#11151E] border-l border-slate-200 dark:border-white/[0.06]"
      >
        {viewMode === 'settings' ? (
          <div className="flex-1 flex flex-col min-h-0 bg-slate-100 dark:bg-[#11151E]">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-white/[0.06] shrink-0">
              <div className="flex items-center gap-2">
                <Settings className="h-4 w-4 text-indigo-500" />
                <span className="font-display text-sm font-bold">إعدادات {appDisplayName}</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-3 space-y-1">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  آي دي حسابك (10 أرقام)
                </p>
                <p className="text-sm font-mono font-bold text-indigo-600 dark:text-indigo-400" dir="ltr">
                  {userProfile.numericId}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-3 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">الميمز المحفوظة</span>
                  <span className="font-mono font-bold">
                    {userMemes.length}/{VALIDATION_LIMITS.MAX_USER_MEMES}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">المقاطع الصوتية</span>
                  <span className="font-mono font-bold">
                    {userSounds.length}/{VALIDATION_LIMITS.MAX_USER_SOUNDS}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400">قائمة الحظر</span>
                  <span className="font-mono font-bold">{blocks.length}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => switchViewMode('servers')}
                className="w-full rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 transition-colors cursor-pointer"
              >
                العودة إلى السيرفرات
              </button>

              <button
                type="button"
                onClick={() => switchViewMode('friends')}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-3.5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                فتح الأصدقاء والدردشات الخاصة
              </button>
            </div>
          </div>
        ) : viewMode === 'friends' ? (
          <FriendsSidebar
            currentUid={user.uid}
            numericId={userProfile?.numericId}
            friends={friends}
            onlineFriendUids={onlineFriendUids}
            blockedUids={blockedUids}
            incomingRequests={incomingRequests}
            outgoingRequests={outgoingRequests}
            dmThreads={dmThreads}
            readStates={readStates}
            selectedFriendUid={selectedFriendUid}
            onSelectFriend={(friend) => {
              setSelectedFriendUid(friend.uid);
              setMobileNavOpen(false);
            }}
            onSendRequest={(targetInput) =>
              sendFriendRequest({ targetInput, user, profile: userProfile })
            }
            onAcceptRequest={async (req) => {
              await acceptFriendRequest({ request: req, user, profile: userProfile });
              notifications
                .filter((n) => !n.read && n.type === 'friend_request' && n.fromUid === req.fromUid)
                .forEach((n) => {
                  markNotificationRead({ uid: user.uid, notifId: n.id }).catch(() => {});
                });
              setSelectedFriendUid(req.fromUid);
              notify(`أصبحتما صديقين مع ${req.fromName}`);
            }}
            onDeclineOrCancelRequest={async (reqId) => {
              await declineOrCancelFriendRequest(reqId);
              notify('تم تحديث طلب الصداقة');
            }}
            onInviteFriend={(friend) => setInviteFriendTarget(friend)}
            onCallFriend={(friend) =>
              handleStartPrivateCall({
                uid: friend.uid,
                displayName: friend.displayName,
                photoURL: friend.photoURL,
              }).catch((err) =>
                notify(err instanceof Error ? err.message : 'تعذّر بدء المكالمة الخاصة')
              )
            }
            onBlockFriend={async (friend) => {
              await blockUser({
                uid: user.uid,
                target: {
                  uid: friend.uid,
                  numericId: friend.numericId,
                  displayName: friend.displayName,
                  photoURL: friend.photoURL,
                },
                category: 'friend',
              });
              notify(`تم حظر الصديق ${friend.displayName}`);
            }}
            onRemoveFriend={(friend) =>
              setConfirmState({
                title: `إزالة ${friend.displayName}`,
                description: `هل تريد إزالة "${friend.displayName}" من قائمة أصدقائك؟`,
                confirmLabel: 'إزالة الصديق',
                onConfirm: async () => {
                  await removeFriend({ uid: user.uid, friendUid: friend.uid });
                  if (selectedFriendUid === friend.uid) {
                    setSelectedFriendUid(null);
                  }
                  notify(`تمت إزالة ${friend.displayName} من الأصدقاء`);
                },
              })
            }
            onOpenUserContextMenu={handleOpenUserContextMenu}
            onNotifyToast={notify}
          />
        ) : viewMode === 'home' ? (
          <div className="flex-1 flex flex-col min-h-0 bg-slate-100 dark:bg-[#11151E]">
            <div className="h-14 px-4 flex items-center gap-2 border-b border-slate-200 dark:border-white/[0.06] shrink-0">
              <Home className="h-4 w-4 text-indigo-500" />
              <span className="font-display text-sm font-bold">{appDisplayName}</span>
            </div>
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-3 space-y-1.5">
                <p className="font-bold text-slate-900 dark:text-white">ملخص سريع</p>
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>السيرفرات</span>
                  <span className="font-mono font-bold">{visibleMemberships.length}</span>
                </div>
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                  <span>أصدقاء متصلون</span>
                  <span className="font-mono font-bold">{onlineFriendUids.size}</span>
                </div>
                <div className="flex justify-between text-slate-500 dark:text-slate-400">
                  <span>كل الأصدقاء</span>
                  <span className="font-mono font-bold">{friends.length}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => switchViewMode('friends')}
                className="w-full rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 cursor-pointer"
              >
                الأصدقاء والرسائل الخاصة
              </button>
              <button
                type="button"
                onClick={() => switchViewMode('settings')}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-3.5 py-2.5 text-xs font-bold hover:bg-slate-200/70 dark:hover:bg-white/10 cursor-pointer"
              >
                الإعدادات والصوت والحظر
              </button>
            </div>
          </div>
        ) : activeServer ? (
          <>
            {activeServer.coverImage && (
              <div className="relative h-24 w-full shrink-0 overflow-hidden border-b border-slate-200 dark:border-white/[0.06] bg-slate-900">
                <img
                  src={activeServer.coverImage}
                  alt={activeServer.name}
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="h-14 px-4 flex items-center justify-between gap-2 border-b border-slate-200 dark:border-white/[0.06] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-display text-sm font-bold truncate text-slate-900 dark:text-white">
                  {activeServer.name}
                </span>
                {isServerOwner && (
                  <Crown className="h-3.5 w-3.5 shrink-0 text-amber-500" aria-label="أنت مالك السيرفر" />
                )}
                {isServerVip && (
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-violet-500" aria-label="أنت عضو VIP" />
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title="إعدادات السيرفر (50 عضو / 50 صوت)"
                  aria-label="إعدادات السيرفر"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setShowServerSettings(true);
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Settings className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title={isActiveServerMuted ? 'إلغاء كتم السيرفر' : 'كتم إشعارات السيرفر'}
                  aria-label={isActiveServerMuted ? 'إلغاء كتم السيرفر' : 'كتم إشعارات السيرفر'}
                  onClick={() => {
                    const muted = notificationSettings.mutedServerIds;
                    const nextMuted = isActiveServerMuted
                      ? muted.filter((id) => id !== activeServer.id)
                      : [...muted, activeServer.id];
                    saveNotificationSettings({
                      uid: user.uid,
                      settings: { ...notificationSettings, mutedServerIds: nextMuted },
                    });
                    notify(isActiveServerMuted ? 'تم تفعيل إشعارات السيرفر' : 'تم كتم إشعارات السيرفر');
                  }}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    isActiveServerMuted
                      ? 'text-amber-500 bg-amber-500/10'
                      : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10'
                  }`}
                >
                  {isActiveServerMuted ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  title="دعوة أصدقاء"
                  aria-label="دعوة أصدقاء"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setShowInviteModal(true);
                  }}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/10 transition-colors cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
              {/* Text Channels Section */}
              <div>
                <div className="px-1.5 pb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    القنوات النصية
                  </span>
                  {canManageChannels && (
                    <button
                      type="button"
                      title="إنشاء قناة نصية"
                      aria-label="إنشاء قناة نصية"
                      onClick={() => {
                        setCreateChannelDefaultType('text');
                        setShowCreateChannel(true);
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="space-y-1">
                  {visibleTextChannels.map((ch) => {
                    const isSelected = ch.id === selectedChannelId;
                    const chUnread = canAccessChannel(ch) ? channelUnreadMap[ch.id] || 0 : 0;
                    const vis = ch.visibility || 'public';
                    return (
                      <div
                        key={ch.id}
                        className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 transition-colors ${
                          isSelected
                            ? 'bg-indigo-600/15 text-indigo-700 dark:bg-indigo-500/20 dark:text-white font-semibold'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-slate-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedChannelId(ch.id);
                            setMobileNavOpen(false);
                          }}
                          className="flex-1 flex items-center justify-between gap-2 min-w-0 text-right cursor-pointer min-h-[28px]"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            {vis === 'hidden' ? (
                              <EyeOff className="h-3.5 w-3.5 shrink-0 text-violet-500" />
                            ) : vis === 'private' ? (
                              <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                            ) : (
                              <Hash className="h-4 w-4 shrink-0 opacity-75" />
                            )}
                            <span className="text-sm truncate">{ch.name}</span>
                          </span>
                          {chUnread > 0 && (
                            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white tabular-nums shrink-0">
                              {chUnread > 99 ? '99+' : chUnread}
                            </span>
                          )}
                        </button>
                        {canManageChannels && (
                          <button
                            type="button"
                            title={`خصوصية قناة ${ch.name}`}
                            aria-label={`خصوصية قناة ${ch.name}`}
                            onClick={() => {
                              setMobileNavOpen(false);
                              setChannelPrivacyTarget(ch);
                            }}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 hover:bg-indigo-500/15 hover:text-indigo-500 transition-all cursor-pointer"
                          >
                            <Sliders className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {canManageChannels && textChannels.length > 1 && (
                          <button
                            type="button"
                            title={`حذف قناة ${ch.name}`}
                            aria-label={`حذف قناة ${ch.name}`}
                            onClick={() =>
                              setConfirmState({
                                title: `حذف قناة #${ch.name}`,
                                description: 'هل تريد حذف هذه القناة النصية نهائيًا؟',
                                confirmLabel: 'حذف القناة',
                                onConfirm: async () => {
                                  await deleteChannel({
                                    serverId: selectedServerId!,
                                    channelId: ch.id,
                                  });
                                  notify(`تم حذف قناة #${ch.name}`);
                                },
                              })
                            }
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-500 transition-all cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Voice Channels Section */}
              <div>
                <div className="px-1.5 pb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    القنوات الصوتية
                  </span>
                  {canManageChannels && (
                    <button
                      type="button"
                      title="إنشاء قناة صوتية"
                      aria-label="إنشاء قناة صوتية"
                      onClick={() => {
                        setCreateChannelDefaultType('voice');
                        setShowCreateChannel(true);
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {visibleVoiceChannels.length === 0 ? (
                  canManageChannels ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCreateChannelDefaultType('voice');
                        setShowCreateChannel(true);
                      }}
                      className="w-full rounded-xl border border-dashed border-slate-300 dark:border-white/10 px-3 py-2 text-xs text-slate-500 dark:text-slate-400 hover:border-indigo-500/40 hover:text-indigo-500 transition-colors text-right flex items-center gap-2 cursor-pointer"
                    >
                      <Headphones className="h-3.5 w-3.5 shrink-0" />
                      <span>إضافة قناة صوتية</span>
                    </button>
                  ) : (
                    <p className="px-2 py-1.5 text-xs text-slate-400 dark:text-slate-500">
                      لا توجد قنوات صوتية
                    </p>
                  )
                ) : (
                  <div className="space-y-1.5">
                    {visibleVoiceChannels.map((vc) => {
                      const vcParticipants = voiceParticipantsByChannel[vc.id] || [];
                      const isJoinedHere =
                        voice.activeVoice?.serverId === selectedServerId &&
                        voice.activeVoice?.channelId === vc.id;
                      const isJoiningHere = voice.joiningChannelId === vc.id;
                      const isFull =
                        !isJoinedHere &&
                        vcParticipants.length >= VALIDATION_LIMITS.MAX_VOICE_PARTICIPANTS;
                      const hasAccess = canAccessChannel(vc);
                      const vis = vc.visibility || 'public';

                      return (
                        <div key={vc.id} className="space-y-1">
                          <div
                            className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 transition-colors ${
                              isJoinedHere
                                ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 font-semibold'
                                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.04] hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            <button
                              type="button"
                              disabled={
                                isJoiningHere ||
                                isFull ||
                                activeServer?.disabled ||
                                requestingAccessChannelId === vc.id
                              }
                              onClick={async () => {
                                if (!hasAccess) {
                                  setRequestingAccessChannelId(vc.id);
                                  try {
                                    await requestChannelAccess({
                                      serverId: selectedServerId!,
                                      serverName: activeServer.name,
                                      serverIconColor: activeServer.iconColor,
                                      channelId: vc.id,
                                      channelName: vc.name,
                                      user,
                                      profile: userProfile,
                                      privilegedUids: Array.from(
                                        new Set([
                                          activeServer.ownerId,
                                          ...members
                                            .filter((m) => m.role === 'owner' || m.role === 'vip')
                                            .map((m) => m.uid),
                                        ])
                                      ),
                                    });
                                    notify(`تم إرسال طلب دخول إلى قناة ${vc.name}`);
                                  } catch (err) {
                                    notify(
                                      err instanceof Error ? err.message : 'تعذّر إرسال طلب الدخول'
                                    );
                                  } finally {
                                    setRequestingAccessChannelId(null);
                                  }
                                  return;
                                }
                                if (privateCall.activeCallId) {
                                  await privateCall.leaveCall();
                                }
                                await voice.joinChannel({
                                  serverId: selectedServerId!,
                                  channelId: vc.id,
                                  channelName: vc.name,
                                });
                                setMobileNavOpen(false);
                              }}
                              className="flex-1 flex items-center justify-between gap-2 min-w-0 text-right cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed min-h-[28px]"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                {vis === 'hidden' ? (
                                  <EyeOff className="h-3.5 w-3.5 shrink-0 text-violet-500" />
                                ) : vis === 'private' ? (
                                  <Lock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                                ) : (
                                  <Headphones className="h-4 w-4 shrink-0 opacity-85" />
                                )}
                                <span className="text-sm truncate">{vc.name}</span>
                              </span>
                              <span className="text-[11px] font-mono tabular-nums opacity-75 shrink-0">
                                {!hasAccess
                                  ? 'طلب دخول'
                                  : isJoiningHere
                                  ? '...'
                                  : `${vcParticipants.length}/${VALIDATION_LIMITS.MAX_VOICE_PARTICIPANTS}`}
                              </span>
                            </button>

                            {canManageChannels && (
                              <>
                                <button
                                  type="button"
                                  title={`خصوصية قناة ${vc.name}`}
                                  aria-label={`خصوصية قناة ${vc.name}`}
                                  onClick={() => {
                                    setMobileNavOpen(false);
                                    setChannelPrivacyTarget(vc);
                                  }}
                                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 hover:bg-indigo-500/15 hover:text-indigo-500 transition-all cursor-pointer"
                                >
                                  <Sliders className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title={`حذف قناة ${vc.name}`}
                                  aria-label={`حذف قناة ${vc.name}`}
                                  onClick={() =>
                                    setConfirmState({
                                      title: `حذف القناة الصوتية ${vc.name}`,
                                      description: 'هل تريد حذف هذه القناة الصوتية نهائيًا؟',
                                      confirmLabel: 'حذف القناة',
                                      onConfirm: async () => {
                                        if (isJoinedHere) {
                                          await voice.leaveChannel();
                                        }
                                        await deleteChannel({
                                          serverId: selectedServerId!,
                                          channelId: vc.id,
                                        });
                                        notify(`تم حذف القناة الصوتية "${vc.name}"`);
                                      },
                                    })
                                  }
                                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 hover:bg-red-500/15 hover:text-red-500 transition-all cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>

                          {/* Active Voice Participants in this channel (click to adjust 0-200% volume or moderate) */}
                          {vcParticipants.length > 0 && (
                            <div className="pr-5 pl-1 space-y-1">
                              {vcParticipants.map((p) => {
                                const speaking =
                                  (isJoinedHere ? voice.speakingMap[p.uid] : undefined) ??
                                  p.isSpeaking;
                                const localVol = memberVolumes[p.uid] ?? 100;
                                return (
                                  <button
                                    key={p.uid}
                                    type="button"
                                    onClick={() => handleOpenMemberActionByUid(p.uid)}
                                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition-all text-right cursor-pointer ${
                                      speaking
                                        ? 'ring-2 ring-emerald-400 bg-emerald-500/10 text-slate-900 dark:text-white'
                                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.05]'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <Avatar
                                        src={p.photoURL}
                                        name={p.displayName}
                                        size="sm"
                                        className={`!h-6 !w-6 !text-[10px] ${
                                          speaking ? 'ring-2 ring-emerald-400' : ''
                                        }`}
                                      />
                                      <span className="text-xs font-medium truncate">
                                        {p.displayName}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0 text-slate-400">
                                      {p.uid !== user.uid && localVol !== 100 && (
                                        <span className="text-[10px] font-mono text-indigo-500 dark:text-indigo-300">
                                          {localVol}%
                                        </span>
                                      )}
                                      {p.isCameraOn && (
                                        <Video className="h-3.5 w-3.5 text-indigo-400" aria-label="كاميرا مفعّلة" />
                                      )}
                                      {p.isScreenSharing && (
                                        <Monitor className="h-3.5 w-3.5 text-emerald-400" aria-label="يشارك الشاشة" />
                                      )}
                                      {(p.isMuted || p.isDeafened) && (
                                        <MicOff className="h-3.5 w-3.5 text-red-400" aria-label="المايك مكتوم" />
                                      )}
                                      {p.isDeafened && (
                                        <HeadphoneOff className="h-3.5 w-3.5 text-red-400" aria-label="معزول الصوت" />
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Active Voice Connection Dock inside Sidebar */}
            {voice.activeVoice && (
              <div className="px-3 py-2.5 border-t border-slate-200 dark:border-white/[0.06] bg-emerald-50 dark:bg-[#0D1F1B] space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Volume2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                        متصل بالصوت
                      </p>
                      <p className="text-xs font-semibold truncate text-slate-800 dark:text-slate-200">
                        {voice.activeVoice.channelName}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={voice.leaveChannel}
                    title="الخروج من القناة الصوتية"
                    aria-label="الخروج من القناة الصوتية"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-red-500/15 text-red-500 hover:bg-red-500 hover:text-white transition-colors cursor-pointer"
                  >
                    <PhoneOff className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={voice.toggleMute}
                    disabled={voice.serverMuted || voice.serverDeafened}
                    title={voice.isMuted || voice.isDeafened ? 'إلغاء الكتم' : 'كتم المايك'}
                    aria-label={voice.isMuted || voice.isDeafened ? 'إلغاء الكتم' : 'كتم المايك'}
                    className={`flex items-center justify-center rounded-lg py-2 transition-colors cursor-pointer disabled:opacity-50 ${
                      voice.isMuted || voice.isDeafened
                        ? 'bg-red-500/20 text-red-600 dark:text-red-300'
                        : 'bg-white dark:bg-[#181E2B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
                    }`}
                  >
                    {voice.isMuted || voice.isDeafened ? (
                      <MicOff className="h-3.5 w-3.5" />
                    ) : (
                      <Mic className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={voice.toggleDeafen}
                    disabled={voice.serverDeafened}
                    title={voice.isDeafened ? 'إلغاء عزل الصوت' : 'عزل الصوت'}
                    aria-label={voice.isDeafened ? 'إلغاء عزل الصوت' : 'عزل الصوت'}
                    className={`flex items-center justify-center rounded-lg py-2 transition-colors cursor-pointer disabled:opacity-50 ${
                      voice.isDeafened
                        ? 'bg-red-500/20 text-red-600 dark:text-red-300'
                        : 'bg-white dark:bg-[#181E2B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
                    }`}
                  >
                    {voice.isDeafened ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={voice.toggleCamera}
                    title={voice.isCameraOn ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا'}
                    aria-label={voice.isCameraOn ? 'إيقاف الكاميرا' : 'تشغيل الكاميرا'}
                    className={`flex items-center justify-center rounded-lg py-2 transition-colors cursor-pointer ${
                      voice.isCameraOn
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white dark:bg-[#181E2B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
                    }`}
                  >
                    {voice.isCameraOn ? (
                      <Video className="h-3.5 w-3.5" />
                    ) : (
                      <VideoOff className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={voice.toggleScreenShare}
                    title={voice.isScreenSharing ? 'إيقاف مشاركة الشاشة' : 'مشاركة الشاشة'}
                    aria-label={voice.isScreenSharing ? 'إيقاف مشاركة الشاشة' : 'مشاركة الشاشة'}
                    className={`flex items-center justify-center rounded-lg py-2 transition-colors cursor-pointer ${
                      voice.isScreenSharing
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white dark:bg-[#181E2B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10'
                    }`}
                  >
                    {voice.isScreenSharing ? (
                      <Monitor className="h-3.5 w-3.5" />
                    ) : (
                      <MonitorOff className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
            )}

            <div className="px-3 py-2.5 border-t border-slate-200 dark:border-white/[0.06] flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowInviteModal(true)}
                className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5 text-indigo-500" />
                <span>دعوة أصدقاء</span>
              </button>

              {isServerOwner ? (
                <button
                  type="button"
                  title="حذف السيرفر"
                  aria-label="حذف السيرفر"
                  onClick={() =>
                    setConfirmState({
                      title: `حذف سيرفر ${activeServer.name}`,
                      description:
                        'سيؤدي حذف السيرفر إلى إزالته من قائمتك وحظر الوصول إليه للجميع. هل تريد المتابعة؟',
                      confirmLabel: 'حذف السيرفر',
                      onConfirm: async () => {
                        await deleteServer({ serverId: activeServer.id, uid: user.uid });
                        notify('تم حذف السيرفر');
                      },
                    })
                  }
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-500/20 text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ) : isServerVip ? (
                <span
                  title="عضو VIP مشرف دائم لا يمكنه حذف أو مغادرة السيرفر"
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-violet-500/30 bg-violet-500/10 px-2.5 text-[11px] font-bold text-violet-600 dark:text-violet-300"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" />
                  <span>VIP</span>
                </span>
              ) : (
                <button
                  type="button"
                  title="مغادرة السيرفر"
                  aria-label="مغادرة السيرفر"
                  onClick={() =>
                    setConfirmState({
                      title: `مغادرة ${activeServer.name}`,
                      description:
                        'هل تريد مغادرة هذا السيرفر؟ ستحتاج إلى رابط دعوة للعودة لاحقًا.',
                      confirmLabel: 'مغادرة',
                      onConfirm: async () => {
                        await leaveServer({ serverId: activeServer.id, uid: user.uid });
                        notify('تمت مغادرة السيرفر');
                      },
                    })
                  }
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-red-500 hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-5 text-center">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
              {selectedMembership?.kicked ? selectedMembership.serverName : 'لا يوجد سيرفر محدد'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {selectedMembership?.kicked
                ? 'تم إخراجك من هذا السيرفر، يمكنك إعادة الدخول من الشاشة الرئيسية.'
                : 'أنشئ سيرفرًا جديدًا أو انضم عبر رابط دعوة أو افتح الإعدادات.'}
            </p>
          </div>
        )}

        {/* Current User Footer (shows 10-digit numericId + quick Settings) */}
        <div className="p-3 bg-slate-200 dark:bg-[#0D1017] border-t border-slate-300 dark:border-white/[0.06] space-y-2.5 shrink-0">
          <PWAInstallButton className="w-full" />
          <div className="flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => {
                const copyTarget = userProfile?.numericId || user.uid;
                navigator.clipboard
                  ?.writeText(copyTarget)
                  .then(() => {
                    notify(
                      userProfile?.numericId
                        ? `تم نسخ الآي دي الرقمي: ${userProfile.numericId}`
                        : 'تم نسخ معرّفك الفريد'
                    );
                  })
                  .catch(() => {});
              }}
              title="نسخ الآي دي الرقمي (10 أرقام)"
              className="flex-1 flex items-center gap-2 min-w-0 text-right cursor-pointer"
            >
              <Avatar src={currentPhotoURL} name={currentDisplayName} size="sm" />
              <div className="min-w-0">
                <p className="text-xs font-bold truncate text-slate-900 dark:text-white">
                  {currentDisplayName}
                </p>
                <p className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400 truncate max-w-[120px]" dir="ltr">
                  {userProfile?.numericId ? `ID: ${userProfile.numericId}` : user.uid}
                </p>
              </div>
            </button>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => switchViewMode('settings')}
                title="الإعدادات"
                aria-label="الإعدادات"
                className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                  viewMode === 'settings'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-300/60 dark:hover:bg-white/10'
                }`}
              >
                <Settings className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                title="تسجيل الخروج"
                aria-label="تسجيل الخروج"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-red-500/15 hover:text-red-500 transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );

  return (
    <div className="h-dvh w-full flex overflow-hidden bg-slate-50 dark:bg-[#0B0E14] text-slate-900 dark:text-slate-100">
      {/* Desktop Navigation Columns (Servers + Channels/Friends/Settings) */}
      <div className="hidden md:flex h-full shrink-0">{NavigationColumns}</div>

      {/* Mobile Navigation Drawer (100% solid opaque surface & backdrop) */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="relative z-10 flex h-full bg-slate-200 dark:bg-[#080B10] shadow-2xl">
            {NavigationColumns}
          </div>
          <div
            className="flex-1 bg-black/85"
            onClick={() => setMobileNavOpen(false)}
          />
        </div>
      )}

      {/* Column 3 (Center): Home / Channel / Voice Stage / Friends DM / Settings */}
      <main className="relative flex-1 min-w-0 flex flex-col bg-white dark:bg-[#141821] overflow-hidden">
        {/* Top Channel / Section Header (always 100% opaque) */}
        <header className="relative z-10 h-14 px-4 flex items-center justify-between gap-3 border-b border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#141821] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="فتح قائمة السيرفرات والقنوات"
              className="relative flex md:hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
              {friendsBadgeCount > 0 && (
                <span className="absolute top-1 left-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[9px] font-bold text-white tabular-nums ring-2 ring-white dark:ring-[#141821]">
                  {friendsBadgeCount > 99 ? '99+' : friendsBadgeCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => switchViewMode('home')}
              title="الشاشة الرئيسية"
              aria-label="الشاشة الرئيسية"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border overflow-hidden transition-all cursor-pointer ${
                viewMode === 'home'
                  ? 'border-indigo-500 ring-2 ring-indigo-500/40 bg-[#080B10]'
                  : 'border-slate-200 dark:border-white/10 bg-[#080B10] hover:border-indigo-400'
              }`}
            >
              <img
                src="/app-icon.png?v=2"
                alt={appDisplayName}
                className="h-full w-full object-cover"
              />
            </button>

            {viewMode === 'home' ? (
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-display text-base font-bold truncate text-slate-900 dark:text-white">
                  {appDisplayName}
                </h1>
              </div>
            ) : viewMode === 'settings' ? (
              <div className="flex items-center gap-2 min-w-0">
                <Settings className="h-5 w-5 shrink-0 text-indigo-500" />
                <h1 className="font-display text-base font-bold truncate text-slate-900 dark:text-white">
                  الإعدادات والتخصيص
                </h1>
              </div>
            ) : viewMode === 'friends' ? (
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="h-5 w-5 shrink-0 text-indigo-500" />
                <h1 className="font-display text-base font-bold truncate text-slate-900 dark:text-white">
                  {selectedFriend ? selectedFriend.displayName : 'الأصدقاء والرسائل الخاصة'}
                </h1>
              </div>
            ) : activeChannel ? (
              <div className="flex items-center gap-2 min-w-0">
                {activeChannel.visibility === 'private' ? (
                  <Lock className="h-4 w-4 shrink-0 text-amber-500" />
                ) : activeChannel.visibility === 'hidden' ? (
                  <EyeOff className="h-4 w-4 shrink-0 text-violet-500" />
                ) : (
                  <Hash className="h-5 w-5 shrink-0 text-slate-400" />
                )}
                <h1 className="font-display text-base font-bold truncate text-slate-900 dark:text-white">
                  {activeChannel.name}
                </h1>
                {activeChannel.description && (
                  <>
                    <span className="hidden sm:inline text-slate-300 dark:text-white/15" aria-hidden="true">
                      |
                    </span>
                    <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-md">
                      {activeChannel.description}
                    </span>
                  </>
                )}
              </div>
            ) : (
              <h1 className="font-display text-base font-bold text-slate-900 dark:text-white">
                {appDisplayName}
              </h1>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => switchViewMode(viewMode === 'settings' ? 'home' : 'settings')}
              title={viewMode === 'settings' ? 'العودة للرئيسية' : 'صفحة الإعدادات'}
              aria-label={viewMode === 'settings' ? 'العودة للرئيسية' : 'صفحة الإعدادات'}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 h-9 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'settings'
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1A202C] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">
                {viewMode === 'settings' ? 'العودة للرئيسية' : 'الإعدادات'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowNotificationsModal(true)}
              aria-label="مركز الإشعارات وإعداداتها"
              title="مركز الإشعارات وإعداداتها"
              className="relative inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1A202C] h-9 w-9 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -left-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                </span>
              )}
            </button>

            {viewMode === 'servers' && activeServer && (
              <>
                <button
                  type="button"
                  onClick={() => setShowServerSettings(true)}
                  title="إعدادات السيرفر"
                  aria-label="إعدادات السيرفر"
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1A202C] h-9 w-9 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
                >
                  <Sliders className="h-4 w-4" />
                </button>

                {activeChannel && (
                  <button
                    type="button"
                    title={
                      notificationSettings.mutedChannelIds.includes(activeChannel.id)
                        ? 'إلغاء كتم إشعارات القناة'
                        : 'كتم إشعارات هذه القناة'
                    }
                    aria-label="كتم أو تفعيل إشعارات القناة"
                    onClick={() => {
                      const isMuted = notificationSettings.mutedChannelIds.includes(activeChannel.id);
                      const nextMuted = isMuted
                        ? notificationSettings.mutedChannelIds.filter((id) => id !== activeChannel.id)
                        : [...notificationSettings.mutedChannelIds, activeChannel.id];
                      saveNotificationSettings({
                        uid: user.uid,
                        settings: { ...notificationSettings, mutedChannelIds: nextMuted },
                      });
                      notify(
                        isMuted
                          ? `تم تفعيل إشعارات #${activeChannel.name}`
                          : `تم كتم إشعارات #${activeChannel.name}`
                      );
                    }}
                    className={`inline-flex items-center justify-center rounded-xl border h-9 w-9 transition-colors shrink-0 cursor-pointer ${
                      notificationSettings.mutedChannelIds.includes(activeChannel.id)
                        ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1A202C] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    {notificationSettings.mutedChannelIds.includes(activeChannel.id) ? (
                      <BellOff className="h-4 w-4" />
                    ) : (
                      <Bell className="h-4 w-4" />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowInviteModal(true)}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1A202C] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
                >
                  <UserPlus className="h-3.5 w-3.5 text-indigo-500" />
                  <span>دعوة</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (window.innerWidth < 1024) {
                      setMobileMembersOpen((v) => !v);
                    } else {
                      setShowMembersPanel((v) => !v);
                    }
                  }}
                  aria-label="إظهار أو إخفاء قائمة الأعضاء"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1A202C] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
                >
                  <Users className="h-4 w-4" />
                  <span className="tabular-nums">{members.length}</span>
                </button>
              </>
            )}
          </div>
        </header>

        {/* Active Voice & Video Stage */}
        {voice.activeVoice && viewMode !== 'settings' && (
          <VoiceStage
            serverId={voice.activeVoice.serverId}
            channelId={voice.activeVoice.channelId}
            channelName={voice.activeVoice.channelName}
            currentUid={user.uid}
            participants={voice.participants}
            speakingMap={voice.speakingMap}
            peerVolumes={memberVolumes}
            isMuted={voice.isMuted}
            isDeafened={voice.isDeafened}
            serverMuted={voice.serverMuted}
            serverDeafened={voice.serverDeafened}
            isCameraOn={voice.isCameraOn}
            cameraFacingMode={voice.cameraFacingMode}
            isScreenSharing={voice.isScreenSharing}
            localCameraStream={voice.localCameraStream}
            localScreenStream={voice.localScreenStream}
            remoteMediaMap={voice.remoteMediaMap}
            soundClips={allSoundClips}
            channelMessages={voiceChannelMessages.filter((m) => !blockedUids.has(m.senderId))}
            memes={userMemes}
            audioSettings={audioSettings}
            isPrivileged={
              voice.activeVoice.serverId === selectedServerId ? canDeleteMessages : false
            }
            isChatHidden={viewMode === 'servers' && isVoiceChatHidden}
            onToggleChatHidden={() => setIsVoiceChatHidden((v) => !v)}
            onDetachStream={(info) => {
              openDetachedStreamWindow(info, setDetachedStream).catch(() => {});
            }}
            onSendVoiceMessage={async (payload) => {
              if (!voice.activeVoice) return;
              await sendMessage({
                serverId: voice.activeVoice.serverId,
                channelId: voice.activeVoice.channelId,
                user,
                profile: userProfile,
                ...payload,
              });
            }}
            onDeleteVoiceMessage={async (messageId) => {
              if (!voice.activeVoice) return;
              await deleteMessage({
                serverId: voice.activeVoice.serverId,
                channelId: voice.activeVoice.channelId,
                messageId,
              });
              notify('تم حذف الرسالة');
            }}
            onNotify={notify}
            formatTime={formatMessageTime}
            onToggleMute={voice.toggleMute}
            onToggleDeafen={voice.toggleDeafen}
            onToggleCamera={voice.toggleCamera}
            onSwitchCamera={voice.switchCamera}
            onToggleScreenShare={voice.toggleScreenShare}
            onPlaySound={(clip) => voice.playSoundInVoice(clip.audioDataUrl)}
            onSelectParticipant={handleOpenMemberActionByUid}
            onOpenUserContextMenu={(pos, p) =>
              handleOpenUserContextMenu(pos, {
                uid: p.uid,
                displayName: p.displayName,
                photoURL: p.photoURL,
              })
            }
            onLeave={voice.leaveChannel}
          />
        )}

        {/* Active Private 1-on-1 Call or Mini-Community Stage */}
        {privateCall.activeCallId && privateCall.activeCallMeta && viewMode !== 'settings' && (
          <PrivateCallStage
            call={privateCall.activeCallMeta}
            currentUid={user.uid}
            participants={privateCall.participants}
            invitedProfiles={privateCall.invitedProfiles}
            speakingMap={privateCall.speakingMap}
            peerVolumes={memberVolumes}
            isMuted={privateCall.isMuted}
            isDeafened={privateCall.isDeafened}
            isCameraOn={privateCall.isCameraOn}
            cameraFacingMode={privateCall.cameraFacingMode}
            isScreenSharing={privateCall.isScreenSharing}
            localCameraStream={privateCall.localCameraStream}
            localScreenStream={privateCall.localScreenStream}
            remoteMediaMap={privateCall.remoteMediaMap}
            soundClips={allSoundClips}
            onToggleMute={privateCall.toggleMute}
            onToggleDeafen={privateCall.toggleDeafen}
            onToggleCamera={privateCall.toggleCamera}
            onSwitchCamera={privateCall.switchCamera}
            onToggleScreenShare={privateCall.toggleScreenShare}
            onPlaySound={(clip) => privateCall.playSoundInCall(clip.audioDataUrl)}
            onOpenAddParticipant={() => setShowAddCallParticipant(true)}
            onRenameCall={async (title) => {
              await updatePrivateCallTitle({ callId: privateCall.activeCallId!, title });
              notify('تم تحديث اسم المجتمع الصغير');
            }}
            onChangePeerVolume={(targetUid, vol) => {
              setMemberVolumes((prev) => ({ ...prev, [targetUid]: vol }));
              setMemberVolumePreference({ uid: user.uid, targetUid, volume: vol }).catch(() => {});
            }}
            onOpenUserContextMenu={(pos, p) =>
              handleOpenUserContextMenu(pos, {
                uid: p.uid,
                displayName: p.displayName,
                photoURL: p.photoURL,
              })
            }
            onDetachStream={(info) => {
              openDetachedStreamWindow(info, setDetachedStream).catch(() => {});
            }}
            onLeave={privateCall.leaveCall}
            onEndForAll={privateCall.endCallForAll}
          />
        )}

        {/* Center Viewport Content: Strictly isolated opaque containers per mode */}
        {voice.activeVoice && viewMode === 'servers' && isVoiceChatHidden ? null : viewMode === 'home' ? (
          <HomeScreen
            key="view-home"
            displayName={currentDisplayName}
            memberships={memberships}
            blockedServerIds={blockedServerIds}
            serverActiveCounts={serverActiveCounts}
            friends={friends}
            onlineFriendUids={onlineFriendUids}
            blockedUids={blockedUids}
            incomingRequests={incomingRequests}
            onAcceptFriendRequest={async (req) => {
              await acceptFriendRequest({ request: req, user, profile: userProfile });
              notifications
                .filter((n) => !n.read && n.type === 'friend_request' && n.fromUid === req.fromUid)
                .forEach((n) => {
                  markNotificationRead({ uid: user.uid, notifId: n.id }).catch(() => {});
                });
              notify(`أصبحتما صديقين مع ${req.fromName}`);
            }}
            onDeclineFriendRequest={async (reqId) => {
              await declineOrCancelFriendRequest(reqId);
              notify('تم رفض طلب الصداقة');
            }}
            onNotifyToast={notify}
            onSelectServer={(serverId) => {
              switchViewMode('servers');
              setSelectedServerId(serverId);
              setSelectedChannelId(null);
            }}
            onRejoinKickedServer={handleRejoinKicked}
            onBlockServer={(membership) => {
              setConfirmState({
                title: `حظر سيرفر ${membership.serverName}`,
                description: `هل تريد إخفاء وحظر سيرفر "${membership.serverName}"؟ يمكنك إلغاء الحظر لاحقًا من الإعدادات.`,
                confirmLabel: 'حظر السيرفر',
                onConfirm: async () => {
                  await blockServer({
                    uid: user.uid,
                    server: {
                      serverId: membership.serverId,
                      serverName: membership.serverName,
                      serverIconColor: membership.serverIconColor,
                      coverImage: membership.coverImage,
                    },
                  });
                  if (selectedServerId === membership.serverId) {
                    setSelectedServerId(null);
                  }
                  notify(`تم حظر سيرفر ${membership.serverName}`);
                },
              });
            }}
            onOpenCreateServer={() => setShowCreateServer(true)}
            onOpenJoinInvite={() => setShowJoinModal(true)}
            onSelectFriendDm={(friend) => {
              switchViewMode('friends');
              setSelectedFriendUid(friend.uid);
            }}
            onCallFriend={(friend) =>
              handleStartPrivateCall({
                uid: friend.uid,
                displayName: friend.displayName,
                photoURL: friend.photoURL,
              }).catch((err) =>
                notify(err instanceof Error ? err.message : 'تعذّر بدء المكالمة الخاصة')
              )
            }
            onOpenFriendsPage={() => {
              switchViewMode('friends');
              setMobileNavOpen(true);
            }}
            onOpenUserContextMenu={handleOpenUserContextMenu}
          />
        ) : viewMode === 'settings' ? (
          <SettingsView
            key="view-settings"
            user={user}
            userProfile={userProfile}
            appSettings={appSettings}
            audioSettings={audioSettings}
            isDark={isDark}
            onToggleTheme={() => setIsDark((d) => !d)}
            recentAccounts={recentAccounts}
            friends={friends}
            blocks={blocks}
            blockedServers={blockedServers}
            userMemes={userMemes}
            userSounds={userSounds}
            pushPermission={pushPermission}
            onEnablePushNotifications={handleEnablePushNotifications}
            onUpdateProfile={async (displayName, photoURL) => {
              await updateAccountProfile({
                user,
                displayName,
                photoURL,
                activeServerIds,
              });
            }}
            onSwitchAccount={handleSwitchAccount}
            onSignOut={handleSignOut}
            onSaveAppSettings={async (next) => {
              await saveAppSettings({ uid: user.uid, settings: next });
            }}
            onSaveAudioSettings={async (next) => {
              setAudioSettings(next);
              try {
                localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(next));
              } catch {
                // Ignore storage quota issues
              }
              await saveAudioSettings({ uid: user.uid, settings: next });
            }}
            onBlockByInput={async (input, category: BlockCategory) => {
              const target = await resolveUserTarget(input);
              if (!target) {
                throw new Error('لم يتم العثور على مستخدم بهذا الآي دي أو الرابط.');
              }
              await blockUser({
                uid: user.uid,
                target: {
                  uid: target.uid,
                  numericId: target.numericId,
                  displayName: target.displayName,
                  photoURL: target.photoURL,
                },
                category,
              });
            }}
            onBlockFriend={async (friend) => {
              await blockUser({
                uid: user.uid,
                target: {
                  uid: friend.uid,
                  numericId: friend.numericId,
                  displayName: friend.displayName,
                  photoURL: friend.photoURL,
                },
                category: 'friend',
              });
            }}
            onUnblockUser={(targetUid) => unblockUser({ uid: user.uid, targetUid })}
            onUnblockServer={(serverId) => unblockServer({ uid: user.uid, serverId })}
            onAddMeme={async (title, imageDataUrl) => {
              await addUserMeme({
                uid: user.uid,
                title,
                imageDataUrl,
                currentCount: userMemes.length,
              });
            }}
            onDeleteMeme={(memeId) => deleteUserMeme({ uid: user.uid, memeId })}
            onAddSound={async (title, audioDataUrl, durationSec) => {
              await addUserSound({
                user,
                profile: userProfile,
                title,
                audioDataUrl,
                durationSec,
                currentCount: userSounds.length,
              });
            }}
            onDeleteSound={(soundId) => deleteUserSound({ uid: user.uid, soundId })}
            onOpenProfilePreview={(idOrUid) => {
              if (userProfile) {
                setProfileCardTarget(userProfile);
              } else {
                resolveUserTarget(idOrUid).then((p) => {
                  if (p) setProfileCardTarget(p);
                });
              }
            }}
            onOpenChangeNumericId={() => setShowChangeNumericIdModal(true)}
            onNotify={notify}
            ownedServersWithMembers={ownedServersWithMembers}
            onUpdateVipPermissions={async (serverId, targetUid, permissions) => {
              await updateVipPermissions({ serverId, targetUid, permissions });
            }}
            onSetMemberRole={async (serverId, targetUid, role) => {
              await setMemberRole({ serverId, targetUid, role });
            }}
          />
        ) : viewMode === 'friends' ? (
          <DirectMessagePane
            key={`view-dm-${selectedFriend?.uid || 'empty'}`}
            currentUid={user.uid}
            friend={selectedFriend}
            isOnline={Boolean(selectedFriend && onlineFriendUids.has(selectedFriend.uid))}
            isFriendBlocked={Boolean(selectedFriend && blockedUids.has(selectedFriend.uid))}
            messages={dmMessages}
            loading={dmLoading}
            isMutedDm={Boolean(
              selectedFriend && notificationSettings.mutedDmIds.includes(selectedFriend.dmId)
            )}
            memes={userMemes}
            sounds={allSoundClips}
            audioSettings={audioSettings}
            onToggleMuteDm={() => {
              if (!selectedFriend) return;
              const dmId = selectedFriend.dmId;
              const isMuted = notificationSettings.mutedDmIds.includes(dmId);
              const nextMuted = isMuted
                ? notificationSettings.mutedDmIds.filter((id) => id !== dmId)
                : [...notificationSettings.mutedDmIds, dmId];
              saveNotificationSettings({
                uid: user.uid,
                settings: { ...notificationSettings, mutedDmIds: nextMuted },
              });
              notify(isMuted ? 'تم تفعيل تنبيهات المحادثة' : 'تم كتم تنبيهات المحادثة');
            }}
            onInviteFriend={(f) => setInviteFriendTarget(f)}
            onCallFriend={(f) =>
              handleStartPrivateCall({
                uid: f.uid,
                displayName: f.displayName,
                photoURL: f.photoURL,
              }).catch((err) =>
                notify(err instanceof Error ? err.message : 'تعذّر بدء المكالمة الخاصة')
              )
            }
            onBlockFriend={async (friend) => {
              await blockUser({
                uid: user.uid,
                target: {
                  uid: friend.uid,
                  numericId: friend.numericId,
                  displayName: friend.displayName,
                  photoURL: friend.photoURL,
                },
                category: 'friend',
              });
              notify(`تم حظر الصديق ${friend.displayName}`);
            }}
            onUnblockFriend={async (friendUid) => {
              await unblockUser({ uid: user.uid, targetUid: friendUid });
              notify('تم إلغاء الحظر');
            }}
            onSendMessage={async (payload) => {
              if (!selectedFriend) return;
              await sendDirectMessage({
                dmId: selectedFriend.dmId,
                recipientUid: selectedFriend.uid,
                user,
                profile: userProfile,
                ...payload,
              });
            }}
            onDeleteMessage={async (messageId) => {
              if (!selectedFriend) return;
              await deleteDirectMessage({ dmId: selectedFriend.dmId, messageId });
              notify('تم حذف الرسالة');
            }}
            onOpenUserContextMenu={handleOpenUserContextMenu}
            onNotify={notify}
            formatTime={formatMessageTime}
          />
        ) : !membershipsLoaded ? (
          <div
            key="view-servers-loading"
            className="flex-1 flex items-center justify-center p-8 text-sm text-slate-500 dark:text-slate-400 bg-white dark:bg-[#141821]"
          >
            جارٍ تحميل سيرفراتك...
          </div>
        ) : selectedMembership?.kicked ? (
          <div
            key="view-servers-kicked"
            className="flex-1 flex items-center justify-center p-6 bg-white dark:bg-[#141821]"
          >
            <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-amber-50 dark:bg-[#11151E] p-8 text-center space-y-4">
              <div
                style={{ backgroundColor: selectedMembership.serverIconColor }}
                className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-xl font-bold text-white"
              >
                {selectedMembership.serverName.charAt(0)}
              </div>
              <h2 className="font-display text-xl font-bold">
                تم إخراجك من سيرفر {selectedMembership.serverName}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                أخرجك مالك السيرفر بشكل عادي. لا يزال السيرفر ظاهرًا في قائمتك ويمكنك إعادة الدخول بضغطة واحدة بدون رابط دعوة.
              </p>
              <button
                type="button"
                disabled={rejoining}
                onClick={() => handleRejoinKicked(selectedMembership)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
              >
                <RotateCcw className={`h-4 w-4 ${rejoining ? 'animate-spin' : ''}`} />
                <span>{rejoining ? 'جارٍ إعادة الدخول...' : 'إعادة الدخول إلى السيرفر'}</span>
              </button>
            </div>
          </div>
        ) : !activeServer ? (
          <div
            key="view-servers-welcome"
            className="relative flex-1 flex items-center justify-center p-6 bg-white dark:bg-[#141821] overflow-hidden"
          >
            {/* Custom app background or default official logo watermark on welcome screen */}
            {hasCustomBackdrop ? (
              <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
                {appSettings.backgroundPreset === 'custom' && appSettings.customBackgroundImage ? (
                  <img
                    src={appSettings.customBackgroundImage}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : activeBgPreset?.accentStyle ? (
                  <div className="w-full h-full" style={{ background: activeBgPreset.accentStyle }} />
                ) : null}
                <div
                  className="absolute inset-0"
                  style={{
                    backgroundColor: `rgba(8, 11, 16, ${(appSettings.backgroundOverlayOpacity ?? 35) / 100})`,
                  }}
                />
              </div>
            ) : (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06] dark:opacity-[0.11]"
              >
                <img
                  src="/app-icon.png?v=2"
                  alt=""
                  className="h-[min(70vw,420px)] w-[min(70vw,420px)] rounded-3xl object-contain select-none"
                />
              </div>
            )}

            <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#11151E] p-8 text-center shadow-xl">
              <img
                src="/app-icon.png?v=2"
                alt={appDisplayName}
                className="mx-auto mb-4 h-16 w-16 rounded-2xl object-cover shadow-lg"
              />
              <h2 className="font-display text-2xl font-bold mb-2">مرحبًا بك في {appDisplayName}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
                أنشئ سيرفرك الخاص (حتى 50 عضوًا و50 مقطعًا صوتيًا)، أو افتح الإعدادات لتخصيص الخلفية والحساب ومكتبة الميمز والأصوات.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateServer(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>إنشاء سيرفر جديد</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowJoinModal(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#181D27] px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Link2 className="h-4 w-4" />
                  <span>الانضمام برابط دعوة</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchViewMode('settings')}
                  className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-5 py-3 text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Settings className="h-4 w-4" />
                  <span>الإعدادات والتخصيص</span>
                </button>
              </div>
            </div>
          </div>
        ) : !activeChannel ? (
          <div
            key="view-servers-no-channel"
            className="relative flex-1 flex items-center justify-center p-6 text-center bg-white dark:bg-[#141821] overflow-hidden"
          >
            {!hasCustomBackdrop && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.06] dark:opacity-[0.11]"
              >
                <img
                  src="/app-icon.png?v=2"
                  alt=""
                  className="h-[min(64vw,340px)] w-[min(64vw,340px)] rounded-3xl object-contain select-none"
                />
              </div>
            )}
            <div className="relative z-10 space-y-4">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                لا توجد قنوات نصية في هذا السيرفر بعد.
              </p>
              {canManageChannels && (
                <button
                  type="button"
                  onClick={() => setShowCreateChannel(true)}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>إنشاء قناة نصية</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div
            key={`view-channel-${selectedServerId}-${selectedChannelId}`}
            className="relative flex-1 flex flex-col min-h-0 bg-white dark:bg-[#141821] overflow-hidden"
          >
            {/* Custom app background OR official logo watermark behind server messages */}
            {hasCustomBackdrop ? (
              <div aria-hidden="true" className="absolute inset-0 pointer-events-none z-0">
                {appSettings.backgroundPreset === 'custom' && appSettings.customBackgroundImage ? (
                  <img
                    src={appSettings.customBackgroundImage}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : activeBgPreset?.accentStyle ? (
                  <div className="w-full h-full" style={{ background: activeBgPreset.accentStyle }} />
                ) : null}
                <div
                  className="absolute inset-0"
                  style={{
                    backgroundColor: isDark
                      ? `rgba(11, 14, 20, ${Math.max(0.45, (appSettings.backgroundOverlayOpacity ?? 35) / 100)})`
                      : `rgba(255, 255, 255, ${Math.max(0.65, (appSettings.backgroundOverlayOpacity ?? 35) / 100)})`,
                  }}
                />
              </div>
            ) : (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center opacity-[0.05] dark:opacity-[0.09]"
              >
                <img
                  src="/app-icon.png?v=2"
                  alt=""
                  className="h-[min(64vw,340px)] w-[min(64vw,340px)] rounded-3xl object-contain select-none"
                />
              </div>
            )}

            {/* Disabled Server Banner (Owner can reactivate/delete) */}
            {activeServer.disabled && (
              <div className="relative z-10 px-4 sm:px-6 py-3 border-b border-red-500/30 bg-red-50 dark:bg-[#231217] flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 text-xs font-bold text-red-700 dark:text-red-300">
                  <Power className="h-4 w-4 shrink-0" />
                  <span>تم إيقاف هذا السيرفر من قِبل المالك — الإرسال والاتصال الصوتي معطّلان مؤقتًا.</span>
                </div>
                {isServerOwner && (
                  <button
                    type="button"
                    onClick={async () => {
                      await setServerDisabled({ serverId: activeServer.id, disabled: false });
                      notify('تمت إعادة تفعيل السيرفر');
                    }}
                    className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    إعادة تفعيل السيرفر
                  </button>
                )}
              </div>
            )}

            {/* Synchronized Server Music Bot Player (100% opaque, above messages) */}
            {selectedServerId && !activeServer.disabled && canAccessSelectedChannel && (
              <MusicBotPlayer
                musicState={serverMusicState}
                isDeafened={voice.isDeafened || voice.serverDeafened}
                onTogglePlay={async (nextPlaying) => {
                  await toggleServerMusicPlayState({
                    serverId: selectedServerId,
                    user,
                    profile: userProfile,
                    isPlaying: nextPlaying,
                  });
                }}
                onSkip={async () => {
                  await skipServerMusic({
                    serverId: selectedServerId,
                    user,
                    profile: userProfile,
                  });
                }}
                onStop={async () => {
                  await stopServerMusic({
                    serverId: selectedServerId,
                    user,
                    profile: userProfile,
                  });
                  notify('تم إيقاف بوت الموسيقى');
                }}
              />
            )}

            {/* Private Channel Gate OR Message Feed */}
            {!canAccessSelectedChannel ? (
              <div className="relative z-10 flex-1 flex items-center justify-center p-6">
                <div className="w-full max-w-md rounded-2xl border border-amber-500/30 bg-slate-50 dark:bg-[#11151E] p-7 text-center space-y-4 shadow-xl">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
                    <Lock className="h-7 w-7" />
                  </div>
                  <h2 className="font-display text-lg font-bold">
                    قناة #{activeChannel.name} خاصة
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    هذه القناة مخصصة للأعضاء المصرح لهم فقط. أرسل طلب دخول ليراجعه مالك السيرفر أو أحد أعضاء VIP.
                  </p>
                  <button
                    type="button"
                    disabled={requestingAccessChannelId === activeChannel.id || activeServer.disabled}
                    onClick={async () => {
                      setRequestingAccessChannelId(activeChannel.id);
                      try {
                        await requestChannelAccess({
                          serverId: activeServer.id,
                          serverName: activeServer.name,
                          serverIconColor: activeServer.iconColor,
                          channelId: activeChannel.id,
                          channelName: activeChannel.name,
                          user,
                          profile: userProfile,
                          privilegedUids: Array.from(
                            new Set([
                              activeServer.ownerId,
                              ...members
                                .filter((m) => m.role === 'owner' || m.role === 'vip')
                                .map((m) => m.uid),
                            ])
                          ),
                        });
                        notify(`تم إرسال طلب دخول إلى #${activeChannel.name}`);
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'تعذّر إرسال الطلب');
                      } finally {
                        setRequestingAccessChannelId(null);
                      }
                    }}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-500 disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {requestingAccessChannelId === activeChannel.id
                        ? 'جارٍ الإرسال...'
                        : 'طلب الدخول'}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative z-10 flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
                {/* Channel Intro */}
                <div className="pb-5 mb-2 border-b border-slate-200 dark:border-white/[0.08]">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
                    <Hash className="h-6 w-6" />
                  </div>
                  <h2 className="font-display text-xl font-bold mb-1">
                    مرحبًا بك في قناة #{activeChannel.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {activeChannel.description ||
                      'هذه بداية المحادثة في هذه القناة النصية. الرسائل هنا محمية ومحصورة بأعضاء السيرفر فقط.'}
                  </p>
                </div>

                {messagesLoading ? (
                  <div className="space-y-3 py-4">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex items-start gap-3 animate-pulse">
                        <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-white/10 shrink-0" />
                        <div className="space-y-2 flex-1">
                          <div className="h-3 w-32 rounded bg-slate-200 dark:bg-white/10" />
                          <div className="h-4 w-3/4 rounded bg-slate-200 dark:bg-white/10" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : visibleChannelMessages.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    لا توجد رسائل بعد. اكتب أول رسالة لبدء الحديث!
                  </div>
                ) : (
                  visibleChannelMessages.map((msg) => {
                    const isSenderOwner = activeServer.ownerId === msg.senderId;
                    const senderMember = members.find((m) => m.uid === msg.senderId);
                    const isSenderVip = senderMember?.role === 'vip';
                    const canDelete = canDeleteMessages || msg.senderId === user.uid;

                    return (
                      <ChannelMessageItem
                        key={msg.id}
                        msg={msg}
                        serverId={selectedServerId!}
                        channelId={selectedChannelId!}
                        isSenderOwner={isSenderOwner}
                        isSenderVip={isSenderVip}
                        canDelete={canDelete}
                        formatTime={formatMessageTime}
                        onOpenSenderAction={() => handleOpenMemberActionByUid(msg.senderId)}
                        onOpenContextMenu={(pos) =>
                          handleOpenUserContextMenu(pos, {
                            uid: msg.senderId,
                            displayName: msg.senderName,
                            photoURL: msg.senderPhotoURL,
                            numericId: senderMember?.numericId,
                          })
                        }
                        onPlayBotLink={async () => {
                          if (!selectedServerId) return;
                          const parsed = parseMediaUrl(msg.mediaLinkUrl!, msg.mediaLinkTitle);
                          if (!parsed) {
                            notify('الرابط غير صالح للتشغيل.');
                            return;
                          }
                          const res = await playOrQueueServerMusic({
                            serverId: selectedServerId,
                            user,
                            profile: userProfile,
                            media: parsed,
                          });
                          notify(
                            res.status === 'queued'
                              ? `تمت إضافة "${parsed.title}" لقائمة الانتظار`
                              : `بدأ تشغيل "${parsed.title}" في بوت الموسيقى`
                          );
                        }}
                        onDelete={() =>
                          setConfirmState({
                            title: 'حذف الرسالة',
                            description: 'هل أنت متأكد من حذف هذه الرسالة؟ لا يمكن التراجع عن هذا الإجراء.',
                            confirmLabel: 'حذف الرسالة',
                            onConfirm: async () => {
                              await deleteMessage({
                                serverId: selectedServerId!,
                                channelId: selectedChannelId!,
                                messageId: msg.id,
                              });
                              notify('تم حذف الرسالة');
                            },
                          })
                        }
                      />
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>
            )}

            {/* Channel (+ Link Player) / Memes / Soundboard Picker Drawer */}
            {channelMediaDrawer !== 'none' && (
              <div className="relative z-10 px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#10141D] max-h-72 overflow-y-auto shrink-0">
                {channelMediaDrawer === 'link' ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
                          <Link2 className="h-3.5 w-3.5" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            تشغيل أو مشاركة رابط أغنية / فيديو (+)
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            الصق رابط يوتيوب أو MP3 أو MP4 لتشغيله في بوت الموسيقى أو مشاركته في القناة.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setChannelMediaDrawer('none');
                          setPlusLinkError(null);
                        }}
                        aria-label="إغلاق نافذة الرابط"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-2">
                      <input
                        type="url"
                        dir="ltr"
                        maxLength={VALIDATION_LIMITS.MEDIA_LINK_MAX_LEN}
                        value={plusLinkUrl}
                        onChange={(e) => {
                          setPlusLinkUrl(e.target.value);
                          setPlusLinkError(null);
                        }}
                        placeholder="https://www.youtube.com/watch?v=..."
                        className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                      <input
                        type="text"
                        maxLength={VALIDATION_LIMITS.MEDIA_LINK_TITLE_MAX_LEN}
                        value={plusLinkTitle}
                        onChange={(e) => setPlusLinkTitle(e.target.value)}
                        placeholder="عنوان المقطع (اختياري)"
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] px-3 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>

                    {plusLinkError && (
                      <p className="text-xs font-medium text-red-600 dark:text-red-400">
                        {plusLinkError}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={plusLinkSubmitting || !plusLinkUrl.trim()}
                          onClick={() => handlePlusLinkSubmit('bot')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" />
                          <span>
                            {plusLinkSubmitting ? 'جارٍ التشغيل...' : 'تشغيل عبر بوت الموسيقى'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={plusLinkSubmitting || !plusLinkUrl.trim()}
                          onClick={() => handlePlusLinkSubmit('share')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-50 cursor-pointer"
                        >
                          <Link2 className="h-3.5 w-3.5 text-emerald-500" />
                          <span>إرسال كرابط في الشات</span>
                        </button>
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        أو اكتب <code className="font-mono text-indigo-500">/play الرابط</code> في الشات
                      </span>
                    </div>
                  </div>
                ) : channelMediaDrawer === 'memes' ? (
                  userMemes.length === 0 ? (
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        لا توجد ميمز في مكتبتك بعد.
                      </p>
                      <button
                        type="button"
                        onClick={() => switchViewMode('settings')}
                        className="text-xs font-bold text-indigo-500 hover:underline cursor-pointer"
                      >
                        إضافة ميمز من الإعدادات
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {userMemes.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={async () => {
                            setChannelMediaDrawer('none');
                            await sendMessage({
                              serverId: selectedServerId!,
                              channelId: selectedChannelId!,
                              text: messageInput.trim(),
                              user,
                              profile: userProfile,
                              memeUrl: m.imageDataUrl,
                              memeTitle: m.title,
                            });
                            setMessageInput('');
                          }}
                          className="rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] hover:border-indigo-500 transition-colors cursor-pointer text-right"
                        >
                          <img src={m.imageDataUrl} alt={m.title} className="w-full h-16 object-cover" />
                          <p className="px-1.5 py-1 text-[10px] font-semibold truncate">{m.title}</p>
                        </button>
                      ))}
                    </div>
                  )
                ) : allSoundClips.length === 0 ? (
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      لا توجد مقاطع صوتية محفوظة (الحد الأقصى {VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC} ثانية للمقطع).
                    </p>
                    {canManageSounds && (
                      <button
                        type="button"
                        onClick={() => setShowServerSettings(true)}
                        className="text-xs font-bold text-emerald-500 hover:underline cursor-pointer"
                      >
                        إضافة صوت للسيرفر
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {allSoundClips.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={async () => {
                          setChannelMediaDrawer('none');
                          await sendMessage({
                            serverId: selectedServerId!,
                            channelId: selectedChannelId!,
                            text: messageInput.trim(),
                            user,
                            profile: userProfile,
                            soundUrl: s.audioDataUrl,
                            soundTitle: s.title,
                            soundDuration: s.durationSec,
                          });
                          setMessageInput('');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>{s.title}</span>
                        <span className="font-mono text-[10px] opacity-75">
                          {s.durationSec.toFixed(1)}ث
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Message Composer (100% opaque surface, hidden when channel is private & locked or server disabled) */}
            {canAccessSelectedChannel && !activeServer.disabled && (
              <form
                onSubmit={handleSendMessage}
                className="relative z-10 px-4 sm:px-6 pb-4 pt-2 border-t border-slate-200 dark:border-white/[0.06] bg-white dark:bg-[#141821] shrink-0"
              >
                <div className="flex items-end gap-1.5 sm:gap-2 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0E1219] px-2.5 sm:px-3 py-2 focus-within:ring-2 focus-within:ring-indigo-500/70 transition-shadow">
                  <button
                    type="button"
                    onClick={() => {
                      setPlusLinkError(null);
                      setChannelMediaDrawer((d) => (d === 'link' ? 'none' : 'link'));
                    }}
                    title="إضافة رابط أغنية أو فيديو وتشغيله (+)"
                    aria-label="إضافة رابط وتشغيله (+)"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                      channelMediaDrawer === 'link'
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/15'
                    }`}
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <label
                    htmlFor="channel-file-upload"
                    title="رفع صورة أو ملف (حتى 5 ميجا)"
                    aria-label="رفع صورة أو ملف"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10 transition-colors cursor-pointer"
                  >
                    <Paperclip className={`h-4 w-4 ${uploadingChannelFile ? 'animate-pulse text-indigo-500' : ''}`} />
                    <input
                      id="channel-file-upload"
                      type="file"
                      disabled={uploadingChannelFile}
                      onChange={handleChannelFileUpload}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setChannelMediaDrawer((d) => (d === 'memes' ? 'none' : 'memes'))
                    }
                    title="إرسال ميم من مكتبتك"
                    aria-label="إرسال ميم"
                    className={`hidden sm:flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                      channelMediaDrawer === 'memes'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10'
                    }`}
                  >
                    <Sparkles className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setChannelMediaDrawer((d) => (d === 'sounds' ? 'none' : 'sounds'))
                    }
                    title={`إرسال مقطع صوتي (≤ ${VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC}ث)`}
                    aria-label="إرسال مقطع صوتي"
                    className={`hidden sm:flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors cursor-pointer ${
                      channelMediaDrawer === 'sounds'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10'
                    }`}
                  >
                    <Music className="h-4 w-4" />
                  </button>
                  <HoldToRecordMicButton
                    audioSettings={audioSettings}
                    onRecorded={handleSendVoiceNoteInChannel}
                    onError={notify}
                  />
                  <textarea
                    rows={1}
                    maxLength={VALIDATION_LIMITS.MESSAGE_TEXT_MAX_LEN}
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    placeholder={`أرسل رسالة في #${activeChannel.name}`}
                    className="flex-1 resize-none bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none max-h-36 py-1.5 leading-relaxed"
                  />
                  <button
                    type="submit"
                    disabled={sending || !messageInput.trim()}
                    aria-label="إرسال الرسالة"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    <SendHorizontal className="h-4 w-4 rotate-180" />
                  </button>
                </div>
                {messageInput.length > 1700 && (
                  <p className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 text-left">
                    {messageInput.length} / {VALIDATION_LIMITS.MESSAGE_TEXT_MAX_LEN}
                  </p>
                )}
              </form>
            )}
          </div>
        )}
      </main>

      {/* Column 4 (Leftmost in RTL): Members Sidebar */}
      {viewMode === 'servers' && activeServer && showMembersPanel && (
        <aside
          aria-label="قائمة الأعضاء"
          className="hidden lg:flex w-64 shrink-0 flex-col bg-slate-100 dark:bg-[#11151E] border-r border-slate-200 dark:border-white/[0.06]"
        >
          <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-white/[0.06] shrink-0">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              الأعضاء · <span className="tabular-nums">{members.length}/{VALIDATION_LIMITS.MAX_SERVER_MEMBERS}</span>
            </span>
            {canBanMembers && (
              <button
                type="button"
                onClick={() => setShowBannedModal(true)}
                title="قائمة المحظورين"
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-amber-600 dark:text-amber-400 font-semibold hover:bg-amber-500/10 transition-colors cursor-pointer"
              >
                <ShieldBan className="h-3.5 w-3.5" />
                <span>المحظورون ({bans.length})</span>
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-5">
            {ownerMembers.length > 0 && (
              <div>
                <p className="px-2 mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  المالك — <span className="tabular-nums">{ownerMembers.length}</span>
                </p>
                <div className="space-y-1">{ownerMembers.map(renderMemberRow)}</div>
              </div>
            )}

            {vipMembers.length > 0 && (
              <div>
                <p className="px-2 mb-1.5 text-[11px] font-semibold text-violet-600 dark:text-violet-400">
                  أعضاء VIP — <span className="tabular-nums">{vipMembers.length}</span>
                </p>
                <div className="space-y-1">{vipMembers.map(renderMemberRow)}</div>
              </div>
            )}

            {regularMembers.length > 0 && (
              <div>
                <p className="px-2 mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  الأعضاء — <span className="tabular-nums">{regularMembers.length}</span>
                </p>
                <div className="space-y-1">{regularMembers.map(renderMemberRow)}</div>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Mobile Members Slide-over Drawer (100% solid opaque backdrop) */}
      {viewMode === 'servers' && activeServer && mobileMembersOpen && (
        <div className="fixed inset-0 z-40 flex justify-end lg:hidden">
          <div
            className="flex-1 bg-black/85"
            onClick={() => setMobileMembersOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full flex flex-col bg-slate-100 dark:bg-[#11151E] border-r border-slate-200 dark:border-white/[0.06] shadow-2xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-white/[0.06]">
              <span className="text-sm font-bold">
                الأعضاء · <span className="tabular-nums">{members.length}/{VALIDATION_LIMITS.MAX_SERVER_MEMBERS}</span>
              </span>
              <div className="flex items-center gap-1">
                {canBanMembers && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMembersOpen(false);
                      setShowBannedModal(true);
                    }}
                    title="المحظورون"
                    className="flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-amber-500 hover:bg-amber-500/10 cursor-pointer"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>{bans.length}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMobileMembersOpen(false)}
                  aria-label="إغلاق قائمة الأعضاء"
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-5">
              {ownerMembers.length > 0 && (
                <div>
                  <p className="px-2 mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    المالك — <span className="tabular-nums">{ownerMembers.length}</span>
                  </p>
                  <div className="space-y-1">{ownerMembers.map(renderMemberRow)}</div>
                </div>
              )}
              {vipMembers.length > 0 && (
                <div>
                  <p className="px-2 mb-1.5 text-[11px] font-semibold text-violet-600 dark:text-violet-400">
                    أعضاء VIP — <span className="tabular-nums">{vipMembers.length}</span>
                  </p>
                  <div className="space-y-1">{vipMembers.map(renderMemberRow)}</div>
                </div>
              )}
              {regularMembers.length > 0 && (
                <div>
                  <p className="px-2 mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    الأعضاء — <span className="tabular-nums">{regularMembers.length}</span>
                  </p>
                  <div className="space-y-1">{regularMembers.map(renderMemberRow)}</div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[80] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-900 dark:bg-[#1C2230] px-4 py-2.5 text-xs font-semibold text-white shadow-xl max-w-[92vw] sm:max-w-md whitespace-normal text-center leading-relaxed"
        >
          {toastMsg}
        </div>
      )}

      {/* Modals */}
      {showCreateServer && (
        <CreateServerModal
          onClose={() => setShowCreateServer(false)}
          onCreate={handleCreateServer}
        />
      )}

      {showCreateChannel && activeServer && (
        <CreateChannelModal
          serverName={activeServer.name}
          defaultType={createChannelDefaultType}
          members={members}
          onClose={() => setShowCreateChannel(false)}
          onCreate={handleCreateChannel}
        />
      )}

      {channelPrivacyTarget && activeServer && (
        <ChannelPrivacyModal
          channel={channelPrivacyTarget}
          members={members}
          accessRequests={channelAccessRequests}
          onSave={async (data) => {
            const privilegedUids = members
              .filter((m) => m.role === 'owner' || m.role === 'vip')
              .map((m) => m.uid);
            await updateChannelPrivacy({
              serverId: activeServer.id,
              channelId: channelPrivacyTarget.id,
              ...data,
              privilegedUids: Array.from(new Set([activeServer.ownerId, ...privilegedUids])),
            });
            notify(`تم تحديث خصوصية #${data.name}`);
          }}
          onRespondRequest={async (req, approve) => {
            await respondChannelAccessRequest({
              serverId: activeServer.id,
              serverName: activeServer.name,
              serverIconColor: activeServer.iconColor,
              request: req,
              approve,
              reviewer: user,
              reviewerProfile: userProfile,
            });
            notify(
              approve
                ? `تمت الموافقة على دخول ${req.requesterName}`
                : `تم رفض طلب ${req.requesterName}`
            );
          }}
          onClose={() => setChannelPrivacyTarget(null)}
        />
      )}

      {showInviteModal && activeServer && (
        <InviteFriendsModal
          serverName={activeServer.name}
          inviteCode={activeServer.defaultInviteCode}
          onRegenerate={() =>
            createNewInvite({
              serverId: activeServer.id,
              serverName: activeServer.name,
              serverIconColor: activeServer.iconColor,
              isOwner: isServerOwner,
              user,
            })
          }
          onClose={() => setShowInviteModal(false)}
        />
      )}

      {showJoinModal && (
        <JoinInviteModal
          initialCode={pendingInviteCode}
          onLookup={lookupInvite}
          onJoin={handleJoinInvite}
          onClose={() => {
            setShowJoinModal(false);
            setPendingInviteCode(null);
            if (window.location.search.includes('invite=')) {
              window.history.replaceState({}, '', '/');
            }
          }}
        />
      )}

      {profileCardTarget && (
        <ProfileCardModal
          profile={profileCardTarget}
          isSelf={profileCardTarget.uid === user.uid}
          isFriend={friends.some((f) => f.uid === profileCardTarget.uid)}
          isBlocked={blockedUids.has(profileCardTarget.uid)}
          hasPendingOutgoing={outgoingRequests.some((r) => r.toUid === profileCardTarget.uid)}
          hasPendingIncoming={incomingRequests.some((r) => r.fromUid === profileCardTarget.uid)}
          onAddFriend={async () => {
            await sendFriendRequest({
              targetInput: profileCardTarget.numericId || profileCardTarget.uid,
              user,
              profile: userProfile,
            });
            notify(`تم إرسال طلب صداقة إلى ${profileCardTarget.displayName}`);
          }}
          onAcceptRequest={async () => {
            const matching = incomingRequests.find((r) => r.fromUid === profileCardTarget.uid);
            if (!matching) return;
            await acceptFriendRequest({ request: matching, user, profile: userProfile });
            notifications
              .filter((n) => !n.read && n.type === 'friend_request' && n.fromUid === matching.fromUid)
              .forEach((n) => {
                markNotificationRead({ uid: user.uid, notifId: n.id }).catch(() => {});
              });
            setSelectedFriendUid(matching.fromUid);
            notify(`أصبحتما صديقين مع ${matching.fromName}`);
          }}
          onStartPrivateCall={async () => {
            await handleStartPrivateCall({
              uid: profileCardTarget.uid,
              displayName: profileCardTarget.displayName,
              photoURL: profileCardTarget.photoURL,
            });
          }}
          onBlock={async () => {
            await blockUser({
              uid: user.uid,
              target: {
                uid: profileCardTarget.uid,
                numericId: profileCardTarget.numericId,
                displayName: profileCardTarget.displayName,
                photoURL: profileCardTarget.photoURL,
              },
              category: friends.some((f) => f.uid === profileCardTarget.uid) ? 'friend' : 'user',
            });
            notify(`تم حظر ${profileCardTarget.displayName}`);
          }}
          onUnblock={async () => {
            await unblockUser({ uid: user.uid, targetUid: profileCardTarget.uid });
            notify(`تم إلغاء حظر ${profileCardTarget.displayName}`);
          }}
          onOpenChangeNumericId={() => {
            setProfileCardTarget(null);
            setShowChangeNumericIdModal(true);
          }}
          onNotify={notify}
          onClose={() => setProfileCardTarget(null)}
        />
      )}

      {showChangeNumericIdModal && userProfile && (
        <ChangeNumericIdModal
          userProfile={userProfile}
          onCheckAvailability={(rawId) =>
            checkNumericIdAvailability({
              rawInput: rawId,
              currentUid: user.uid,
              currentNumericId: userProfile.numericId,
            })
          }
          onSubmitNewId={async (newId) => {
            const updated = await changeUserNumericId({
              user,
              newNumericIdInput: newId,
              activeServerIds,
            });
            setUserProfile(updated);
            setRecentAccounts(
              saveRecentAccountEntry({
                uid: user.uid,
                numericId: updated.numericId,
                displayName: updated.displayName,
                email: user.email || undefined,
                photoURL: updated.photoURL,
                lastUsedAt: Date.now(),
              })
            );
            notify(`تم تغيير معرّفك بنجاح إلى ${updated.numericId}`);
          }}
          onClose={() => setShowChangeNumericIdModal(false)}
        />
      )}

      {memberActionTarget && activeServer && (
        <MemberActionModal
          member={memberActionTarget}
          serverName={activeServer.name}
          isSelf={memberActionTarget.uid === user.uid}
          isServerOwner={isServerOwner}
          currentUserRole={myMemberRole}
          canModerateVoice={canModerateVoice}
          canRemoveMembers={canRemoveMembers}
          localVolume={memberVolumes[memberActionTarget.uid] ?? 100}
          currentVoiceChannelId={memberVoiceChannelMap[memberActionTarget.uid] || null}
          voiceChannels={voiceChannels}
          onChangeLocalVolume={(vol) =>
            setMemberVolumes((prev) => ({ ...prev, [memberActionTarget.uid]: vol }))
          }
          onSaveLocalVolume={(vol) =>
            setMemberVolumePreference({
              uid: user.uid,
              targetUid: memberActionTarget.uid,
              volume: vol,
            })
          }
          onStartPrivateCall={async () => {
            await handleStartPrivateCall({
              uid: memberActionTarget.uid,
              displayName: memberActionTarget.displayName,
              photoURL: memberActionTarget.photoURL,
            });
          }}
          onToggleVip={
            isServerOwner
              ? async () => {
                  const nextRole = memberActionTarget.role === 'vip' ? 'member' : 'vip';
                  await setMemberRole({
                    serverId: activeServer.id,
                    targetUid: memberActionTarget.uid,
                    role: nextRole,
                  });
                  setMemberActionTarget((prev) =>
                    prev ? { ...prev, role: nextRole } : null
                  );
                  notify(
                    nextRole === 'vip'
                      ? `تم منح ${memberActionTarget.displayName} رتبة VIP`
                      : `تمت إزالة رتبة VIP عن ${memberActionTarget.displayName}`
                  );
                }
              : undefined
          }
          onToggleServerMute={async () => {
            const nextMuted = !memberActionTarget.serverMuted;
            await setMemberModeration({
              serverId: activeServer.id,
              targetUid: memberActionTarget.uid,
              serverMuted: nextMuted,
              serverDeafened: Boolean(memberActionTarget.serverDeafened),
              voiceChannelId: memberVoiceChannelMap[memberActionTarget.uid],
            });
            setMemberActionTarget((prev) => (prev ? { ...prev, serverMuted: nextMuted } : null));
            notify(
              nextMuted
                ? `تم كتم مايك ${memberActionTarget.displayName}`
                : `تم إلغاء كتم مايك ${memberActionTarget.displayName}`
            );
          }}
          onToggleServerDeafen={async () => {
            const nextDeafened = !memberActionTarget.serverDeafened;
            await setMemberModeration({
              serverId: activeServer.id,
              targetUid: memberActionTarget.uid,
              serverMuted: Boolean(memberActionTarget.serverMuted),
              serverDeafened: nextDeafened,
              voiceChannelId: memberVoiceChannelMap[memberActionTarget.uid],
            });
            setMemberActionTarget((prev) =>
              prev ? { ...prev, serverDeafened: nextDeafened } : null
            );
            notify(
              nextDeafened
                ? `تم عزل صوت ${memberActionTarget.displayName}`
                : `تم إلغاء عزل صوت ${memberActionTarget.displayName}`
            );
          }}
          onDisconnectFromVoice={async () => {
            const vcId = memberVoiceChannelMap[memberActionTarget.uid];
            if (!vcId) return;
            await disconnectMemberFromVoice({
              serverId: activeServer.id,
              targetUid: memberActionTarget.uid,
              voiceChannelId: vcId,
            });
            notify(`تم فصل ${memberActionTarget.displayName} من القناة الصوتية`);
          }}
          onMoveVoiceChannel={async (targetChannelId, targetChannelName) => {
            await moveMemberToVoiceChannel({
              serverId: activeServer.id,
              targetUid: memberActionTarget.uid,
              targetChannelId,
              targetChannelName,
            });
            notify(`تم نقل ${memberActionTarget.displayName} إلى "${targetChannelName}"`);
          }}
          onOpenRemoveChoice={() => setRemoveMemberTarget(memberActionTarget)}
          onBlockUser={async () => {
            await blockUser({
              uid: user.uid,
              target: {
                uid: memberActionTarget.uid,
                numericId: memberActionTarget.numericId,
                displayName: memberActionTarget.displayName,
                photoURL: memberActionTarget.photoURL,
              },
              category: friends.some((f) => f.uid === memberActionTarget.uid) ? 'friend' : 'user',
            });
            notify(`تم حظر ${memberActionTarget.displayName}`);
          }}
          onNotify={notify}
          onClose={() => setMemberActionTarget(null)}
        />
      )}

      {showServerSettings && activeServer && (
        <ServerSettingsModal
          server={activeServer}
          currentUid={user.uid}
          isServerOwner={isServerOwner}
          isServerPrivileged={isServerPrivileged}
          canManageServer={canManageServer}
          canManageSounds={canManageSounds}
          canBanMembers={canBanMembers}
          members={members}
          serverSounds={serverSounds}
          bans={bans}
          onUpdateServerProfile={async (data) => {
            await updateServerProfile({
              serverId: activeServer.id,
              uid: user.uid,
              ...data,
            });
            notify('تم حفظ تخصيص السيرفر');
          }}
          onSetMemberRole={
            isServerOwner
              ? async (targetUid, role) => {
                  await setMemberRole({
                    serverId: activeServer.id,
                    targetUid,
                    role,
                  });
                  notify(role === 'vip' ? 'تم منح رتبة VIP للعضو' : 'تمت إزالة رتبة VIP');
                }
              : undefined
          }
          onAddServerSound={async (title, audioDataUrl, durationSec) => {
            await addServerSound({
              serverId: activeServer.id,
              user,
              profile: userProfile,
              title,
              audioDataUrl,
              durationSec,
              currentCount: serverSounds.length,
            });
          }}
          onDeleteServerSound={async (soundId) => {
            await deleteServerSound({ serverId: activeServer.id, soundId });
            notify('تم حذف المقطع الصوتي من السيرفر');
          }}
          onUnban={async (targetUid) => {
            await unbanMember({ serverId: activeServer.id, targetUid });
            notify('تم رفع الحظر بنجاح');
          }}
          onResetServer={() =>
            setConfirmState({
              title: `إعادة ضبط سيرفر ${activeServer.name}`,
              description:
                'سيتم إعادة تعيين لون وغلاف السيرفر وتجديد رابط الدعوة وإيقاف مشغّل الموسيقى الحالي.',
              confirmLabel: 'إعادة الضبط',
              destructive: true,
              onConfirm: async () => {
                await resetServerState({
                  serverId: activeServer.id,
                  uid: user.uid,
                  serverName: activeServer.name,
                  user,
                  profile: userProfile,
                });
                notify('تمت إعادة ضبط السيرفر بنجاح');
              },
            })
          }
          onToggleDisableServer={
            isServerOwner
              ? () =>
                  setConfirmState({
                    title: activeServer.disabled
                      ? `إعادة تفعيل ${activeServer.name}`
                      : `إيقاف سيرفر ${activeServer.name}`,
                    description: activeServer.disabled
                      ? 'سيعود السيرفر للعمل ويتمكن الأعضاء من الدردشة والاتصال الصوتي.'
                      : 'سيتم إيقاف السيرفر وتعطيل الدردشة والاتصال الصوتي لجميع الأعضاء حتى تعيد تفعيله.',
                    confirmLabel: activeServer.disabled ? 'إعادة التفعيل' : 'إيقاف السيرفر',
                    destructive: !activeServer.disabled,
                    onConfirm: async () => {
                      await setServerDisabled({
                        serverId: activeServer.id,
                        disabled: !activeServer.disabled,
                      });
                      notify(
                        activeServer.disabled
                          ? 'تمت إعادة تفعيل السيرفر'
                          : 'تم إيقاف السيرفر مؤقتًا'
                      );
                    },
                  })
              : undefined
          }
          onDeleteServer={
            isServerOwner
              ? () =>
                  setConfirmState({
                    title: `حذف سيرفر ${activeServer.name} نهائيًا`,
                    description: 'لا يمكن التراجع عن حذف السيرفر. هل أنت متأكد؟',
                    confirmLabel: 'حذف السيرفر نهائيًا',
                    onConfirm: async () => {
                      await deleteServer({ serverId: activeServer.id, uid: user.uid });
                      switchViewMode('home');
                      notify('تم حذف السيرفر نهائيًا');
                    },
                  })
              : undefined
          }
          onSelectMember={(member) => setMemberActionTarget(member)}
          onNotify={notify}
          onClose={() => setShowServerSettings(false)}
        />
      )}

      {removeMemberTarget && activeServer && (
        <RemoveMemberChoiceModal
          member={removeMemberTarget}
          serverName={activeServer.name}
          canKick={canKickMembers}
          canBan={canBanMembers}
          onFullKick={async () => {
            await kickMemberFull({
              serverId: activeServer.id,
              targetUid: removeMemberTarget.uid,
              voiceChannelId: memberVoiceChannelMap[removeMemberTarget.uid],
            });
            notify(`تم طرد ${removeMemberTarget.displayName} من السيرفر`);
          }}
          onSoftKick={async () => {
            await softKickMember({
              serverId: activeServer.id,
              targetUid: removeMemberTarget.uid,
              voiceChannelId: memberVoiceChannelMap[removeMemberTarget.uid],
            });
            notify(`تم إخراج ${removeMemberTarget.displayName} (إخراج عادي)`);
          }}
          onPermanentBan={async () => {
            await banMember({
              serverId: activeServer.id,
              targetUid: removeMemberTarget.uid,
              targetDisplayName: removeMemberTarget.displayName,
              ownerUid: user.uid,
              voiceChannelId: memberVoiceChannelMap[removeMemberTarget.uid],
            });
            notify(`تم حظر ${removeMemberTarget.displayName} نهائيًا`);
          }}
          onClose={() => setRemoveMemberTarget(null)}
        />
      )}

      {showBannedModal && activeServer && (
        <BannedMembersModal
          serverName={activeServer.name}
          bans={bans}
          onUnban={async (targetUid) => {
            await unbanMember({ serverId: activeServer.id, targetUid });
            notify('تم رفع الحظر بنجاح');
          }}
          onClose={() => setShowBannedModal(false)}
        />
      )}

      {inviteFriendTarget && (
        <InviteFriendToServerModal
          friend={inviteFriendTarget}
          memberships={memberships}
          onInvite={async (membership) => {
            await inviteFriendToServer({
              friendUid: inviteFriendTarget.uid,
              membership,
              user,
              profile: userProfile,
            });
            notify(`تمت دعوة ${inviteFriendTarget.displayName} إلى "${membership.serverName}"`);
          }}
          onClose={() => setInviteFriendTarget(null)}
        />
      )}

      {showNotificationsModal && (
        <NotificationsPanel
          notifications={notifications.filter((n) => !blockedUids.has(n.fromUid))}
          settings={notificationSettings}
          memberships={memberships}
          friends={friends}
          liveCallIds={liveIncomingCallIds}
          browserPermission={
            typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
          }
          onRequestBrowserPermission={handleRequestBrowserPermission}
          onUpdateSettings={async (next) => {
            setNotificationSettings(next);
            await saveNotificationSettings({ uid: user.uid, settings: next });
          }}
          onMarkRead={(notifId) => markNotificationRead({ uid: user.uid, notifId })}
          onMarkAllRead={() =>
            markAllNotificationsRead({
              uid: user.uid,
              notifIds: notifications.filter((n) => !n.read).map((n) => n.id),
            })
          }
          onDeleteNotification={(notifId) => deleteNotification({ uid: user.uid, notifId })}
          onAcceptServerInvite={async (n) => {
            if (!n.inviteCode) return;
            const inv = await lookupInvite(n.inviteCode);
            if (!inv) {
              notify('رابط الدعوة غير صالح أو منتهي الصلاحية.');
              return;
            }
            await handleJoinInvite(inv);
            await markNotificationRead({ uid: user.uid, notifId: n.id });
          }}
          onAcceptCallInvite={async (n) => {
            if (!n.callId) return;
            await markNotificationRead({ uid: user.uid, notifId: n.id });
            if (!liveIncomingCallIds.has(n.callId)) {
              notify('انتهت هذه المكالمة. يمكنك معاودة الاتصال بالمتصل.');
              return;
            }
            await handleJoinPrivateCall(n.callId);
          }}
          onCallBackFromMissed={async (n) => {
            await markNotificationRead({ uid: user.uid, notifId: n.id });
            setShowNotificationsModal(false);
            await handleStartPrivateCall({
              uid: n.fromUid,
              displayName: n.fromName,
              photoURL: n.fromPhotoURL,
            });
          }}
          onRespondChannelAccessRequest={async (n, approve) => {
            if (!n.serverId || !n.channelId || !n.requestId) return;
            await respondChannelAccessRequest({
              serverId: n.serverId,
              serverName: n.serverName || 'السيرفر',
              serverIconColor: n.serverIconColor || '#5865F2',
              request: {
                id: n.requestId,
                serverId: n.serverId,
                channelId: n.channelId,
                channelName: n.channelName || 'قناة خاصة',
                requesterUid: n.fromUid,
                requesterName: n.fromName,
                requesterPhotoURL: n.fromPhotoURL,
                status: 'pending',
                createdAt: n.createdAt,
                updatedAt: n.createdAt,
              },
              approve,
              reviewer: user,
              reviewerProfile: userProfile,
            });
            await markNotificationRead({ uid: user.uid, notifId: n.id });
            notify(
              approve
                ? `تمت الموافقة على دخول ${n.fromName} إلى #${n.channelName}`
                : `تم رفض طلب ${n.fromName}`
            );
          }}
          onOpenFriendRequests={() => {
            switchViewMode('friends');
            setMobileNavOpen(true);
          }}
          onOpenDm={(_dmId, fromUid) => {
            switchViewMode('friends');
            setSelectedFriendUid(fromUid);
          }}
          onClose={() => setShowNotificationsModal(false)}
        />
      )}

      {showAddCallParticipant && privateCall.activeCallMeta && (
        <AddCallParticipantModal
          call={privateCall.activeCallMeta}
          friends={friends}
          blockedUids={blockedUids}
          onAddByFriend={async (friend) => {
            const res = await addParticipantToPrivateCall({
              call: privateCall.activeCallMeta!,
              user,
              profile: userProfile,
              target: { uid: friend.uid, displayName: friend.displayName },
            });
            notify(
              res.upgradedToMiniCommunity
                ? `تمت إضافة ${friend.displayName} وتحويل المكالمة إلى مجتمع صغير!`
                : `تمت دعوة ${friend.displayName} إلى المكالمة`
            );
          }}
          onAddByIdInput={async (input) => {
            const target = await resolveUserTarget(input);
            if (!target) {
              throw new Error('لم يتم العثور على مستخدم بهذا الآي دي أو الرابط.');
            }
            const res = await addParticipantToPrivateCall({
              call: privateCall.activeCallMeta!,
              user,
              profile: userProfile,
              target: { uid: target.uid, displayName: target.displayName },
            });
            notify(
              res.upgradedToMiniCommunity
                ? `تمت إضافة ${target.displayName} وتحويل المكالمة إلى مجتمع صغير!`
                : `تمت دعوة ${target.displayName} إلى المكالمة`
            );
          }}
          onClose={() => setShowAddCallParticipant(false)}
        />
      )}

      {incomingCall && (() => {
        const friendMatch = friends.find((f) => f.uid === incomingCall.creatorId);
        const callerProfile: UserProfile | null =
          incomingCallerProfiles[incomingCall.creatorId] ||
          (friendMatch
            ? {
                uid: friendMatch.uid,
                numericId: friendMatch.numericId,
                displayName: friendMatch.displayName,
                photoURL: friendMatch.photoURL,
                createdAt: friendMatch.createdAt,
                updatedAt: friendMatch.createdAt,
              }
            : null);

        return (
          <IncomingCallModal
            call={incomingCall}
            callerProfile={callerProfile}
            joining={privateCall.joiningCallId === incomingCall.id}
            onAccept={() => {
              stopIncomingRingtone();
              return handleJoinPrivateCall(incomingCall.id);
            }}
            onDecline={() => handleDeclineIncomingCall(incomingCall)}
          />
        );
      })()}

      {contextMenuState && (
        <UserContextMenu
          x={contextMenuState.x}
          y={contextMenuState.y}
          target={contextMenuState.target}
          currentUid={user.uid}
          inServer={Boolean(viewMode === 'servers' && activeServer)}
          isServerOwner={isServerOwner}
          currentUserRole={myMemberRole}
          canModerateVoice={canModerateVoice}
          canRemoveMembers={canRemoveMembers}
          localVolume={memberVolumes[contextMenuState.target.uid] ?? 100}
          isBlocked={blockedUids.has(contextMenuState.target.uid)}
          onChangeLocalVolume={(vol) => {
            const uid = contextMenuState.target.uid;
            setMemberVolumes((prev) => ({ ...prev, [uid]: vol }));
          }}
          onSaveLocalVolume={(vol) =>
            setMemberVolumePreference({
              uid: user.uid,
              targetUid: contextMenuState.target.uid,
              volume: vol,
            })
          }
          onDirectCall={async () => {
            await handleStartPrivateCall({
              uid: contextMenuState.target.uid,
              displayName: contextMenuState.target.displayName,
              photoURL: contextMenuState.target.photoURL,
            });
          }}
          onToggleBlock={async () => {
            const t = contextMenuState.target;
            if (blockedUids.has(t.uid)) {
              await unblockUser({ uid: user.uid, targetUid: t.uid });
              notify(`تم إلغاء حظر ${t.displayName}`);
            } else {
              await blockUser({
                uid: user.uid,
                target: {
                  uid: t.uid,
                  numericId: t.numericId,
                  displayName: t.displayName,
                  photoURL: t.photoURL,
                },
                category: friends.some((f) => f.uid === t.uid) ? 'friend' : 'user',
              });
              notify(`تم حظر ${t.displayName}`);
            }
          }}
          onOpenProfile={() => {
            resolveUserTarget(contextMenuState.target.uid || contextMenuState.target.numericId || '')
              .then((p) => {
                if (p) {
                  setProfileCardTarget(p);
                } else {
                  notify('تعذّر العثور على ملف المستخدم');
                }
              })
              .catch((err) => {
                notify(toReadableArabicError(err, 'تعذّر فتح الملف الشخصي'));
              });
          }}
          onToggleServerMute={
            activeServer && contextMenuState.target.member
              ? async () => {
                  const m = contextMenuState.target.member!;
                  const nextMuted = !m.serverMuted;
                  await setMemberModeration({
                    serverId: activeServer.id,
                    targetUid: m.uid,
                    serverMuted: nextMuted,
                    serverDeafened: Boolean(m.serverDeafened),
                    voiceChannelId: memberVoiceChannelMap[m.uid],
                  });
                  notify(nextMuted ? `تم كتم مايك ${m.displayName}` : `تم إلغاء كتم مايك ${m.displayName}`);
                }
              : undefined
          }
          onToggleServerDeafen={
            activeServer && contextMenuState.target.member
              ? async () => {
                  const m = contextMenuState.target.member!;
                  const nextDeafened = !m.serverDeafened;
                  await setMemberModeration({
                    serverId: activeServer.id,
                    targetUid: m.uid,
                    serverMuted: Boolean(m.serverMuted),
                    serverDeafened: nextDeafened,
                    voiceChannelId: memberVoiceChannelMap[m.uid],
                  });
                  notify(
                    nextDeafened ? `تم عزل صوت ${m.displayName}` : `تم إلغاء عزل صوت ${m.displayName}`
                  );
                }
              : undefined
          }
          onToggleVip={
            isServerOwner && activeServer && contextMenuState.target.member
              ? async () => {
                  const m = contextMenuState.target.member!;
                  const nextRole = m.role === 'vip' ? 'member' : 'vip';
                  await setMemberRole({
                    serverId: activeServer.id,
                    targetUid: m.uid,
                    role: nextRole,
                  });
                  notify(
                    nextRole === 'vip'
                      ? `تم منح ${m.displayName} رتبة VIP`
                      : `تمت إزالة رتبة VIP عن ${m.displayName}`
                  );
                }
              : undefined
          }
          onOpenRemoveChoice={
            activeServer && contextMenuState.target.member
              ? () => setRemoveMemberTarget(contextMenuState.target.member!)
              : undefined
          }
          onClose={() => setContextMenuState(null)}
        />
      )}

      {confirmState && (
        <ConfirmActionModal
          title={confirmState.title}
          description={confirmState.description}
          confirmLabel={confirmState.confirmLabel}
          destructive={confirmState.destructive}
          onConfirm={confirmState.onConfirm}
          onClose={() => setConfirmState(null)}
        />
      )}

      {detachedStream && (
        <DetachedStreamOverlay
          item={detachedStream}
          onClose={() => setDetachedStream(null)}
        />
      )}

      <OfflineBanner />
    </div>
  );
}
