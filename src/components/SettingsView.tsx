import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeftRight,
  Ban,
  BellRing,
  Camera,
  Check,
  Clock,
  Copy,
  Hash,
  Image as ImageIcon,
  Link2,
  Lock,
  LogOut,
  Mic,
  Moon,
  Music,
  Palette,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldBan,
  ShieldCheck,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  Volume2,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { compressImageToDataUrl, playAudioDataUrl, processSoundClipFile } from '../lib/mediaUtils';
import {
  buildProfileLink,
  formatArabicDateTime,
  getNextNumericIdChangeDate,
} from '../lib/chatService';
import {
  BACKGROUND_PRESETS,
  DEFAULT_APP_SETTINGS,
  DEFAULT_VIP_PERMISSIONS,
  FIXED_APP_NAME,
  VALIDATION_LIMITS,
  VIP_PERMISSION_META,
  resolveVipPermissions,
  type AppSettings,
  type AudioSettings,
  type BlockCategory,
  type BlockedServer,
  type SavedRecentAccount,
  type ServerMember,
  type SoundClip,
  type UserBlock,
  type UserFriend,
  type UserMeme,
  type UserProfile,
  type VipPermissions,
} from '../types/chat';

export interface OwnedServerVipGroup {
  serverId: string;
  serverName: string;
  serverIconColor: string;
  members: ServerMember[];
}

type SettingsTab = 'account' | 'appearance' | 'audio' | 'blocks' | 'media' | 'vip';

interface SettingsViewProps {
  user: User;
  userProfile: UserProfile | null;
  appSettings: AppSettings;
  audioSettings: AudioSettings;
  isDark: boolean;
  onToggleTheme: () => void;
  recentAccounts: SavedRecentAccount[];
  friends: UserFriend[];
  blocks: UserBlock[];
  blockedServers: BlockedServer[];
  userMemes: UserMeme[];
  userSounds: SoundClip[];
  pushPermission: NotificationPermission | 'unsupported';
  onEnablePushNotifications: () => Promise<void>;
  onUpdateProfile: (displayName: string, photoURL: string) => Promise<void>;
  onSwitchAccount: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveAppSettings: (next: AppSettings) => Promise<void>;
  onSaveAudioSettings: (next: AudioSettings) => Promise<void>;
  onBlockByInput: (input: string, category: BlockCategory) => Promise<void>;
  onBlockFriend: (friend: UserFriend) => Promise<void>;
  onUnblockUser: (targetUid: string) => Promise<void>;
  onUnblockServer: (serverId: string) => Promise<void>;
  onAddMeme: (title: string, imageDataUrl: string) => Promise<void>;
  onDeleteMeme: (memeId: string) => Promise<void>;
  onAddSound: (title: string, audioDataUrl: string, durationSec: number) => Promise<void>;
  onDeleteSound: (soundId: string) => Promise<void>;
  onOpenProfilePreview: (numericIdOrUid: string) => void;
  onOpenChangeNumericId: () => void;
  onNotify: (msg: string) => void;
  ownedServersWithMembers?: OwnedServerVipGroup[];
  onUpdateVipPermissions?: (
    serverId: string,
    targetUid: string,
    permissions: VipPermissions
  ) => Promise<void>;
  onSetMemberRole?: (
    serverId: string,
    targetUid: string,
    role: 'vip' | 'member'
  ) => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  userProfile,
  appSettings,
  audioSettings,
  isDark,
  onToggleTheme,
  recentAccounts,
  friends,
  blocks,
  blockedServers,
  userMemes,
  userSounds,
  pushPermission,
  onEnablePushNotifications,
  onUpdateProfile,
  onSwitchAccount,
  onSignOut,
  onSaveAppSettings,
  onSaveAudioSettings,
  onBlockByInput,
  onBlockFriend,
  onUnblockUser,
  onUnblockServer,
  onAddMeme,
  onDeleteMeme,
  onAddSound,
  onDeleteSound,
  onOpenProfilePreview,
  onOpenChangeNumericId,
  onNotify,
  ownedServersWithMembers = [],
  onUpdateVipPermissions,
  onSetMemberRole,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('account');
  const [micDevices, setMicDevices] = useState<{ deviceId: string; label: string }[]>([]);
  const [refreshingMics, setRefreshingMics] = useState(false);
  const [enablingPush, setEnablingPush] = useState(false);
  const [savingVipKey, setSavingVipKey] = useState<string | null>(null);
  const [expandedServerMemberAddId, setExpandedServerMemberAddId] = useState<string | null>(null);

