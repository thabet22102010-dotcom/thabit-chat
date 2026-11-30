import type { Timestamp } from 'firebase/firestore';
import { APP_LIMITS } from '../config/limits';

export const FIXED_APP_NAME = 'ثابت شات' as const;

export const NUMERIC_ID_CHANGE_COOLDOWN_DAYS = 30;
export const NUMERIC_ID_CHANGE_COOLDOWN_MS = NUMERIC_ID_CHANGE_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export const VALIDATION_LIMITS = {
  ...APP_LIMITS,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  NUMERIC_ID_PATTERN: /^[0-9]{10}$/,
  HEX_COLOR_PATTERN: /^#[0-9a-fA-F]{6}$/,
} as const;

export const SERVER_COLOR_PALETTE = [
  '#5865F2', // Indigo
  '#0EA5E9', // Sky
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#EC4899', // Rose
  '#8B5CF6', // Violet
  '#EF4444', // Crimson
  '#14B8A6', // Teal
] as const;

export type BackgroundPresetId =
  | 'default'
  | 'midnight'
  | 'indigo-aurora'
  | 'emerald-night'
  | 'crimson-dusk'
  | 'slate-sand'
  | 'custom';

export interface BackgroundPreset {
  id: BackgroundPresetId;
  label: string;
  previewClass: string;
  accentStyle?: string;
}

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'default',
    label: 'الافتراضي',
    previewClass: 'bg-slate-950',
  },
  {
    id: 'midnight',
    label: 'منتصف الليل',
    previewClass: 'bg-[#070B14]',
    accentStyle: 'linear-gradient(135deg, #070B14 0%, #10172A 100%)',
  },
  {
    id: 'indigo-aurora',
    label: 'شفق نيلي',
    previewClass: 'bg-[#11142B]',
    accentStyle: 'linear-gradient(135deg, #0F172A 0%, #1E1B4B 55%, #172554 100%)',
  },
  {
    id: 'emerald-night',
    label: 'ليل زمردي',
    previewClass: 'bg-[#081C18]',
    accentStyle: 'linear-gradient(135deg, #061311 0%, #064E3B 55%, #0F172A 100%)',
  },
  {
    id: 'crimson-dusk',
    label: 'غسق دافئ',
    previewClass: 'bg-[#21101C]',
    accentStyle: 'linear-gradient(135deg, #160C18 0%, #4C1D3D 55%, #1E1B4B 100%)',
  },
  {
    id: 'slate-sand',
    label: 'رمادي هادئ',
    previewClass: 'bg-[#1B2230]',
    accentStyle: 'linear-gradient(135deg, #171D28 0%, #273244 100%)',
  },
];

export type MemberRole = 'owner' | 'vip' | 'member';

export interface VipPermissions {
  banMembers: boolean;
  kickMembers: boolean;
  moderateVoice: boolean;
  deleteMessages: boolean;
  manageChannels: boolean;
  manageServer: boolean;
  manageSounds: boolean;
}

export const DEFAULT_VIP_PERMISSIONS: VipPermissions = {
  banMembers: true,
  kickMembers: true,
  moderateVoice: true,
  deleteMessages: true,
  manageChannels: true,
  manageServer: true,
  manageSounds: true,
};

export const ALL_DENIED_VIP_PERMISSIONS: VipPermissions = {
  banMembers: false,
  kickMembers: false,
  moderateVoice: false,
  deleteMessages: false,
  manageChannels: false,
  manageServer: false,
  manageSounds: false,
};

