import type { Timestamp } from 'firebase/firestore';

export const FIXED_APP_NAME = 'THABET - ثابت' as const;

export const VALIDATION_LIMITS = {
  ID_MAX_LEN: 128,
  PAIR_ID_MAX_LEN: 260,
  NUMERIC_ID_LEN: 10,
  DISPLAY_NAME_MAX_LEN: 80,
  PHOTO_URL_MAX_LEN: 250000,
  APP_NAME_MAX_LEN: 40,
  BACKGROUND_IMAGE_MAX_LEN: 350000,
  MEME_IMAGE_MAX_LEN: 450000,
  SOUND_AUDIO_MAX_LEN: 650000,
  MEDIA_TITLE_MAX_LEN: 60,
  MEDIA_LINK_MAX_LEN: 1000,
  MEDIA_LINK_TITLE_MAX_LEN: 120,
  MAX_MUSIC_QUEUE: 20,
  SERVER_NAME_MAX_LEN: 60,
  SERVER_COVER_MAX_LEN: 450000,
  CHANNEL_NAME_MAX_LEN: 50,
  CHANNEL_DESC_MAX_LEN: 200,
  MESSAGE_TEXT_MAX_LEN: 2000,
  LAST_MESSAGE_TEXT_MAX_LEN: 160,
  INVITE_CODE_MIN_LEN: 6,
  INVITE_CODE_MAX_LEN: 32,
  MAX_VOICE_PARTICIPANTS: 5,
  MAX_PRIVATE_CALL_PARTICIPANTS: 8,
  PRIVATE_CALL_TITLE_MAX_LEN: 60,
  MAX_SERVER_MEMBERS: 50,
  MAX_SERVER_SOUNDS: 50,
  MAX_USER_MEMES: 30,
  MAX_USER_SOUNDS: 30,
  MAX_SOUND_DURATION_SEC: 10,
  MAX_MUTED_SERVERS: 100,
  MAX_MUTED_CHANNELS: 200,
  MAX_MUTED_DMS: 200,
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
export type ChannelType = 'text' | 'voice';
export type NotificationType = 'friend_request' | 'server_invite' | 'dm_message' | 'call_invite';
export type BlockCategory = 'user' | 'friend';

export interface UserProfile {
  uid: string;
  numericId?: string;
  displayName: string;
  photoURL: string;
  createdAt: Timestamp | null;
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

export interface UserBlock {
  uid: string;
  numericId?: string;
  displayName: string;
  photoURL: string;
  category: BlockCategory;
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

export interface DirectMessage {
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
  maxMembers?: number;
  maxSounds?: number;
  createdAt: Timestamp | null;
}

export interface PrivateCall {
  id: string;
  creatorId: string;
  title: string;
  isMiniCommunity: boolean;
  status: 'active' | 'ended';
  invitedUids: string[];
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
  messageCount?: number;
  lastMessageAt?: Timestamp | null;
  lastMessageSenderId?: string;
  lastMessageSenderName?: string;
  lastMessageText?: string;
  createdBy: string;
  createdAt: Timestamp | null;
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

export interface ChatMessage {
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