  const loadAudioInputDevices = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    setRefreshingMics(true);
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label?.trim() || `ميكروفون ${idx + 1}`,
        }));
      setMicDevices(inputs);
    } catch {
      // Ignore enumerate restriction
    } finally {
      setRefreshingMics(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'audio') {
      loadAudioInputDevices();
    }
  }, [activeTab]);

  // Account state
  const [displayName, setDisplayName] = useState(
    userProfile?.displayName || user.displayName || ''
  );
  const [photoURL, setPhotoURL] = useState(userProfile?.photoURL || user.photoURL || '');
  const [savingAccount, setSavingAccount] = useState(false);
  const [copiedNumericId, setCopiedNumericId] = useState(false);
  const [copiedProfileLink, setCopiedProfileLink] = useState(false);

  // Appearance state
  const [draftPreset, setDraftPreset] = useState(appSettings.backgroundPreset || 'default');
  const [draftBgImage, setDraftBgImage] = useState(appSettings.customBackgroundImage || '');
  const [draftOverlay, setDraftOverlay] = useState(
    appSettings.backgroundOverlayOpacity ?? DEFAULT_APP_SETTINGS.backgroundOverlayOpacity
  );
  const [savingAppearance, setSavingAppearance] = useState(false);

  // Blocks state
  const [blockUserInput, setBlockUserInput] = useState('');
  const [blockFriendInput, setBlockFriendInput] = useState('');
  const [blockingUser, setBlockingUser] = useState(false);
  const [blockingFriend, setBlockingFriend] = useState(false);

  // Media Library state
  const [memeTitle, setMemeTitle] = useState('');
  const [memePreview, setMemePreview] = useState('');
  const [uploadingMeme, setUploadingMeme] = useState(false);
  const [soundTitle, setSoundTitle] = useState('');
  const [soundPreviewData, setSoundPreviewData] = useState<{
    audioDataUrl: string;
    durationSec: number;
  } | null>(null);
  const [soundError, setSoundError] = useState<string | null>(null);
  const [uploadingSound, setUploadingSound] = useState(false);

  useEffect(() => {
    setDisplayName(userProfile?.displayName || user.displayName || '');
    setPhotoURL(userProfile?.photoURL ?? user.photoURL ?? '');
  }, [userProfile, user]);

  useEffect(() => {
    setDraftPreset(appSettings.backgroundPreset || 'default');
    setDraftBgImage(appSettings.customBackgroundImage || '');
    setDraftOverlay(
      appSettings.backgroundOverlayOpacity ?? DEFAULT_APP_SETTINGS.backgroundOverlayOpacity
    );
  }, [appSettings]);

  const numericId = userProfile?.numericId || '';
  const profileLink = buildProfileLink(numericId || user.uid);
  const nextIdChangeDate = getNextNumericIdChangeDate(userProfile);

  const blockedUsers = blocks.filter((b) => b.category === 'user');
  const blockedFriends = blocks.filter((b) => b.category === 'friend');
  const blockedUidSet = new Set(blocks.map((b) => b.uid));

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(
        file,
        360,
        VALIDATION_LIMITS.PHOTO_URL_MAX_LEN
      );
      setPhotoURL(compressed);
      onNotify('تم تجهيز الصورة الجديدة، اضغط حفظ البيانات لتثبيتها');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذّر تجهيز الصورة');
    }
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || savingAccount) return;
    setSavingAccount(true);
    try {
      await onUpdateProfile(displayName.trim(), photoURL);
      onNotify('تم حفظ بيانات الحساب بنجاح');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذّر تحديث الحساب');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(
        file,
        1440,
        VALIDATION_LIMITS.BACKGROUND_IMAGE_MAX_LEN
      );
      setDraftBgImage(compressed);
      setDraftPreset('custom');
      onNotify('تم تحميل صورة الخلفية، اضغط حفظ التخصيص لتطبيقها');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذّر معالجة صورة الخلفية');
    }
  };

  const handleSaveAppearance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAppearance(true);
    try {
      await onSaveAppSettings({
        customAppName: FIXED_APP_NAME,
        backgroundPreset: draftPreset,
        customBackgroundImage: draftPreset === 'custom' ? draftBgImage : '',
        backgroundOverlayOpacity: draftOverlay,
      });
      onNotify('تم حفظ إعدادات الخلفية والمظهر');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذّر حفظ الإعدادات');
    } finally {
      setSavingAppearance(false);
    }
  };

  const handleSelectMemeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(
        file,
        720,
        VALIDATION_LIMITS.MEME_IMAGE_MAX_LEN
      );
      setMemePreview(compressed);
      if (!memeTitle.trim()) {
        setMemeTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 40));
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذّر تجهيز الميم');
    }
  };

  const handleUploadMeme = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memePreview || uploadingMeme) return;
    setUploadingMeme(true);
    try {
      await onAddMeme(memeTitle.trim() || 'ميم', memePreview);
      setMemeTitle('');
      setMemePreview('');
      onNotify('تمت إضافة الميم إلى مكتبتك');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذّر رفع الميم');
    } finally {
      setUploadingMeme(false);
    }
  };

  const handleSelectSoundFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setSoundError(null);
    setSoundPreviewData(null);
    if (!file) return;
    try {
      const result = await processSoundClipFile(file);
      setSoundPreviewData(result);
      if (!soundTitle.trim()) {
        setSoundTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 40));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذّر قراءة الملف الصوتي';
      setSoundError(msg);
      onNotify(msg);
    }
  };

  const handleUploadSound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!soundPreviewData || uploadingSound) return;
    setUploadingSound(true);
    try {
      await onAddSound(
        soundTitle.trim() || 'مقطع صوتي',
        soundPreviewData.audioDataUrl,
        soundPreviewData.durationSec
      );
      setSoundTitle('');
      setSoundPreviewData(null);
      setSoundError(null);
      onNotify('تمت إضافة المقطع الصوتي إلى مكتبتك');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذّر رفع المقطع الصوتي';
      setSoundError(msg);
      onNotify(msg);
    } finally {
      setUploadingSound(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-[#141821] text-slate-900 dark:text-slate-100">
      {/* Settings Sub-Navigation Tabs */}
      <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-white/[0.06] bg-slate-50 dark:bg-[#10141D] flex flex-wrap items-center gap-2 shrink-0">
        {[
          { id: 'account' as const, label: 'الحساب والهوية', icon: UserCheck },
          { id: 'appearance' as const, label: 'الخلفية والمظهر', icon: Palette },
          { id: 'audio' as const, label: 'الصوت والإشعارات', icon: Mic },
          { id: 'blocks' as const, label: `إدارة الحظر (${blocks.length + blockedServers.length})`, icon: ShieldBan },
          {
            id: 'media' as const,
            label: `الميمز والأصوات (${userMemes.length}/${userSounds.length})`,
            icon: Sparkles,
          },
          {
            id: 'vip' as const,
            label: `صلاحيات VIP (${ownedServersWithMembers.reduce(
              (acc, grp) => acc + grp.members.filter((m) => m.role === 'vip').length,
              0
            )})`,
            icon: ShieldCheck,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Settings Content */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6">
        <div className="max-w-4xl mx-auto space-y-6">
          {activeTab === 'account' && (
            <>
              {/* Profile & Avatar Card */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="relative">
                      <Avatar src={photoURL} name={displayName || 'مستخدم'} size="lg" className="!h-16 !w-16 !text-xl" />
                      <label
                        htmlFor="account-avatar-upload"
                        title="تغيير صورة الملف الشخصي"
                        className="absolute -bottom-1 -left-1 flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-white ring-2 ring-slate-50 dark:ring-[#0F131C] hover:bg-indigo-500 cursor-pointer"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <input
                          id="account-avatar-upload"
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarFile}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-bold truncate">
                        {displayName || 'مستخدم'}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                        {user.email || user.uid}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onSwitchAccount}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                      <span>التبديل بين الحسابات</span>
                    </button>
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>تسجيل الخروج</span>
                    </button>
                  </div>
                </div>

                <form onSubmit={handleSaveAccount} className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-white/[0.06]">
                  <div>
                    <label htmlFor="settings-display-name" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      اسم العرض في الحساب
                    </label>
                    <input
                      id="settings-display-name"
                      type="text"
                      maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX_LEN}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="اكتب اسمك..."
                      className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="flex items-end gap-2">
                    <button
                      type="submit"
                      disabled={savingAccount || !displayName.trim()}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[42px]"
                    >
                      <Save className="h-4 w-4" />
                      <span>{savingAccount ? 'جارٍ الحفظ...' : 'حفظ بيانات الحساب'}</span>
                    </button>
                    {user.photoURL && photoURL !== user.photoURL && (
                      <button
                        type="button"
                        onClick={() => setPhotoURL(user.photoURL || '')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] px-3 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer min-h-[42px]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>استعادة صورة Google</span>
                      </button>
                    )}
                  </div>
                </form>
              </section>

              {/* Dual Identity Card: 10-Digit Numeric ID + Profile Link */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-5">
                <div>
                  <h3 className="font-display text-base font-bold">
                    نظام المعرّفات ورابط الملف الشخصي
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    تمتلك عنصرين منفصلين: آي دي رقمي مكوّن من 10 أرقام فقط للتعريف، ورابط ملف شخصي منفصل للمشاركة.
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* 1. 10-Digit Numeric ID (Custom Change Once Every 30 Days) */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        <Hash className="h-3.5 w-3.5" />
                        <span>1. آي دي الملف الشخصي (10 أرقام فقط)</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={onOpenChangeNumericId}
                          className="inline-flex items-center gap-1 rounded-lg bg-violet-500/10 px-2.5 py-1 text-[11px] font-semibold text-violet-600 dark:text-violet-300 hover:bg-violet-500/20 cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          <span>تغيير المعرّف</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!numericId) return;
                            await navigator.clipboard.writeText(numericId);
                            setCopiedNumericId(true);
                            onNotify('تم نسخ الآي دي الرقمي (10 أرقام)');
                            setTimeout(() => setCopiedNumericId(false), 2000);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 cursor-pointer"
                        >
                          {copiedNumericId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                          <span>{copiedNumericId ? 'تم النسخ' : 'نسخ الرقم'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3.5 py-2.5">
                      <code
                        dir="ltr"
                        className="text-sm font-mono font-bold tracking-widest text-slate-900 dark:text-white select-all"
                      >
                        {numericId || '—'}
                      </code>
                      {nextIdChangeDate ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-300 shrink-0">
                          <Clock className="h-3 w-3" />
                          <span>كل 30 يومًا</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                          <Check className="h-3 w-3" />
                          <span>متاح للتغيير</span>
                        </span>
                      )}
                    </div>
                    {nextIdChangeDate ? (
                      <p className="flex items-center gap-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>موعد التغيير القادم: {formatArabicDateTime(nextIdChangeDate)}</span>
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        آي دي مكوّن من 10 أرقام فقط — يمكنك اختياره وتغييره مرة واحدة كل 30 يومًا.
                      </p>
                    )}
                  </div>

                  {/* 2. Separate Profile Link */}
                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        <Link2 className="h-3.5 w-3.5" />
                        <span>2. رابط الملف الشخصي (للمشاركة)</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenProfilePreview(numericId || user.uid)}
                        className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        معاينة البطاقة
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        dir="ltr"
                        value={profileLink}
                        onClick={(e) => (e.target as HTMLInputElement).select()}
                        className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3 py-2 text-xs font-mono text-slate-700 dark:text-slate-300 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(profileLink);
                          setCopiedProfileLink(true);
                          onNotify('تم نسخ رابط الملف الشخصي');
                          setTimeout(() => setCopiedProfileLink(false), 2000);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedProfileLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{copiedProfileLink ? 'تم النسخ' : 'نسخ الرابط'}</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      يفتح هذا الرابط بطاقة ملفك الشخصي مباشرة لإضافتك أو مراسلتك.
                    </p>
                  </div>
                </div>
              </section>

              {/* Saved Recent Accounts */}
              {recentAccounts.length > 0 && (
                <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold">الحسابات المستخدمة على هذا الجهاز</h3>
                    <button
                      type="button"
                      onClick={onSwitchAccount}
                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      + التبديل لحساب آخر
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {recentAccounts.map((acc) => {
                      const isCurrent = acc.uid === user.uid;
                      return (
                        <div
                          key={acc.uid}
                          className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                            isCurrent
                              ? 'border-indigo-500/40 bg-indigo-500/10'
                              : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar src={acc.photoURL} name={acc.displayName} size="sm" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">{acc.displayName}</p>
                              <p className="text-[11px] font-mono text-slate-500 truncate" dir="ltr">
                                {acc.numericId ? `ID: ${acc.numericId}` : acc.email || acc.uid}
                              </p>
                            </div>
                          </div>
                          {isCurrent ? (
                            <span className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[10px] font-bold text-white shrink-0">
                              النشط حاليًا
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={onSwitchAccount}
                              className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-white/10 shrink-0 cursor-pointer"
                            >
                              تبديل
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}

          {activeTab === 'appearance' && (
            <form onSubmit={handleSaveAppearance} className="space-y-6">
              {/* Fixed Official App Name & Logo (Immutable) */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold">الاسم والشعار الرسمي للتطبيق</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      الاسم والشعار الرسمي ثابتان وحصريان للتطبيق ولا يمكن تغييرهما.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-indigo-500" />}
                    <span>{isDark ? 'الوضع الفاتح' : 'الوضع المظلم'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src="/app-icon.png?v=2"
                      alt={`شعار ${FIXED_APP_NAME}`}
                      className="h-10 w-10 rounded-xl object-cover shrink-0 shadow-sm"
                    />
                    <span className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                      {FIXED_APP_NAME}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-indigo-500/15 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-300 shrink-0">
                    <Lock className="h-3.5 w-3.5" />
                    <span>هوية ثابتة حصرية</span>
                  </span>
                </div>
              </section>

              {/* Background Customization */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-5">
                <div>
                  <h2 className="font-display text-base font-bold">تغيير وتعديل خلفية التطبيق</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    اختر لونًا متدرجًا جاهزًا أو ارفع صورة خلفية مخصصة تُحفظ في حسابك بشكل دائم.
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {BACKGROUND_PRESETS.map((preset) => {
                    const selected = draftPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setDraftPreset(preset.id)}
                        className={`rounded-xl border p-3 text-right transition-all cursor-pointer ${
                          selected
                            ? 'border-indigo-500 ring-2 ring-indigo-500/40 bg-indigo-500/10'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] hover:border-indigo-400/50'
                        }`}
                      >
                        <div
                          style={preset.accentStyle ? { background: preset.accentStyle } : undefined}
                          className={`relative h-14 w-full rounded-lg mb-2 border border-white/10 overflow-hidden flex items-center justify-center ${preset.previewClass}`}
                        >
                          {preset.id === 'default' && (
                            <img
                              src="/app-icon.png?v=2"
                              alt=""
                              className="h-10 w-10 rounded-lg object-contain opacity-90"
                            />
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold">{preset.label}</span>
                          {selected && <Check className="h-3.5 w-3.5 text-indigo-500" />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Custom image upload */}
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold">صورة خلفية مخصصة</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        يتم ضغط الصورة تلقائيًا وحفظها في السحابة لتعمل على أي جهاز.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="app-bg-upload"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        <span>رفع صورة خلفية</span>
                        <input
                          id="app-bg-upload"
                          type="file"
                          accept="image/*"
                          onChange={handleBgUpload}
                          className="hidden"
                        />
                      </label>
                      {draftBgImage && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraftBgImage('');
                            setDraftPreset('default');
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/20 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>إزالة</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {draftBgImage && (
                    <div className="space-y-3 pt-2">
                      <div className="relative h-32 w-full rounded-xl overflow-hidden border border-slate-200 dark:border-white/10">
                        <img
                          src={draftBgImage}
                          alt="معاينة الخلفية"
                          className="w-full h-full object-cover"
                        />
                        <div
                          style={{ backgroundColor: `rgba(8, 11, 16, ${draftOverlay / 100})` }}
                          className="absolute inset-0 flex items-center justify-center text-xs font-bold text-white"
                        >
                          معاينة التعتيم ({draftOverlay}%)
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <Sliders className="h-4 w-4 text-slate-400 shrink-0" />
                        <label htmlFor="overlay-slider" className="text-xs font-semibold whitespace-nowrap">
                          درجة التعتيم:
                        </label>
                        <input
                          id="overlay-slider"
                          type="range"
                          min={0}
                          max={90}
                          value={draftOverlay}
                          onChange={(e) => setDraftOverlay(Number(e.target.value))}
                          className="flex-1 accent-indigo-600 cursor-pointer"
                        />
                        <span className="text-xs font-mono tabular-nums w-10 text-left">
                          {draftOverlay}%
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingAppearance}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    <span>{savingAppearance ? 'جارٍ الحفظ...' : 'حفظ التخصيص دائمًا'}</span>
                  </button>
                </div>
              </section>
            </form>
          )}

          {activeTab === 'audio' && (
            <div className="space-y-5">
              {/* Audio & Noise Suppression Settings */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500 shrink-0">
                    <Mic className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold">
                      إعدادات المايكروفون وعزل الضوضاء
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      تُطبّق فورًا على القنوات الصوتية والمكالمات الخاصة دون طلب إذن تلقائي عند فتح التطبيق.
                    </p>
                  </div>
                </div>

                {/* Noise Suppression Toggle */}
                <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-bold">عزل الضوضاء (Noise Suppression)</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      يقلل الضجيج المحيط أثناء التحدث في المكالمات الصوتية (مفعّل افتراضيًا).
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={audioSettings.noiseSuppression}
                    onClick={async () => {
                      const next = {
                        ...audioSettings,
                        noiseSuppression: !audioSettings.noiseSuppression,
                      };
                      await onSaveAudioSettings(next);
                      onNotify(
                        next.noiseSuppression
                          ? 'تم تفعيل عزل الضوضاء'
                          : 'تم إيقاف عزل الضوضاء'
                      );
                    }}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      audioSettings.noiseSuppression
                        ? 'bg-emerald-600'
                        : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        audioSettings.noiseSuppression ? '-translate-x-6' : '-translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Microphone Selector */}
                <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="mic-device-select"
                      className="text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      اختيار المايكروفون
                    </label>
                    <button
                      type="button"
                      onClick={loadAudioInputDevices}
                      disabled={refreshingMics}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                    >
                      <RefreshCw className={`h-3 w-3 ${refreshingMics ? 'animate-spin' : ''}`} />
                      <span>تحديث القائمة</span>
                    </button>
                  </div>
                  <select
                    id="mic-device-select"
                    value={audioSettings.micDeviceId}
                    onChange={async (e) => {
                      await onSaveAudioSettings({
                        ...audioSettings,
                        micDeviceId: e.target.value,
                      });
                      onNotify('تم حفظ اختيار المايكروفون وتطبيقه');
                    }}
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3.5 py-2.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">المايكروفون الافتراضي للنظام</option>
                    {micDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    ملاحظة: قد تظهر أسماء الأجهزة كاملةً بعد منح المتصفح إذن المايكروفون أثناء أول مكالمة أو تسجيل صوتي.
                  </p>
                </div>
              </section>

              {/* Firebase Cloud Messaging Push Notifications */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500 shrink-0">
                      <BellRing className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="font-display text-base font-bold">
                        الإشعارات الفورية (FCM)
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        تنبيهات المكالمات الواردة والرسائل حتى عند تصغير التطبيق.
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                      pushPermission === 'granted'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : pushPermission === 'denied'
                        ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                        : 'bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {pushPermission === 'granted'
                      ? 'مفعّلة'
                      : pushPermission === 'denied'
                      ? 'مرفوضة من المتصفح'
                      : pushPermission === 'unsupported'
                      ? 'غير مدعومة'
                      : 'غير مفعّلة'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-4">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-lg">
                    اضغط «تفعيل الإشعارات» لتسجيل جهازك لاستقبال تنبيهات المكالمات والرسائل عبر خدمة الإشعارات.
                  </p>
                  <button
                    type="button"
                    disabled={enablingPush || pushPermission === 'unsupported'}
                    onClick={async () => {
                      setEnablingPush(true);
                      try {
                        await onEnablePushNotifications();
                      } finally {
                        setEnablingPush(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    <span>
                      {enablingPush
                        ? 'جارٍ التفعيل...'
                        : pushPermission === 'granted'
                        ? 'تحديث ربط الإشعارات'
                        : 'تفعيل الإشعارات'}
                    </span>
                  </button>
                </div>
              </section>
            </div>
          )}

          {activeTab === 'blocks' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* List 1: Blocked People / Users */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500/15 text-red-500 shrink-0">
                    <Ban className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold">
                      قائمة حظر الأشخاص ({blockedUsers.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      حظر أي شخص عبر الآي دي الرقمي (10 أرقام) أو رابط الملف الشخصي.
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!blockUserInput.trim() || blockingUser) return;
                    setBlockingUser(true);
                    try {
                      await onBlockByInput(blockUserInput.trim(), 'user');
                      setBlockUserInput('');
                      onNotify('تمت إضافة المستخدم إلى قائمة حظر الأشخاص');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'تعذّر الحظر');
                    } finally {
                      setBlockingUser(false);
                    }
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    dir="ltr"
                    value={blockUserInput}
                    onChange={(e) => setBlockUserInput(e.target.value)}
                    placeholder="آي دي (10 أرقام) أو رابط..."
                    className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-red-500"
                  />
                  <button
                    type="submit"
                    disabled={blockingUser || !blockUserInput.trim()}
                    className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {blockingUser ? 'حظر...' : 'حظر شخص'}
                  </button>
                </form>

                {blockedUsers.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    لا يوجد أشخاص في قائمة الحظر.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {blockedUsers.map((b) => (
                      <div
                        key={b.uid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar src={b.photoURL} name={b.displayName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{b.displayName}</p>
                            <p className="text-[11px] font-mono text-slate-500 truncate" dir="ltr">
                              {b.numericId || b.uid}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await onUnblockUser(b.uid);
                            onNotify(`تم إلغاء حظر ${b.displayName}`);
                          }}
                          className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          إلغاء الحظر
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* List 2: Blocked Friends */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500 shrink-0">
                    <UserX className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold">
                      قائمة حظر الأصدقاء ({blockedFriends.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      إدارة الأصدقاء المحظورين وإيقاف رسائلهم أو فك حظرهم بسهولة.
                    </p>
                  </div>
                </div>

                {/* Quick block from current friends */}
                {friends.filter((f) => !blockedUidSet.has(f.uid)).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      حظر سريع من قائمة الأصدقاء:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {friends
                        .filter((f) => !blockedUidSet.has(f.uid))
                        .map((f) => (
                          <button
                            key={f.uid}
                            type="button"
                            onClick={async () => {
                              await onBlockFriend(f);
                              onNotify(`تم حظر الصديق ${f.displayName}`);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-2.5 py-1.5 text-xs font-semibold hover:border-amber-500/50 hover:text-amber-500 cursor-pointer"
                          >
                            <Avatar src={f.photoURL} name={f.displayName} size="sm" className="!h-5 !w-5 !text-[9px]" />
                            <span>{f.displayName}</span>
                          </button>
                        ))}
                    </div>
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!blockFriendInput.trim() || blockingFriend) return;
                    setBlockingFriend(true);
                    try {
                      await onBlockByInput(blockFriendInput.trim(), 'friend');
                      setBlockFriendInput('');
                      onNotify('تمت الإضافة إلى قائمة حظر الأصدقاء');
                    } catch (err) {
                      onNotify(err instanceof Error ? err.message : 'تعذّر حظر الصديق');
                    } finally {
                      setBlockingFriend(false);
                    }
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    dir="ltr"
                    value={blockFriendInput}
                    onChange={(e) => setBlockFriendInput(e.target.value)}
                    placeholder="أو أدخل آي دي الصديق..."
                    className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-3 py-2 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <button
                    type="submit"
                    disabled={blockingFriend || !blockFriendInput.trim()}
                    className="rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {blockingFriend ? 'حظر...' : 'حظر صديق'}
                  </button>
                </form>

                {blockedFriends.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    لا يوجد أصدقاء محظورون حاليًا.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {blockedFriends.map((b) => (
                      <div
                        key={b.uid}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar src={b.photoURL} name={b.displayName} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{b.displayName}</p>
                            <p className="text-[11px] font-mono text-slate-500 truncate" dir="ltr">
                              {b.numericId || b.uid}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await onUnblockUser(b.uid);
                            onNotify(`تم رفع الحظر عن ${b.displayName}`);
                          }}
                          className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          إلغاء الحظر
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* List 3: Blocked Servers */}
              <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-500/15 text-red-500 shrink-0">
                    <Server className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold">
                      قائمة السيرفرات المحظورة ({blockedServers.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      السيرفرات التي قمت بحظرها لا تظهر في الشاشة الرئيسية أو شريط التنقل حتى تفك حظرها هنا.
                    </p>
                  </div>
                </div>

                {blockedServers.length === 0 ? (
                  <p className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    لا توجد سيرفرات محظورة حاليًا. يمكنك حظر أي سيرفر بالضغط المطوّل أو كلك يمين عليه في الشاشة الرئيسية.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto">
                    {blockedServers.map((srv) => (
                      <div
                        key={srv.serverId}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            style={{ backgroundColor: srv.serverIconColor || '#5865F2' }}
                            className="h-9 w-9 rounded-xl overflow-hidden flex items-center justify-center text-sm font-bold text-white shrink-0"
                          >
                            {srv.coverImage ? (
                              <img
                                src={srv.coverImage}
                                alt={srv.serverName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              srv.serverName.charAt(0)
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{srv.serverName}</p>
                            <p className="text-[10px] font-mono text-slate-500 truncate" dir="ltr">
                              {srv.serverId}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await onUnblockServer(srv.serverId);
                            onNotify(`تم إلغاء حظر سيرفر ${srv.serverName}`);
                          }}
                          className="rounded-lg border border-slate-200 dark:border-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          إلغاء الحظر
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'media' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Personal Memes (Up to 30) */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500 shrink-0">
                      <ImageIcon className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="font-display text-base font-bold">مكتبة الميمز الشخصية</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        تُستخدم مباشرة في السيرفرات والمحادثات الخاصة.
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg bg-indigo-500/15 px-2.5 py-1 text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">
                    {userMemes.length}/{VALIDATION_LIMITS.MAX_USER_MEMES}
                  </span>
                </div>

                <form onSubmit={handleUploadMeme} className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.MEDIA_TITLE_MAX_LEN}
                      value={memeTitle}
                      onChange={(e) => setMemeTitle(e.target.value)}
                      placeholder="اسم أو عنوان الميم..."
                      className="flex-1 min-w-[140px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <label
                      htmlFor="upload-meme-input"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 px-3 py-2 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>اختر صورة / GIF</span>
                      <input
                        id="upload-meme-input"
                        type="file"
                        accept="image/*"
                        onChange={handleSelectMemeFile}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {memePreview && (
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-2.5">
                      <img
                        src={memePreview}
                        alt="معاينة الميم"
                        className="h-16 w-16 rounded-lg object-cover shrink-0"
                      />
                      <button
                        type="submit"
                        disabled={
                          uploadingMeme || userMemes.length >= VALIDATION_LIMITS.MAX_USER_MEMES
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-45 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{uploadingMeme ? 'جارٍ الإضافة...' : 'إضافة الميم'}</span>
                      </button>
                    </div>
                  )}
                </form>

                {userMemes.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    لا توجد ميمز مضافة بعد. يمكنك رفع حتى {VALIDATION_LIMITS.MAX_USER_MEMES} ميمز.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto">
                    {userMemes.map((meme) => (
                      <div
                        key={meme.id}
                        className="group relative rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26]"
                      >
                        <img
                          src={meme.imageDataUrl}
                          alt={meme.title}
                          className="w-full h-24 object-cover"
                        />
                        <div className="px-2 py-1.5 flex items-center justify-between gap-1">
                          <span className="text-[11px] font-semibold truncate">{meme.title}</span>
                          <button
                            type="button"
                            onClick={() => onDeleteMeme(meme.id)}
                            aria-label={`حذف ${meme.title}`}
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Personal Soundboard Clips (Up to 30, <= 10s strictly) */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500 shrink-0">
                      <Music className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="font-display text-base font-bold">مكتبة الأصوات (Soundboard)</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        الحد الأقصى للمقطع الواحد <strong>{VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC} ثانية</strong>.
                      </p>
                    </div>
                  </div>
                  <span className="rounded-lg bg-emerald-500/15 px-2.5 py-1 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {userSounds.length}/{VALIDATION_LIMITS.MAX_USER_SOUNDS}
                  </span>
                </div>

                <form onSubmit={handleUploadSound} className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.MEDIA_TITLE_MAX_LEN}
                      value={soundTitle}
                      onChange={(e) => setSoundTitle(e.target.value)}
                      placeholder="اسم المقطع الصوتي..."
                      className="flex-1 min-w-[140px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <label
                      htmlFor="upload-sound-input"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 px-3 py-2 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span>اختر صوت (≤ {VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC} ث)</span>
                      <input
                        id="upload-sound-input"
                        type="file"
                        accept="audio/*"
                        onChange={handleSelectSoundFile}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {soundError && (
                    <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-500">
                      {soundError}
                    </p>
                  )}

                  {soundPreviewData && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => playAudioDataUrl(soundPreviewData.audioDataUrl)}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-500 cursor-pointer"
                        >
                          <Play className="h-3.5 w-3.5" />
                        </button>
                        <span className="text-xs font-semibold truncate">
                          جاهز للرفع ({soundPreviewData.durationSec.toFixed(1)} ث)
                        </span>
                      </div>
                      <button
                        type="submit"
                        disabled={
                          uploadingSound || userSounds.length >= VALIDATION_LIMITS.MAX_USER_SOUNDS
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>{uploadingSound ? 'جارٍ الرفع...' : 'إضافة الصوت'}</span>
                      </button>
                    </div>
                  )}
                </form>

                {userSounds.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    لا توجد مقاطع صوتية بعد. يمكنك إضافة حتى {VALIDATION_LIMITS.MAX_USER_SOUNDS} مقطعًا (≤ {VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC} ثانية).
                  </p>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {userSounds.map((clip) => (
                      <div
                        key={clip.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-3 py-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => playAudioDataUrl(clip.audioDataUrl)}
                            aria-label={`تشغيل ${clip.title}`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white transition-colors cursor-pointer"
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate">{clip.title}</p>
                            <p className="text-[11px] font-mono text-slate-500">
                              {clip.durationSec.toFixed(1)} ثانية
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteSound(clip.id)}
                          aria-label={`حذف ${clip.title}`}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'vip' && (
            <div className="space-y-5">
              <section className="rounded-2xl border border-violet-500/25 bg-violet-500/[0.06] p-5 space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-white shrink-0">
                    <ShieldCheck className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold">إدارة صلاحيات أعضاء VIP</h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      تحكّم بشكل مستقل بصلاحيات كل عضو يحمل رتبة VIP في السيرفرات التي تملكها، أو امنح/اسحب الرتبة مباشرة.
                    </p>
                  </div>
                </div>
              </section>

              {ownedServersWithMembers.length === 0 ? (
                <section className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-8 text-center space-y-2">
                  <Server className="h-8 w-8 mx-auto text-slate-400" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    لا تملك أي سيرفر حاليًا
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    عند إنشاء سيرفر جديد ومنح رتبة VIP لأحد الأعضاء، سيظهر هنا لتخصيص صلاحياته (الحظر، الطرد، إدارة الصوت، القنوات، الرسائل، الأصوات، وتخصيص السيرفر).
                  </p>
                </section>
              ) : (
                <div className="space-y-4">
                  {ownedServersWithMembers.map((group) => {
                    const vipMembers = group.members.filter((m) => m.role === 'vip');
                    const regularMembers = group.members.filter((m) => m.role === 'member');
                    const showAddMemberList = expandedServerMemberAddId === group.serverId;

                    return (
                      <section
                        key={group.serverId}
                        className="rounded-2xl border border-slate-200 dark:border-white/[0.08] bg-slate-50 dark:bg-[#0F131C] p-5 space-y-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              style={{ backgroundColor: group.serverIconColor }}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                            >
                              {group.serverName.slice(0, 1)}
                            </span>
                            <div className="min-w-0">
                              <h3 className="font-display text-sm font-bold truncate">
                                {group.serverName}
                              </h3>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {vipMembers.length} عضو VIP · {group.members.length} إجمالي الأعضاء
                              </p>
                            </div>
                          </div>

                          {onSetMemberRole && regularMembers.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedServerMemberAddId((cur) =>
                                  cur === group.serverId ? null : group.serverId
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/35 bg-violet-500/15 px-3 py-1.5 text-xs font-bold text-violet-700 dark:text-violet-300 hover:bg-violet-500/25 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>{showAddMemberList ? 'إخفاء الأعضاء' : 'منح VIP لعضو'}</span>
                            </button>
                          )}
                        </div>

                        {showAddMemberList && onSetMemberRole && (
                          <div className="rounded-xl border border-violet-500/25 bg-white dark:bg-[#161B26] p-3 space-y-2">
                            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              اختر عضوًا لترقيته إلى رتبة VIP:
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                              {regularMembers.map((member) => {
                                const busyKey = `role_${group.serverId}_${member.uid}`;
                                return (
                                  <div
                                    key={member.uid}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-2.5 py-2"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <Avatar src={member.photoURL} name={member.displayName} size="sm" />
                                      <span className="text-xs font-semibold truncate">
                                        {member.displayName}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={savingVipKey === busyKey}
                                      onClick={async () => {
                                        setSavingVipKey(busyKey);
                                        try {
                                          await onSetMemberRole(group.serverId, member.uid, 'vip');
                                          onNotify(`تم منح ${member.displayName} رتبة VIP`);
                                        } catch (err) {
                                          onNotify(
                                            err instanceof Error ? err.message : 'تعذّر تحديث الرتبة'
                                          );
                                        } finally {
                                          setSavingVipKey(null);
                                        }
                                      }}
                                      className="rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-violet-500 disabled:opacity-50 shrink-0 cursor-pointer"
                                    >
                                      {savingVipKey === busyKey ? 'جارٍ...' : 'ترقية VIP'}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {vipMembers.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                            لا يوجد أعضاء VIP في هذا السيرفر حاليًا.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            {vipMembers.map((vip) => {
                              const resolvedPerms = resolveVipPermissions(vip.role, vip.vipPermissions);
                              const memberBusy =
                                savingVipKey?.startsWith(`${group.serverId}_${vip.uid}`) ?? false;
                              const roleBusy = savingVipKey === `role_${group.serverId}_${vip.uid}`;

                              return (
                                <div
                                  key={vip.uid}
                                  className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] p-4 space-y-3.5"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-white/10">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <Avatar src={vip.photoURL} name={vip.displayName} size="sm" />
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5 flex-wrap">
                                          <p className="text-xs font-bold truncate">
                                            {vip.displayName}
                                          </p>
                                          <span className="inline-flex items-center gap-0.5 rounded bg-violet-600/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-600 dark:text-violet-300 border border-violet-500/30">
                                            <Sparkles className="h-2.5 w-2.5" />
                                            <span>VIP</span>
                                          </span>
                                        </div>
                                        {vip.numericId && (
                                          <p
                                            className="text-[10px] font-mono text-slate-500 dark:text-slate-400"
                                            dir="ltr"
                                          >
                                            ID: {vip.numericId}
                                          </p>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      {onUpdateVipPermissions && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={memberBusy}
                                            onClick={async () => {
                                              const key = `${group.serverId}_${vip.uid}_all`;
                                              setSavingVipKey(key);
                                              try {
                                                await onUpdateVipPermissions(group.serverId, vip.uid, {
                                                  ...DEFAULT_VIP_PERMISSIONS,
                                                });
                                                onNotify(`تم تفعيل كافة صلاحيات VIP لـ ${vip.displayName}`);
                                              } catch (err) {
                                                onNotify(
                                                  err instanceof Error ? err.message : 'تعذّر حفظ الصلاحيات'
                                                );
                                              } finally {
                                                setSavingVipKey(null);
                                              }
                                            }}
                                            className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
                                          >
                                            تفعيل الكل
                                          </button>
                                          <button
                                            type="button"
                                            disabled={memberBusy}
                                            onClick={async () => {
                                              const key = `${group.serverId}_${vip.uid}_none`;
                                              setSavingVipKey(key);
                                              try {
                                                await onUpdateVipPermissions(group.serverId, vip.uid, {
                                                  banMembers: false,
                                                  kickMembers: false,
                                                  moderateVoice: false,
                                                  deleteMessages: false,
                                                  manageChannels: false,
                                                  manageServer: false,
                                                  manageSounds: false,
                                                });
                                                onNotify(`تم تعطيل صلاحيات VIP لـ ${vip.displayName}`);
                                              } catch (err) {
                                                onNotify(
                                                  err instanceof Error ? err.message : 'تعذّر حفظ الصلاحيات'
                                                );
                                              } finally {
                                                setSavingVipKey(null);
                                              }
                                            }}
                                            className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 disabled:opacity-50 cursor-pointer"
                                          >
                                            تعطيل الكل
                                          </button>
                                        </>
                                      )}

                                      {onSetMemberRole && (
                                        <button
                                          type="button"
                                          disabled={roleBusy}
                                          onClick={async () => {
                                            setSavingVipKey(`role_${group.serverId}_${vip.uid}`);
                                            try {
                                              await onSetMemberRole(group.serverId, vip.uid, 'member');
                                              onNotify(`تم سحب رتبة VIP من ${vip.displayName}`);
                                            } catch (err) {
                                              onNotify(
                                                err instanceof Error ? err.message : 'تعذّر سحب الرتبة'
                                              );
                                            } finally {
                                              setSavingVipKey(null);
                                            }
                                          }}
                                          className="rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-bold text-red-600 dark:text-red-400 hover:bg-red-500/20 disabled:opacity-50 cursor-pointer"
                                        >
                                          {roleBusy ? 'جارٍ...' : 'سحب VIP'}
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {VIP_PERMISSION_META.map((item) => {
                                      const enabled = resolvedPerms[item.key];
                                      const toggleKey = `${group.serverId}_${vip.uid}_${item.key}`;
                                      return (
                                        <label
                                          key={item.key}
                                          className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 transition-colors ${
                                            enabled
                                              ? 'border-violet-500/35 bg-violet-500/[0.07]'
                                              : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14]'
                                          } cursor-pointer`}
                                        >
                                          <div className="min-w-0">
                                            <p className="text-xs font-bold truncate">{item.label}</p>
                                            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
                                              {item.description}
                                            </p>
                                          </div>
                                          <button
                                            type="button"
                                            role="switch"
                                            aria-checked={enabled}
                                            disabled={!onUpdateVipPermissions || savingVipKey === toggleKey}
                                            onClick={async () => {
                                              if (!onUpdateVipPermissions) return;
                                              const nextPerms: VipPermissions = {
                                                ...resolvedPerms,
                                                [item.key]: !enabled,
                                              };
                                              setSavingVipKey(toggleKey);
                                              try {
                                                await onUpdateVipPermissions(
                                                  group.serverId,
                                                  vip.uid,
                                                  nextPerms
                                                );
                                              } catch (err) {
                                                onNotify(
                                                  err instanceof Error ? err.message : 'تعذّر تحديث الصلاحية'
                                                );
                                              } finally {
                                                setSavingVipKey(null);
                                              }
                                            }}
                                            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-50 ${
                                              enabled ? 'bg-violet-600' : 'bg-slate-300 dark:bg-white/15'
                                            }`}
                                          >
                                            <span
                                              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                                                enabled ? '-translate-x-6' : '-translate-x-1'
                                              }`}
                                            />
                                          </button>
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