export const VIP_PERMISSION_META: Array<{
  key: keyof VipPermissions;
  label: string;
  description: string;
}> = [
  {
    key: 'banMembers',
    label: 'حظر الأعضاء ورفع الحظر',
    description: 'حظر الأعضاء نهائيًا أو إزالة الحظر عنهم في السيرفر',
  },
  {
    key: 'kickMembers',
    label: 'طرد وإخراج الأعضاء',
    description: 'طرد الأعضاء أو إخراجهم مؤقتًا من السيرفر',
  },
  {
    key: 'moderateVoice',
    label: 'إدارة الصوت والقنوات الصوتية',
    description: 'كتم المايك، عزل الصوت، نقل أو فصل الأعضاء من الروم الصوتي',
  },
  {
    key: 'deleteMessages',
    label: 'حذف الرسائل والمرفقات',
    description: 'حذف رسائل الأعضاء داخل قنوات السيرفر',
  },
  {
    key: 'manageChannels',
    label: 'إدارة القنوات وطلبات الدخول',
    description: 'إنشاء/تعديل/حذف القنوات والموافقة على دخول القنوات الخاصة',
  },
  {
    key: 'manageServer',
    label: 'تخصيص السيرفر',
    description: 'تعديل اسم السيرفر، لونه، صورة الغلاف أو إعادة ضبطه',
  },
  {
    key: 'manageSounds',
    label: 'إدارة أصوات السيرفر',
    description: 'رفع وحذف المقاطع الصوتية في مكتبة السيرفر',
  },
];

export function resolveVipPermissions(
  role?: MemberRole | null,
  vipPermissions?: Partial<VipPermissions> | null
): VipPermissions {
  if (role === 'owner') return { ...DEFAULT_VIP_PERMISSIONS };
  if (role !== 'vip') return { ...ALL_DENIED_VIP_PERMISSIONS };
  return {
    banMembers: vipPermissions?.banMembers ?? true,
    kickMembers: vipPermissions?.kickMembers ?? true,
    moderateVoice: vipPermissions?.moderateVoice ?? true,
    deleteMessages: vipPermissions?.deleteMessages ?? true,
    manageChannels: vipPermissions?.manageChannels ?? true,
    manageServer: vipPermissions?.manageServer ?? true,
    manageSounds: vipPermissions?.manageSounds ?? true,
  };
}
export type ChannelType = 'text' | 'voice';
export type ChannelVisibility = 'public' | 'private' | 'hidden';
export type NotificationType =
  | 'friend_request'
  | 'server_invite'
  | 'dm_message'
  | 'call_invite'
  | 'missed_call'
  | 'channel_access_request'
  | 'channel_access_approved';
export type BlockCategory = 'user' | 'friend';

export interface UserProfile {
  uid: string;
  numericId?: string;
  numericIdChangedAt?: Timestamp | null;
  displayName: string;
  photoURL: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserPresence {
  uid: string;
  online: boolean;
  lastSeenAt: Timestamp | null;
  activeServerId?: string;
  activeMinutes?: number;
}

export interface AppActivityStats {
  totalMinutes: number;
  totalHours: number;
  progressOutOf100: number;
  ringPercent: number;
  tierLevel: number;
  rankTitle: string;
}

const RANK_TITLES = [
  'عضو جديد',
  'متفاعل',
  'نجم المجتمع',
  'مخضرم',
  'أسطوري',
] as const;

export function computeAppActivityStats(activeMinutes = 0): AppActivityStats {
  const safeMinutes = Math.max(0, Math.floor(Number.isFinite(activeMinutes) ? activeMinutes : 0));
  const totalHours = Math.floor(safeMinutes / 60);
  const completedCycles = Math.floor(totalHours / 100);
  const remainderHours = totalHours % 100;
  const hitHundred = totalHours > 0 && remainderHours === 0;
  const progressOutOf100 = hitHundred ? 100 : remainderHours;
  const tierLevel = completedCycles + 1;
  const rankTitle = RANK_TITLES[Math.min(tierLevel - 1, RANK_TITLES.length - 1)];
  const currentHourFraction = (safeMinutes % 60) / 60;
  const ringPercent =
    progressOutOf100 > 0
      ? progressOutOf100
      : safeMinutes > 0
      ? Math.max(4, Math.round(currentHourFraction * 12))
      : 0;

  return {
    totalMinutes: safeMinutes,
    totalHours,
    progressOutOf100,
    ringPercent,
    tierLevel,
    rankTitle,
  };
}

export interface ServerActivePresence {
  uid: string;
  inVoice: boolean;
  updatedAt: Timestamp | null;
}

export interface NumericIdIndex {
  numericId: string;
  uid: string;
  updatedAt: Timestamp | null;
}

export interface AppSettings {
  customAppName: string;
  backgroundPreset: string;
  customBackgroundImage: string;
  backgroundOverlayOpacity: number;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  customAppName: FIXED_APP_NAME,
  backgroundPreset: 'default',
  customBackgroundImage: '',
  backgroundOverlayOpacity: 35,
};

export interface AudioSettings {
  noiseSuppression: boolean;
  micDeviceId: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  noiseSuppression: true,
  micDeviceId: '',
};

export interface UserBlock {
  uid: string;
  numericId?: string;
  displayName: string;
  photoURL: string;
  category: BlockCategory;
  createdAt: Timestamp | null;
}

export interface BlockedServer {
  serverId: string;
  serverName: string;
  serverIconColor: string;
  coverImage?: string;
  createdAt: Timestamp | null;
}

export interface MemberVolume {
  targetUid: string;
  volume: number; // 0 to 200
  updatedAt: Timestamp | null;
}

export interface UserMeme {
  id: string;
  title: string;
  imageDataUrl: string;
  createdAt: Timestamp | null;
}

export interface SoundClip {
  id: string;
  title: string;
  audioDataUrl: string;
  durationSec: number;
  createdBy: string;
  createdByName?: string;
  createdAt: Timestamp | null;
}

export interface SavedRecentAccount {
  uid: string;
  numericId?: string;
  displayName: string;
  email?: string;
  photoURL: string;
  lastUsedAt: number;
}

export interface UserMembership {
  serverId: string;
  userId: string;
  serverName: string;
  serverIconColor: string;
  coverImage?: string;
  role: MemberRole;
  kicked?: boolean;
  joinedAt: Timestamp | null;
}

export interface UserFriend {
  uid: string;
  numericId?: string;
  displayName: string;
  photoURL: string;
  dmId: string;
  createdAt: Timestamp | null;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  fromName: string;
  fromPhotoURL: string;
  toUid: string;
  toName: string;
  toPhotoURL: string;
  status: 'pending';
  createdAt: Timestamp | null;
}

export interface DirectMessageThread {
  id: string;
  participants: string[];
  messageCount: number;
  lastMessageText?: string;
  lastMessageSenderId?: string;
  lastMessageSenderName?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AttachmentFields {
  attachmentId?: string;
  attachmentName?: string;
  attachmentMime?: string;
  attachmentSize?: number;
  attachmentChunkCount?: number;
  voiceNoteId?: string;
  voiceNoteDuration?: number;
  voiceNoteChunkCount?: number;
  voiceNoteMime?: string;
}

export interface DirectMessage extends AttachmentFields {
  id: string;
  dmId: string;
  senderId: string;
  senderName: string;
  senderPhotoURL: string;
  text: string;
  memeUrl?: string;
  memeTitle?: string;
  soundUrl?: string;
  soundTitle?: string;
  soundDuration?: number;
  createdAt: Timestamp | null;
}

export interface UserNotification {
  id: string;
  recipientId: string;
  type: NotificationType;
  title: string;
  body: string;
  fromUid: string;
  fromName: string;
  fromPhotoURL: string;
  serverId?: string;
  serverName?: string;
  serverIconColor?: string;
  inviteCode?: string;
  dmId?: string;
  callId?: string;
  channelId?: string;
  channelName?: string;
  requestId?: string;
  read: boolean;
  createdAt: Timestamp | null;
}

export interface NotificationSettings {
  enableServerMessages: boolean;
  enableDirectMessages: boolean;
  enableFriendRequests: boolean;
  enableServerInvites: boolean;
  enableBrowserNotifications: boolean;
  mutedServerIds: string[];
  mutedChannelIds: string[];
  mutedDmIds: string[];
  updatedAt?: Timestamp | null;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enableServerMessages: true,
  enableDirectMessages: true,
  enableFriendRequests: true,
  enableServerInvites: true,
  enableBrowserNotifications: false,
  mutedServerIds: [],
  mutedChannelIds: [],
  mutedDmIds: [],
};

export interface ReadState {
  targetId: string;
  lastReadCount: number;
  updatedAt: Timestamp | null;
}

export interface ChatServer {
  id: string;
  name: string;
  iconColor: string;
  coverImage?: string;
  ownerId: string;
  defaultInviteCode: string;
  disabled?: boolean;
  maxMembers?: number;
  maxSounds?: number;
  createdAt: Timestamp | null;
}

export interface PrivateCall {
  id: string;
  creatorId: string;
  title: string;
  isMiniCommunity: boolean;
  status: 'active' | 'ended' | 'declined' | 'missed';
  invitedUids: string[];
  declinedUids?: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ServerBan {
  uid: string;
  displayName: string;
  bannedBy: string;
  createdAt: Timestamp | null;
}

export interface ServerMember {
  uid: string;
  numericId?: string;
  displayName: string;
  photoURL: string;
  role: MemberRole;
  vipPermissions?: VipPermissions;
  inviteCode?: string;
  serverMuted?: boolean;
  serverDeafened?: boolean;
  pendingVoiceMoveChannelId?: string;
  pendingVoiceMoveChannelName?: string;
  pendingVoiceMoveNonce?: string;
  joinedAt: Timestamp | null;
}

export interface TextChannel {
  id: string;
  serverId: string;
  name: string;
  description: string;
  type?: ChannelType;
  visibility?: ChannelVisibility;
  allowedUids?: string[];
  privilegedUids?: string[];
  messageCount?: number;
  lastMessageAt?: Timestamp | null;
  lastMessageSenderId?: string;
  lastMessageSenderName?: string;
  lastMessageText?: string;
  createdBy: string;
  createdAt: Timestamp | null;
}

export interface ChannelAccessRequest {
  id: string;
  serverId: string;
  channelId: string;
  channelName: string;
  requesterUid: string;
  requesterName: string;
  requesterPhotoURL: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface VoiceParticipant {
  uid: string;
  displayName: string;
  photoURL: string;
  isMuted: boolean;
  isDeafened: boolean;
  isSpeaking: boolean;
  isCameraOn?: boolean;
  isScreenSharing?: boolean;
  serverMuted?: boolean;
  serverDeafened?: boolean;
  joinedAt: Timestamp | null;
}

export type MusicSourceType = 'youtube' | 'audio' | 'video' | 'link' | 'none';

export interface MusicQueueItem {
  id: string;
  url: string;
  title: string;
  sourceType: Exclude<MusicSourceType, 'none'>;
  youtubeVideoId?: string;
  requestedBy: string;
  requestedByName: string;
}

export interface ServerMusicState {
  id: 'state';
  serverId: string;
  trackUrl: string;
  trackTitle: string;
  sourceType: MusicSourceType;
  youtubeVideoId?: string;
  isPlaying: boolean;
  requestedBy: string;
  requestedByName: string;
  queue: MusicQueueItem[];
  updatedAt: Timestamp | null;
}

export interface ChatMessage extends AttachmentFields {
  id: string;
  serverId: string;
  channelId: string;
  senderId: string;
  senderName: string;
  senderPhotoURL: string;
  text: string;
  memeUrl?: string;
  memeTitle?: string;
  soundUrl?: string;
  soundTitle?: string;
  soundDuration?: number;
  isBot?: boolean;
  mediaLinkUrl?: string;
  mediaLinkTitle?: string;
  createdAt: Timestamp | null;
}

export interface ServerInvite {
  code: string;
  serverId: string;
  serverName: string;
  serverIconColor: string;
  createdBy: string;
  active: boolean;
  createdAt: Timestamp | null;
}

export interface FcmTokenDoc {
  token: string;
  uid: string;
  platform: string;
  updatedAt: Timestamp | null;
}
