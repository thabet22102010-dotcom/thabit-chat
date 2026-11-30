import React, { useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  Ban,
  Check,
  Clock,
  Copy,
  Crown,
  EyeOff,
  Globe,
  Hash,
  HeadphoneOff,
  Headphones,
  Image,
  Link2,
  Loader2,
  Lock,
  Mic,
  MicOff,
  Music,
  Pencil,
  Phone,
  PhoneOff,
  Play,
  Plus,
  Power,
  RefreshCw,
  Settings,
  ShieldBan,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { toReadableArabicError } from '../lib/firebase';
import {
  buildProfileLink,
  formatArabicDateTime,
  getNextNumericIdChangeDate,
  normalizeIdentifierText,
} from '../lib/chatService';
import { compressImageToDataUrl, playAudioDataUrl, processSoundClipFile } from '../lib/mediaUtils';
import {
  SERVER_COLOR_PALETTE,
  VALIDATION_LIMITS,
  type ChannelAccessRequest,
  type ChannelType,
  type ChannelVisibility,
  type ChatServer,
  type MemberRole,
  type ServerBan,
  type ServerInvite,
  type ServerMember,
  type SoundClip,
  type TextChannel,
  type UserFriend,
  type UserMembership,
  type UserProfile,
} from '../types/chat';

interface BaseModalProps {
  title: string;
  onClose: () => void;
  maxWidthClass?: string;
  children: React.ReactNode;
}

const BaseModal: React.FC<BaseModalProps> = ({
  title,
  onClose,
  maxWidthClass = 'max-w-md',
  children,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidthClass} max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141923] text-slate-900 dark:text-slate-100 p-6 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-4 mb-5 shrink-0">
          <h2 className="font-display text-lg font-bold truncate">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 pr-0.5">{children}</div>
      </div>
    </div>
  );
};

/* ---------------- Create Server Modal ---------------- */
export const CreateServerModal: React.FC<{
  onClose: () => void;
  onCreate: (name: string, color: string) => Promise<void>;
}> = ({ onClose, onCreate }) => {
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(SERVER_COLOR_PALETTE[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('يرجى إدخال اسم السيرفر');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate(trimmed, color);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر إنشاء السيرفر');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BaseModal title="إنشاء سيرفر جديد" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="server-name-input" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
            اسم السيرفر
          </label>
          <input
            id="server-name-input"
            type="text"
            autoFocus
            maxLength={VALIDATION_LIMITS.SERVER_NAME_MAX_LEN}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="مثال: مجتمع المطورين العرب"
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            يدعم السيرفر حتى {VALIDATION_LIMITS.MAX_SERVER_MEMBERS} عضوًا (آي دي) و{VALIDATION_LIMITS.MAX_SERVER_SOUNDS} مقطعًا صوتيًا.
          </p>
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2.5">
            لون أيقونة السيرفر
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            {SERVER_COLOR_PALETTE.map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => setColor(swatch)}
                aria-label={`اختيار اللون ${swatch}`}
                style={{ backgroundColor: swatch }}
                className={`h-9 w-9 rounded-xl transition-transform cursor-pointer flex items-center justify-center ${
                  color === swatch ? 'ring-2 ring-offset-2 ring-indigo-400 dark:ring-offset-[#141923] scale-105' : 'opacity-80 hover:opacity-100'
                }`}
              >
                {color === swatch && <Check className="h-4 w-4 text-white" />}
              </button>
            ))}
          </div>
        </div>

        {error && <p className="text-xs font-medium text-red-500">{error}</p>}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {submitting ? 'جارٍ الإنشاء...' : 'إنشاء السيرفر'}
          </button>
        </div>
      </form>
    </BaseModal>
  );
};

/* ---------------- Create Channel Modal ---------------- */
export const CreateChannelModal: React.FC<{
  serverName: string;
  defaultType?: ChannelType;
  members?: ServerMember[];
  onClose: () => void;
  onCreate: (
    name: string,
    description: string,
    type: ChannelType,
    visibility: ChannelVisibility,
    allowedUids: string[]
  ) => Promise<void>;
}> = ({ serverName, defaultType = 'text', members = [], onClose, onCreate }) => {
  const [channelType, setChannelType] = useState<ChannelType>(defaultType);
  const [visibility, setVisibility] = useState<ChannelVisibility>('public');
  const [allowedUids, setAllowedUids] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const regularMembers = members.filter((m) => m.role !== 'owner' && m.role !== 'vip');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('يرجى إدخال اسم القناة');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate(
        trimmed,
        description.trim(),
        channelType,
        visibility,
        visibility === 'public' ? [] : allowedUids
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر إنشاء القناة');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BaseModal
      title={channelType === 'voice' ? `إنشاء قناة صوتية في ${serverName}` : `إنشاء قناة نصية في ${serverName}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
            نوع القناة
          </span>
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0E14] border border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => setChannelType('text')}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 px-3 text-xs font-semibold transition-colors cursor-pointer ${
                channelType === 'text'
                  ? 'bg-white dark:bg-[#181E2B] text-indigo-600 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Hash className="h-4 w-4 shrink-0" />
              <span>قناة نصية</span>
            </button>
            <button
              type="button"
              onClick={() => setChannelType('voice')}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 px-3 text-xs font-semibold transition-colors cursor-pointer ${
                channelType === 'voice'
                  ? 'bg-white dark:bg-[#181E2B] text-indigo-600 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Headphones className="h-4 w-4 shrink-0" />
              <span>قناة صوتية</span>
            </button>
          </div>
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
            الخصوصية والوصول
          </span>
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0E14] border border-slate-200 dark:border-white/10">
            {[
              { id: 'public' as const, label: 'عامة', icon: Globe },
              { id: 'private' as const, label: 'خاصة', icon: Lock },
              { id: 'hidden' as const, label: 'مخفية', icon: EyeOff },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = visibility === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setVisibility(opt.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#181E2B] text-indigo-600 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {visibility === 'public'
              ? 'متاحة لجميع أعضاء السيرفر.'
              : visibility === 'private'
              ? 'تظهر للأعضاء مع زر «طلب الدخول» للموافقة من المالك أو VIP.'
              : 'مخفية تمامًا عن غير المصرح لهم، وتظهر فقط للمالك والـ VIP والمختارين.'}
          </p>
        </div>

        {visibility !== 'public' && regularMembers.length > 0 && (
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
              الأعضاء المسموح لهم ({allowedUids.length})
            </span>
            <div className="max-h-32 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-2 space-y-1">
              {regularMembers.map((m) => {
                const checked = allowedUids.includes(m.uid);
                return (
                  <label
                    key={m.uid}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-200/60 dark:hover:bg-white/5 cursor-pointer"
                  >
                    <span className="font-semibold truncate">{m.displayName}</span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setAllowedUids((prev) =>
                          checked ? prev.filter((id) => id !== m.uid) : [...prev, m.uid]
                        )
                      }
                      className="accent-indigo-600"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label htmlFor="channel-name-input" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
            اسم القناة
          </label>
          <div className="relative">
            {channelType === 'voice' ? (
              <Headphones className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            ) : (
              <Hash className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            )}
            <input
              id="channel-name-input"
              type="text"
              autoFocus
              maxLength={VALIDATION_LIMITS.CHANNEL_NAME_MAX_LEN}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={channelType === 'voice' ? 'مثال: مجلس-الصوت' : 'مثال: النقاش-التقني'}
              className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] pr-10 pl-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div>
          <label htmlFor="channel-desc-input" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
            وصف القناة (اختياري)
          </label>
          <input
            id="channel-desc-input"
            type="text"
            maxLength={VALIDATION_LIMITS.CHANNEL_DESC_MAX_LEN}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="موضوع المحادثة في هذه القناة"
            className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-4 py-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        {error && <p className="text-xs font-medium text-red-500">{error}</p>}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {submitting ? 'جارٍ الإنشاء...' : 'إنشاء القناة'}
          </button>
        </div>
      </form>
    </BaseModal>
  );
};

/* ---------------- Channel Privacy & Access Requests Modal ---------------- */
export const ChannelPrivacyModal: React.FC<{
  channel: TextChannel;
  members: ServerMember[];
  accessRequests: ChannelAccessRequest[];
  onSave: (data: {
    name: string;
    description: string;
    visibility: ChannelVisibility;
    allowedUids: string[];
  }) => Promise<void>;
  onRespondRequest: (req: ChannelAccessRequest, approve: boolean) => Promise<void>;
  onClose: () => void;
}> = ({ channel, members, accessRequests, onSave, onRespondRequest, onClose }) => {
  const [name, setName] = useState(channel.name);
  const [description, setDescription] = useState(channel.description || '');
  const [visibility, setVisibility] = useState<ChannelVisibility>(channel.visibility || 'public');
  const [allowedUids, setAllowedUids] = useState<string[]>(channel.allowedUids || []);
  const [saving, setSaving] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const regularMembers = members.filter((m) => m.role !== 'owner' && m.role !== 'vip');
  const pendingRequests = accessRequests.filter(
    (r) => r.channelId === channel.id && r.status === 'pending'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        visibility,
        allowedUids,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر حفظ إعدادات القناة');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BaseModal title={`إعدادات وخصوصية #${channel.name}`} maxWidthClass="max-w-lg" onClose={onClose}>
      <div className="space-y-5">
        {pendingRequests.length > 0 && (
          <section className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-2.5">
            <p className="text-xs font-bold text-amber-700 dark:text-amber-300">
              طلبات الدخول المعلّقة ({pendingRequests.length})
            </p>
            <div className="space-y-2 max-h-40 overflow-y-auto">
              {pendingRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Avatar src={req.requesterPhotoURL} name={req.requesterName} size="sm" />
                    <span className="text-xs font-bold truncate">{req.requesterName}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={respondingId === req.id}
                      onClick={async () => {
                        setRespondingId(req.id);
                        try {
                          await onRespondRequest(req, true);
                          setAllowedUids((prev) =>
                            prev.includes(req.requesterUid) ? prev : [...prev, req.requesterUid]
                          );
                        } finally {
                          setRespondingId(null);
                        }
                      }}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
                    >
                      موافقة
                    </button>
                    <button
                      type="button"
                      disabled={respondingId === req.id}
                      onClick={async () => {
                        setRespondingId(req.id);
                        try {
                          await onRespondRequest(req, false);
                        } finally {
                          setRespondingId(null);
                        }
                      }}
                      className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-500 cursor-pointer disabled:opacity-50"
                    >
                      رفض
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                اسم القناة
              </label>
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.CHANNEL_NAME_MAX_LEN}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                الوصف
              </label>
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.CHANNEL_DESC_MAX_LEN}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
              نوع الخصوصية
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0E14] border border-slate-200 dark:border-white/10">
              {[
                { id: 'public' as const, label: 'عامة', icon: Globe },
                { id: 'private' as const, label: 'خاصة', icon: Lock },
                { id: 'hidden' as const, label: 'مخفية', icon: EyeOff },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = visibility === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVisibility(opt.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-semibold cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-[#181E2B] text-indigo-600 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {visibility !== 'public' && (
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                الأعضاء المصرح لهم ({allowedUids.length})
              </span>
              {regularMembers.length === 0 ? (
                <p className="text-xs text-slate-500">لا يوجد أعضاء عاديون في السيرفر حاليًا.</p>
              ) : (
                <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-2 space-y-1">
                  {regularMembers.map((m) => {
                    const checked = allowedUids.includes(m.uid);
                    return (
                      <label
                        key={m.uid}
                        className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-slate-200/60 dark:hover:bg-white/5 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar src={m.photoURL} name={m.displayName} size="sm" className="!h-6 !w-6" />
                          <span className="font-semibold truncate">{m.displayName}</span>
                        </div>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setAllowedUids((prev) =>
                              checked ? prev.filter((id) => id !== m.uid) : [...prev, m.uid]
                            )
                          }
                          className="accent-indigo-600"
                        />
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {error && <p className="text-xs font-medium text-red-500">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving || !name.trim()}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'جارٍ الحفظ...' : 'حفظ الخصوصية'}
            </button>
          </div>
        </form>
      </div>
    </BaseModal>
  );
};

/* ---------------- Invite Friends Modal ---------------- */
export const InviteFriendsModal: React.FC<{
  serverName: string;
  inviteCode: string;
  onRegenerate: () => Promise<string>;
  onClose: () => void;
}> = ({ serverName, inviteCode, onRegenerate, onClose }) => {
  const [currentCode, setCurrentCode] = useState(inviteCode);
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  const inviteUrl = `${window.location.origin}/?invite=${currentCode}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const nextCode = await onRegenerate();
      setCurrentCode(nextCode);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <BaseModal title={`دعوة أصدقاء إلى ${serverName}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          أرسل هذا الرابط لأصدقائك ليتمكنوا من الانضمام إلى السيرفر وقراءة القنوات والمشاركة في المحادثات فورًا.
        </p>

        <div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-2">
          <input
            type="text"
            readOnly
            dir="ltr"
            value={inviteUrl}
            onClick={(e) => (e.target as HTMLInputElement).select()}
            className="flex-1 bg-transparent px-2 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'تم النسخ' : 'نسخ الرابط'}</span>
          </button>
        </div>

        <div className="flex items-center justify-between pt-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            رمز الدعوة: <strong className="font-mono text-slate-800 dark:text-slate-200">{currentCode}</strong>
          </span>
          <button
            type="button"
            onClick={handleRegenerate}
            disabled={regenerating}
            className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? 'animate-spin' : ''}`} />
            <span>إنشاء رابط جديد</span>
          </button>
        </div>
      </div>
    </BaseModal>
  );
};

/* ---------------- Join via Invite Modal ---------------- */
export const JoinInviteModal: React.FC<{
  initialCode?: string | null;
  onLookup: (rawInput: string) => Promise<ServerInvite | null>;
  onJoin: (invite: ServerInvite) => Promise<void>;
  onClose: () => void;
}> = ({ initialCode, onLookup, onJoin, onClose }) => {
  const [input, setInput] = useState(initialCode || '');
  const [preview, setPreview] = useState<ServerInvite | null>(null);
  const [loading, setLoading] = useState(false);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isProfileLinkInput = (raw: string) =>
    /(?:^|[?&#/])(profile|uid|user)=/i.test(raw.trim()) || raw.includes('/profile/');

  useEffect(() => {
    if (!initialCode) return;
    let active = true;
    setLoading(true);
    setError(null);
    if (isProfileLinkInput(initialCode)) {
      setError('هذا رابط ملف شخصي لصديق وليس رابط دعوة سيرفر.');
      setLoading(false);
      return;
    }
    onLookup(initialCode)
      .then((res) => {
        if (!active) return;
        if (res) {
          setPreview(res);
        } else {
          setError('رابط الدعوة غير صالح أو منتهي الصلاحية.');
        }
      })
      .catch((err) => {
        if (active) setError(toReadableArabicError(err, 'تعذّر التحقق من رابط الدعوة.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialCode, onLookup]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    setLoading(true);
    setError(null);
    setPreview(null);
    if (isProfileLinkInput(input)) {
      setError('هذا رابط ملف شخصي لصديق وليس رابط دعوة سيرفر. لإضافة صديق افتح الأصدقاء ← إضافة صديق.');
      setLoading(false);
      return;
    }
    try {
      const found = await onLookup(input);
      if (found) {
        setPreview(found);
      } else {
        setError('لم يتم العثور على دعوة صالحة بهذا الرمز.');
      }
    } catch (err) {
      setError(toReadableArabicError(err, 'حدث خطأ أثناء البحث عن الدعوة.'));
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmJoin = async () => {
    if (!preview) return;
    setJoining(true);
    setError(null);
    try {
      await onJoin(preview);
      onClose();
    } catch (err) {
      setError(toReadableArabicError(err, 'تعذّر الانضمام إلى السيرفر.'));
    } finally {
      setJoining(false);
    }
  };

  return (
    <BaseModal title="الانضمام إلى سيرفر عبر دعوة" onClose={onClose}>
      <div className="space-y-5">
        <form onSubmit={handleSearch} className="space-y-3">
          <label htmlFor="invite-input" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
            رابط الدعوة أو الرمز
          </label>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Link2 className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="invite-input"
                type="text"
                dir="ltr"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="https://.../?invite=ABC123"
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] pr-10 pl-3 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading ? 'تحقق...' : 'تحقق'}
            </button>
          </div>
        </form>

        {error && (
          <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-500">
            {error}
          </p>
        )}

        {preview && (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                style={{ backgroundColor: preview.serverIconColor }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-base font-bold text-white"
              >
                {preview.serverName.charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="text-xs text-slate-500 dark:text-slate-400">تمت دعوتك إلى سيرفر</p>
                <p className="text-sm font-bold truncate">{preview.serverName}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleConfirmJoin}
              disabled={joining}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>{joining ? 'جارٍ الانضمام...' : 'انضمام'}</span>
            </button>
          </div>
        )}
      </div>
    </BaseModal>
  );
};

/* ---------------- Profile Card Modal (?profile=XXXXXXXXXX) ---------------- */
export const ProfileCardModal: React.FC<{
  profile: UserProfile;
  isSelf: boolean;
  isFriend: boolean;
  isBlocked: boolean;
  hasPendingOutgoing?: boolean;
  hasPendingIncoming?: boolean;
  onAddFriend: () => Promise<void>;
  onAcceptRequest?: () => Promise<void>;
  onOpenChangeNumericId?: () => void;
  onStartPrivateCall?: () => Promise<void>;
  onBlock: () => Promise<void>;
  onUnblock: () => Promise<void>;
  onNotify: (msg: string) => void;
  onClose: () => void;
}> = ({
  profile,
  isSelf,
  isFriend,
  isBlocked,
  hasPendingOutgoing,
  hasPendingIncoming,
  onAddFriend,
  onAcceptRequest,
  onOpenChangeNumericId,
  onStartPrivateCall,
  onBlock,
  onUnblock,
  onNotify,
  onClose,
}) => {
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sentLocal, setSentLocal] = useState(false);

  useEffect(() => {
    setActionError(null);
    setSentLocal(false);
  }, [profile.uid]);

  const displayId = profile.numericId || profile.uid;
  const link = buildProfileLink(displayId);
  const nextIdChangeDate = isSelf ? getNextNumericIdChangeDate(profile) : null;

  return (
    <BaseModal title="بطاقة الملف الشخصي" onClose={onClose}>
      <div className="space-y-5">
        <div className="flex items-center gap-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-4">
          <Avatar src={profile.photoURL} name={profile.displayName} size="lg" className="!h-14 !w-14" />
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-base font-bold truncate">{profile.displayName}</h3>
            <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400 mt-0.5" dir="ltr">
              ID: {displayId}
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold text-slate-500">آي دي الملف (10 أرقام)</span>
                <code className="text-xs font-mono font-bold" dir="ltr">{displayId}</code>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {isSelf && onOpenChangeNumericId && (
                  <button
                    type="button"
                    onClick={onOpenChangeNumericId}
                    className="inline-flex items-center gap-1 rounded-lg bg-violet-500/10 px-2.5 py-1.5 text-xs font-semibold text-violet-600 dark:text-violet-300 hover:bg-violet-500/20 cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>تغيير المعرّف</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(displayId);
                    onNotify('تم نسخ الآي دي الرقمي');
                  }}
                  className="rounded-lg bg-indigo-500/10 px-2.5 py-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 cursor-pointer"
                >
                  نسخ الرقم
                </button>
              </div>
            </div>
            {isSelf && nextIdChangeDate && (
              <p className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                <Clock className="h-3 w-3 shrink-0" />
                <span>موعد التغيير القادم: {formatArabicDateTime(nextIdChangeDate)}</span>
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2">
            <div className="min-w-0 flex-1">
              <span className="block text-[10px] font-semibold text-slate-500">رابط الملف الشخصي</span>
              <p className="text-[11px] font-mono truncate text-slate-600 dark:text-slate-300" dir="ltr">
                {link}
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                onNotify('تم نسخ رابط الملف الشخصي');
              }}
              className="rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 shrink-0 cursor-pointer"
            >
              نسخ الرابط
            </button>
          </div>
        </div>

        {actionError && (
          <p
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-500"
          >
            {actionError}
          </p>
        )}

        {!isSelf && (
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {isBlocked ? (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setActionError(null);
                  try {
                    await onUnblock();
                  } catch (err) {
                    const msg = toReadableArabicError(err, 'تعذّر إلغاء الحظر');
                    setActionError(msg);
                    onNotify(msg);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50 cursor-pointer"
              >
                إلغاء الحظر
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setActionError(null);
                  try {
                    await onBlock();
                  } catch (err) {
                    const msg = toReadableArabicError(err, 'تعذّر حظر المستخدم');
                    setActionError(msg);
                    onNotify(msg);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-500 hover:bg-red-500/20 disabled:opacity-50 cursor-pointer"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>حظر الشخص</span>
              </button>
            )}

            {!isBlocked && onStartPrivateCall && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setActionError(null);
                  try {
                    await onStartPrivateCall();
                    onClose();
                  } catch (err) {
                    const msg = toReadableArabicError(err, 'تعذّر بدء المكالمة');
                    setActionError(msg);
                    onNotify(msg);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>اتصال خاص</span>
              </button>
            )}

            {!isFriend && !isBlocked && (
              hasPendingIncoming && onAcceptRequest ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setActionError(null);
                    try {
                      await onAcceptRequest();
                      onClose();
                    } catch (err) {
                      const msg = toReadableArabicError(err, 'تعذّر قبول طلب الصداقة');
                      setActionError(msg);
                      onNotify(msg);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>قبول طلب الصداقة</span>
                </button>
              ) : hasPendingOutgoing || sentLocal ? (
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" />
                  <span>تم إرسال الطلب ✓</span>
                </span>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setActionError(null);
                    try {
                      await onAddFriend();
                      setSentLocal(true);
                    } catch (err) {
                      const msg = toReadableArabicError(err, 'تعذّر إرسال طلب الصداقة');
                      setActionError(msg);
                      onNotify(msg);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{busy ? 'جارٍ الإرسال...' : 'إضافة صديق'}</span>
                </button>
              )
            )}
          </div>
        )}
      </div>
    </BaseModal>
  );
};

/* ---------------- Change 10-Digit Numeric ID Modal (30-Day Cooldown) ---------------- */
export const ChangeNumericIdModal: React.FC<{
  userProfile: UserProfile;
  onCheckAvailability: (rawId: string) => Promise<{
    available: boolean;
    normalized: string;
    reason?: string;
  }>;
  onSubmitNewId: (newId: string) => Promise<void>;
  onClose: () => void;
}> = ({ userProfile, onCheckAvailability, onSubmitNewId, onClose }) => {
  const [digitsInput, setDigitsInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [availabilityStatus, setAvailabilityStatus] = useState<{
    checkedId: string;
    available: boolean;
    message: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const currentNumericId = userProfile.numericId || '';
  const nextChangeDate = getNextNumericIdChangeDate(userProfile);
  const isCooldownActive = nextChangeDate !== null;

  const handleInputChange = (raw: string) => {
    const normalized = normalizeIdentifierText(raw).replace(/[^0-9]/g, '').slice(0, 10);
    setDigitsInput(normalized);
    setError(null);
    if (availabilityStatus && availabilityStatus.checkedId !== normalized) {
      setAvailabilityStatus(null);
    }
  };

  const runAvailabilityCheck = async (): Promise<boolean> => {
    if (!VALIDATION_LIMITS.NUMERIC_ID_PATTERN.test(digitsInput)) {
      setError('يجب أن يتكوّن المعرّف الجديد من 10 أرقام فقط.');
      return false;
    }
    setChecking(true);
    setError(null);
    try {
      const res = await onCheckAvailability(digitsInput);
      if (res.available) {
        setAvailabilityStatus({
          checkedId: res.normalized,
          available: true,
          message: 'هذا المعرّف متاح ويمكنك استخدامه ✓',
        });
        return true;
      } else {
        setAvailabilityStatus({
          checkedId: res.normalized,
          available: false,
          message: res.reason || 'هذا المعرّف مستعمل عند مستخدم آخر.',
        });
        return false;
      }
    } catch (err) {
      setError(toReadableArabicError(err, 'تعذّر التحقق من توفر المعرّف.'));
      return false;
    } finally {
      setChecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCooldownActive || saving || checking) return;
    if (!VALIDATION_LIMITS.NUMERIC_ID_PATTERN.test(digitsInput)) {
      setError('يجب كتابة معرّف جديد مكوّن من 10 أرقام فقط.');
      return;
    }

    setError(null);
    const isAvailable =
      availabilityStatus?.checkedId === digitsInput
        ? availabilityStatus.available
        : await runAvailabilityCheck();

    if (!isAvailable) return;

    setSaving(true);
    try {
      await onSubmitNewId(digitsInput);
      onClose();
    } catch (err) {
      setError(toReadableArabicError(err, 'تعذّر تغيير المعرّف.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <BaseModal title="تغيير المعرّف الرقمي" onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3.5 py-3 flex items-center justify-between gap-3">
          <div>
            <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              معرّفك الحالي
            </span>
            <code dir="ltr" className="text-sm font-mono font-bold tracking-widest text-indigo-600 dark:text-indigo-400">
              {currentNumericId}
            </code>
          </div>
          <span className="rounded-lg bg-slate-200 dark:bg-white/10 px-2.5 py-1 text-[10px] font-bold text-slate-700 dark:text-slate-300">
            مرة كل 30 يومًا
          </span>
        </div>

        {isCooldownActive && nextChangeDate ? (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-bold text-xs">
              <Clock className="h-4 w-4 shrink-0" />
              <span>لا يمكنك تغيير المعرّف حاليًا</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              يُسمح بتغيير المعرّف مرة واحدة فقط كل 30 يومًا.
            </p>
            <div className="rounded-lg bg-white/70 dark:bg-[#0B0E14] px-3 py-2 border border-amber-500/20">
              <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                موعد التغيير القادم
              </span>
              <p className="text-xs font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                {formatArabicDateTime(nextChangeDate)}
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="new-numeric-id-input"
                  className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  المعرّف الجديد (10 أرقام فقط)
                </label>
                <span
                  className={`text-[11px] font-mono font-bold ${
                    digitsInput.length === 10
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400'
                  }`}
                >
                  {digitsInput.length}/10
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="new-numeric-id-input"
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={digitsInput}
                  onChange={(e) => handleInputChange(e.target.value)}
                  placeholder="مثال: 1234567890"
                  maxLength={10}
                  autoFocus
                  className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3.5 py-2.5 text-sm font-mono font-bold tracking-widest text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  disabled={checking || digitsInput.length !== 10}
                  onClick={() => runAvailabilityCheck()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {checking ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>فحص التوفر</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                أدخل 10 أرقام إنجليزية فقط. بعد الحفظ لن تتمكن من تغيير المعرّف مرة أخرى إلا بعد 30 يومًا.
              </p>
            </div>

            {availabilityStatus && availabilityStatus.checkedId === digitsInput && (
              <p
                role="status"
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                  availabilityStatus.available
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'border-red-500/30 bg-red-500/10 text-red-500'
                }`}
              >
                {availabilityStatus.message}
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-500"
              >
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving || checking || digitsInput.length !== 10}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{saving ? 'جارٍ الحفظ...' : 'حفظ المعرّف الجديد'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </BaseModal>
  );
};

/* ---------------- Member Action & Local Volume Modal ---------------- */
export const MemberActionModal: React.FC<{
  member: ServerMember;
  serverName: string;
  isSelf: boolean;
  isServerOwner: boolean;
  currentUserRole?: MemberRole;
  localVolume: number;
  currentVoiceChannelId: string | null;
  voiceChannels: TextChannel[];
  onChangeLocalVolume: (volume: number) => void;
  onSaveLocalVolume: (volume: number) => Promise<void>;
  onStartPrivateCall?: () => Promise<void>;
  onToggleVip?: () => Promise<void>;
  onToggleServerMute?: () => Promise<void>;
  onToggleServerDeafen?: () => Promise<void>;
  onDisconnectFromVoice?: () => Promise<void>;
  onMoveVoiceChannel?: (targetChannelId: string, targetChannelName: string) => Promise<void>;
  onOpenRemoveChoice?: () => void;
  onBlockUser?: () => Promise<void>;
  canModerateVoice?: boolean;
  canRemoveMembers?: boolean;
  onNotify: (msg: string) => void;
  onClose: () => void;
}> = ({
  member,
  isSelf,
  isServerOwner,
  currentUserRole = 'member',
  localVolume,
  currentVoiceChannelId,
  voiceChannels,
  onChangeLocalVolume,
  onSaveLocalVolume,
  onStartPrivateCall,
  onToggleVip,
  onToggleServerMute,
  onToggleServerDeafen,
  onDisconnectFromVoice,
  onMoveVoiceChannel,
  onOpenRemoveChoice,
  onBlockUser,
  canModerateVoice,
  canRemoveMembers,
  onNotify,
  onClose,
}) => {
  const [volDraft, setVolDraft] = useState(localVolume);
  const [targetMoveChannelId, setTargetMoveChannelId] = useState<string>(
    voiceChannels.find((c) => c.id !== currentVoiceChannelId)?.id || ''
  );
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    setVolDraft(localVolume);
  }, [localVolume]);

  const baseCanModerate =
    !isSelf &&
    ((isServerOwner && member.role !== 'owner') ||
      (currentUserRole === 'vip' && member.role === 'member'));
  const allowVoiceModeration = baseCanModerate && (canModerateVoice ?? true);
  const allowRemoveMember = baseCanModerate && (canRemoveMembers ?? true);
  const canModerateMember = allowVoiceModeration || allowRemoveMember;
  const otherVoiceChannels = voiceChannels.filter((c) => c.id !== currentVoiceChannelId);

  return (
    <BaseModal title={`إدارة العضو · ${member.displayName}`} onClose={onClose}>
      <div className="space-y-5">
        {/* Member Header */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar src={member.photoURL} name={member.displayName} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-bold truncate">{member.displayName}</p>
                {member.role === 'owner' && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                    <Crown className="h-3 w-3" />
                    <span>المالك</span>
                  </span>
                )}
                {member.role === 'vip' && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-violet-600/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-600 dark:text-violet-300 border border-violet-500/30">
                    <Sparkles className="h-3 w-3" />
                    <span>VIP</span>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-500 dark:text-slate-400">
                <span>ID ثابت: {member.numericId || member.uid}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isSelf && onStartPrivateCall && (
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true);
                  try {
                    await onStartPrivateCall();
                    onClose();
                  } catch (err) {
                    onNotify(err instanceof Error ? err.message : 'تعذّر بدء المكالمة الخاصة');
                  } finally {
                    setBusyAction(false);
                  }
                }}
                title="اتصال خاص خارج السيرفر"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 cursor-pointer"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>اتصال</span>
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(member.numericId || member.uid);
                onNotify('تم نسخ آي دي العضو');
              }}
              title="نسخ آي دي العضو"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Owner-Only VIP Role Assignment */}
        {isServerOwner && !isSelf && member.role !== 'owner' && onToggleVip && (
          <section className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-violet-700 dark:text-violet-300 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" />
                  <span>رتبة VIP (إدارة السيرفر)</span>
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                  يمتلك عضو VIP صلاحيات إدارة الأعضاء وكتمهم وطردهم وتعديل اسم وصورة غلاف السيرفر، ولا يمكنه حذف السيرفر أو مغادرته.
                </p>
              </div>
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true);
                  try {
                    await onToggleVip();
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                  member.role === 'vip'
                    ? 'bg-slate-700 hover:bg-slate-600'
                    : 'bg-violet-600 hover:bg-violet-500'
                }`}
              >
                {member.role === 'vip' ? 'إزالة رتبة VIP' : 'منح رتبة VIP'}
              </button>
            </div>
          </section>
        )}

        {/* Local Per-User Volume Control (0% to 200%) */}
        {!isSelf && (
          <section className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-indigo-500" />
                <span className="text-xs font-bold">مستوى صوت هذا العضو لديك (محليًا)</span>
              </div>
              <span className="rounded-lg bg-indigo-600 px-2 py-0.5 text-xs font-mono font-bold text-white tabular-nums">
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

            <div className="flex items-center justify-between gap-1.5">
              {[0, 50, 100, 150, 200].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={async () => {
                    setVolDraft(preset);
                    onChangeLocalVolume(preset);
                    await onSaveLocalVolume(preset);
                  }}
                  className={`flex-1 rounded-lg py-1 text-[11px] font-mono font-semibold cursor-pointer transition-colors ${
                    volDraft === preset
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  {preset}%
                </button>
              ))}
            </div>
          </section>
        )}



        {/* Owner / VIP Voice & Server Moderation */}
        {canModerateMember && (
          <section className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 space-y-3">
            <p className="text-xs font-bold text-amber-600 dark:text-amber-400">
              صلاحيات الإدارة (المالك / VIP)
            </p>

            <div className="grid grid-cols-2 gap-2">
              {allowVoiceModeration && onToggleServerMute && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={async () => {
                    setBusyAction(true);
                    try {
                      await onToggleServerMute();
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer ${
                    member.serverMuted
                      ? 'bg-red-600 text-white'
                      : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  {member.serverMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  <span>{member.serverMuted ? 'إلغاء كتم المايك' : 'كتم المايك'}</span>
                </button>
              )}

              {allowVoiceModeration && onToggleServerDeafen && (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={async () => {
                    setBusyAction(true);
                    try {
                      await onToggleServerDeafen();
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer ${
                    member.serverDeafened
                      ? 'bg-red-600 text-white'
                      : 'border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  {member.serverDeafened ? (
                    <HeadphoneOff className="h-3.5 w-3.5" />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" />
                  )}
                  <span>{member.serverDeafened ? 'إلغاء عزل الصوت' : 'عزل الصوت'}</span>
                </button>
              )}
            </div>

            {allowVoiceModeration && currentVoiceChannelId && onDisconnectFromVoice && (
              <button
                type="button"
                disabled={busyAction}
                onClick={async () => {
                  setBusyAction(true);
                  try {
                    await onDisconnectFromVoice();
                    onClose();
                  } finally {
                    setBusyAction(false);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-amber-500/35 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 cursor-pointer"
              >
                <PhoneOff className="h-3.5 w-3.5" />
                <span>فصل العضو من القناة الصوتية (بدون طرد من السيرفر)</span>
              </button>
            )}

            {allowVoiceModeration && currentVoiceChannelId && otherVoiceChannels.length > 0 && onMoveVoiceChannel && (
              <div className="flex items-center gap-2 pt-1">
                <select
                  value={targetMoveChannelId}
                  onChange={(e) => setTargetMoveChannelId(e.target.value)}
                  className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-3 py-2 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {otherVoiceChannels.map((vc) => (
                    <option key={vc.id} value={vc.id}>
                      {vc.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={busyAction || !targetMoveChannelId}
                  onClick={async () => {
                    const target = otherVoiceChannels.find((c) => c.id === targetMoveChannelId);
                    if (!target) return;
                    setBusyAction(true);
                    try {
                      await onMoveVoiceChannel(target.id, target.name);
                      onClose();
                    } finally {
                      setBusyAction(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  <span>نقل للقناة</span>
                </button>
              </div>
            )}

            {allowRemoveMember && onOpenRemoveChoice && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenRemoveChoice();
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
              >
                <UserMinus className="h-3.5 w-3.5" />
                <span>طرد / إخراج أو حظر العضو</span>
              </button>
            )}
          </section>
        )}

        {!isSelf && onBlockUser && (
          <div className="flex justify-between items-center pt-1">
            <button
              type="button"
              onClick={async () => {
                await onBlockUser();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-500 hover:underline cursor-pointer"
            >
              <Ban className="h-3.5 w-3.5" />
              <span>حظر هذا الشخص</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        )}
      </div>
    </BaseModal>
  );
};

/* ---------------- Server Settings Modal (50 IDs, 50 Sounds, Bans, VIP, Cover) ---------------- */
export const ServerSettingsModal: React.FC<{
  server: ChatServer;
  currentUid: string;
  isServerOwner: boolean;
  isServerPrivileged: boolean;
  canManageServer?: boolean;
  canManageSounds?: boolean;
  canBanMembers?: boolean;
  members: ServerMember[];
  serverSounds: SoundClip[];
  bans: ServerBan[];
  onUpdateServerProfile: (data: {
    name: string;
    iconColor: string;
    coverImage: string;
  }) => Promise<void>;
  onSetMemberRole?: (targetUid: string, role: 'vip' | 'member') => Promise<void>;
  onAddServerSound: (title: string, audioDataUrl: string, durationSec: number) => Promise<void>;
  onDeleteServerSound: (soundId: string) => Promise<void>;
  onUnban: (uid: string) => Promise<void>;
  onResetServer?: () => void;
  onToggleDisableServer?: () => void;
  onDeleteServer?: () => void;
  onSelectMember: (member: ServerMember) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}> = ({
  server,
  currentUid,
  isServerOwner,
  isServerPrivileged,
  canManageServer,
  canManageSounds,
  canBanMembers,
  members,
  serverSounds,
  bans,
  onUpdateServerProfile,
  onSetMemberRole,
  onAddServerSound,
  onDeleteServerSound,
  onUnban,
  onResetServer,
  onToggleDisableServer,
  onDeleteServer,
  onSelectMember,
  onNotify,
  onClose,
}) => {
  const allowManageServer = isServerOwner || (canManageServer ?? isServerPrivileged);
  const allowManageSounds = isServerOwner || (canManageSounds ?? isServerPrivileged);
  const allowBanMembers = isServerOwner || (canBanMembers ?? isServerPrivileged);
  const [tab, setTab] = useState<'members' | 'sounds' | 'bans' | 'customize'>('members');
  const [soundTitle, setSoundTitle] = useState('');
  const [soundData, setSoundData] = useState<{ audioDataUrl: string; durationSec: number } | null>(null);
  const [soundError, setSoundError] = useState<string | null>(null);
  const [uploadingSound, setUploadingSound] = useState(false);

  const [serverNameDraft, setServerNameDraft] = useState(server.name);
  const [serverColorDraft, setServerColorDraft] = useState(server.iconColor);
  const [serverCoverDraft, setServerCoverDraft] = useState(server.coverImage || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [updatingRoleUid, setUpdatingRoleUid] = useState<string | null>(null);

  useEffect(() => {
    setServerNameDraft(server.name);
    setServerColorDraft(server.iconColor);
    setServerCoverDraft(server.coverImage || '');
  }, [server.name, server.iconColor, server.coverImage]);

  const handleSelectServerSound = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setSoundError(null);
    setSoundData(null);
    if (!file) return;
    try {
      const processed = await processSoundClipFile(file);
      setSoundData(processed);
      if (!soundTitle.trim()) {
        setSoundTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 40));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ملف غير صالح';
      setSoundError(msg);
      onNotify(msg);
    }
  };

  const handleUploadCoverImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 1200, 0.8);
      if (dataUrl.length > VALIDATION_LIMITS.SERVER_COVER_MAX_LEN) {
        onNotify('حجم صورة الغلاف كبير جدًا، اختر صورة أصغر.');
        return;
      }
      setServerCoverDraft(dataUrl);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'تعذّر معالجة صورة الغلاف');
    }
  };

  return (
    <BaseModal
      title={`إعدادات السيرفر · ${server.name}`}
      maxWidthClass="max-w-2xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        {/* Capacity Summary */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-3">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              سعة الأعضاء (الآي دي)
            </p>
            <p className="text-base font-mono font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
              {members.length} / {VALIDATION_LIMITS.MAX_SERVER_MEMBERS}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-3">
            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              المقاطع الصوتية بالسيرفر (≤ {VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC}ث)
            </p>
            <p className="text-base font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
              {serverSounds.length} / {VALIDATION_LIMITS.MAX_SERVER_SOUNDS}
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0E14]">
          <button
            type="button"
            onClick={() => setTab('members')}
            className={`flex-1 min-w-[110px] rounded-lg py-2 px-3 text-xs font-bold cursor-pointer ${
              tab === 'members'
                ? 'bg-white dark:bg-[#181E2B] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            الأعضاء والـ VIP ({members.length}/50)
          </button>
          <button
            type="button"
            onClick={() => setTab('sounds')}
            className={`flex-1 min-w-[90px] rounded-lg py-2 px-3 text-xs font-bold cursor-pointer ${
              tab === 'sounds'
                ? 'bg-white dark:bg-[#181E2B] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            الأصوات ({serverSounds.length}/50)
          </button>
          {allowManageServer && (
            <button
              type="button"
              onClick={() => setTab('customize')}
              className={`flex-1 min-w-[110px] rounded-lg py-2 px-3 text-xs font-bold cursor-pointer ${
                tab === 'customize'
                  ? 'bg-white dark:bg-[#181E2B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              تخصيص السيرفر
            </button>
          )}
          {allowBanMembers && (
            <button
              type="button"
              onClick={() => setTab('bans')}
              className={`flex-1 min-w-[90px] rounded-lg py-2 px-3 text-xs font-bold cursor-pointer ${
                tab === 'bans'
                  ? 'bg-white dark:bg-[#181E2B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              المحظورون ({bans.length})
            </button>
          )}
        </div>

        {tab === 'members' && (
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {members.map((m) => (
              <div
                key={m.uid}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-3"
              >
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectMember(m);
                  }}
                  className="flex items-center gap-2.5 min-w-0 text-right cursor-pointer"
                >
                  <Avatar src={m.photoURL} name={m.displayName} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs font-bold truncate">{m.displayName}</p>
                      {m.role === 'owner' && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                          <Crown className="h-3 w-3" />
                          <span>المالك</span>
                        </span>
                      )}
                      {m.role === 'vip' && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-violet-600/20 px-1.5 py-0.5 text-[10px] font-bold text-violet-600 dark:text-violet-300 border border-violet-500/30">
                          <Sparkles className="h-3 w-3" />
                          <span>VIP</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-slate-500" dir="ltr">
                      ID: {m.numericId || m.uid}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5">
                  {isServerOwner && m.role !== 'owner' && onSetMemberRole && (
                    <button
                      type="button"
                      disabled={updatingRoleUid === m.uid}
                      onClick={async () => {
                        setUpdatingRoleUid(m.uid);
                        try {
                          await onSetMemberRole(m.uid, m.role === 'vip' ? 'member' : 'vip');
                        } finally {
                          setUpdatingRoleUid(null);
                        }
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                        m.role === 'vip'
                          ? 'border border-violet-500/40 bg-violet-500/15 text-violet-600 dark:text-violet-300 hover:bg-violet-500/25'
                          : 'bg-violet-600 text-white hover:bg-violet-500'
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>
                        {updatingRoleUid === m.uid
                          ? 'جارٍ...'
                          : m.role === 'vip'
                          ? 'إزالة VIP'
                          : 'منح VIP'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(m.numericId || m.uid);
                      onNotify(`تم نسخ آي دي ${m.displayName}`);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                    <span>نسخ ID</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'customize' && allowManageServer && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!serverNameDraft.trim() || savingProfile) return;
              setSavingProfile(true);
              try {
                await onUpdateServerProfile({
                  name: serverNameDraft.trim(),
                  iconColor: serverColorDraft,
                  coverImage: serverCoverDraft,
                });
                onNotify('تم تحديث بيانات السيرفر وصورة الغلاف بنجاح');
              } catch (err) {
                onNotify(err instanceof Error ? err.message : 'تعذّر حفظ التعديلات');
              } finally {
                setSavingProfile(false);
              }
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                اسم السيرفر
              </label>
              <input
                type="text"
                maxLength={VALIDATION_LIMITS.SERVER_NAME_MAX_LEN}
                value={serverNameDraft}
                onChange={(e) => setServerNameDraft(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                لون السيرفر
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {SERVER_COLOR_PALETTE.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    onClick={() => setServerColorDraft(swatch)}
                    style={{ backgroundColor: swatch }}
                    className={`h-8 w-8 rounded-xl flex items-center justify-center cursor-pointer ${
                      serverColorDraft === swatch
                        ? 'ring-2 ring-offset-2 ring-indigo-400 dark:ring-offset-[#141923]'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    {serverColorDraft === swatch && <Check className="h-4 w-4 text-white" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                صورة غلاف السيرفر
              </span>
              {serverCoverDraft ? (
                <div className="relative h-32 w-full rounded-xl overflow-hidden border border-slate-200 dark:border-white/10">
                  <img
                    src={serverCoverDraft}
                    alt="معاينة غلاف السيرفر"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setServerCoverDraft('')}
                    className="absolute top-2 left-2 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-600 cursor-pointer"
                  >
                    إزالة الغلاف
                  </button>
                </div>
              ) : (
                <div className="h-24 rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0B0E14] flex flex-col items-center justify-center text-xs text-slate-500 gap-1">
                  <Image className="h-5 w-5 opacity-60" />
                  <span>لا توجد صورة غلاف حاليًا</span>
                </div>
              )}

              <label
                htmlFor="upload-server-cover-input"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3.5 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{serverCoverDraft ? 'تغيير صورة الغلاف' : 'رفع صورة غلاف'}</span>
                <input
                  id="upload-server-cover-input"
                  type="file"
                  accept="image/*"
                  onChange={handleUploadCoverImage}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={savingProfile || !serverNameDraft.trim()}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
              >
                {savingProfile ? 'جارٍ الحفظ...' : 'حفظ تعديلات السيرفر'}
              </button>
            </div>

            {/* Danger / Administrative Zone: VIP can reset server; Owner ONLY can disable/delete */}
            <div className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-2.5">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                إجراءات إدارية متقدمة
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {onResetServer && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onResetServer();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/15 px-3.5 py-2 text-xs font-bold text-amber-700 dark:text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>إعادة ضبط السيرفر</span>
                  </button>
                )}

                {isServerOwner && onToggleDisableServer && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onToggleDisableServer();
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white cursor-pointer ${
                      server.disabled
                        ? 'bg-emerald-600 hover:bg-emerald-500'
                        : 'bg-amber-600 hover:bg-amber-500'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{server.disabled ? 'إعادة تفعيل السيرفر' : 'إيقاف السيرفر'}</span>
                  </button>
                )}

                {isServerOwner && onDeleteServer && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onDeleteServer();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>حذف السيرفر نهائيًا</span>
                  </button>
                )}
              </div>

              {!isServerOwner && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  يمكن للـ VIP إعادة ضبط السيرفر وتعديل هويته، بينما إيقاف السيرفر أو حذفه نهائيًا مقتصر على المالك فقط.
                </p>
              )}
            </div>
          </form>
        )}

        {tab === 'sounds' && (
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!soundData || uploadingSound) return;
                setUploadingSound(true);
                try {
                  await onAddServerSound(
                    soundTitle.trim() || 'صوت السيرفر',
                    soundData.audioDataUrl,
                    soundData.durationSec
                  );
                  setSoundTitle('');
                  setSoundData(null);
                  setSoundError(null);
                  onNotify('تمت إضافة الصوت إلى السيرفر');
                } catch (err) {
                  onNotify(err instanceof Error ? err.message : 'تعذّر رفع الصوت');
                } finally {
                  setUploadingSound(false);
                }
              }}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={VALIDATION_LIMITS.MEDIA_TITLE_MAX_LEN}
                  value={soundTitle}
                  onChange={(e) => setSoundTitle(e.target.value)}
                  placeholder="اسم المقطع الصوتي..."
                  className="flex-1 min-w-[140px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <label
                  htmlFor="upload-server-sound-input"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#161B26] px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>اختر صوت (≤ {VALIDATION_LIMITS.MAX_SOUND_DURATION_SEC}ث)</span>
                  <input
                    id="upload-server-sound-input"
                    type="file"
                    accept="audio/*"
                    onChange={handleSelectServerSound}
                    className="hidden"
                  />
                </label>
              </div>

              {soundError && (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-500">
                  {soundError}
                </p>
              )}

              {soundData && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => playAudioDataUrl(soundData.audioDataUrl)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-xs font-semibold">
                      المدة: {soundData.durationSec.toFixed(1)} ثانية
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={
                      uploadingSound || serverSounds.length >= VALIDATION_LIMITS.MAX_SERVER_SOUNDS
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-45 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{uploadingSound ? 'جارٍ الرفع...' : 'رفع للسيرفر'}</span>
                  </button>
                </div>
              )}
            </form>

            {serverSounds.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                لا توجد مقاطع صوتية في السيرفر بعد (الحد الأقصى {VALIDATION_LIMITS.MAX_SERVER_SOUNDS} مقطعًا).
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {serverSounds.map((clip) => (
                  <div
                    key={clip.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => playAudioDataUrl(clip.audioDataUrl)}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white cursor-pointer"
                      >
                        <Music className="h-4 w-4" />
                      </button>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate">{clip.title}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {clip.durationSec.toFixed(1)}ث · {clip.createdByName || 'عضو'}
                        </p>
                      </div>
                    </div>
                    {(allowManageSounds || clip.createdBy === currentUid) && (
                      <button
                        type="button"
                        onClick={() => onDeleteServerSound(clip.id)}
                        aria-label={`حذف ${clip.title}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-500 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'bans' && allowBanMembers && (
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {bans.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                لا يوجد أعضاء محظورون حاليًا.
              </p>
            ) : (
              bans.map((ban) => (
                <div
                  key={ban.uid}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ShieldBan className="h-4 w-4 text-red-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{ban.displayName}</p>
                      <p className="text-[11px] font-mono text-slate-500 truncate">{ban.uid}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUnban(ban.uid)}
                    className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                  >
                    رفع الحظر
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </BaseModal>
  );
};

/* ---------------- Confirm Action Modal ---------------- */
export const ConfirmActionModal: React.FC<{
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}> = ({ title, description, confirmLabel, destructive = true, onConfirm, onClose }) => {
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BaseModal title={title} onClose={onClose}>
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
        {description}
      </p>
      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
        >
          إلغاء
        </button>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={submitting}
          className={`rounded-xl px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer ${
            destructive
              ? 'bg-red-600 hover:bg-red-500'
              : 'bg-indigo-600 hover:bg-indigo-500'
          }`}
        >
          {submitting ? 'جارٍ التنفيذ...' : confirmLabel}
        </button>
      </div>
    </BaseModal>
  );
};

/* ---------------- Invite Friend To Server Modal ---------------- */
export const InviteFriendToServerModal: React.FC<{
  friend: UserFriend;
  memberships: UserMembership[];
  onInvite: (membership: UserMembership) => Promise<void>;
  onClose: () => void;
}> = ({ friend, memberships, onInvite, onClose }) => {
  const [sendingServerId, setSendingServerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeServers = memberships.filter((m) => !m.kicked);

  return (
    <BaseModal title={`دعوة ${friend.displayName} إلى سيرفر`} onClose={onClose}>
      <div className="space-y-4">
        {activeServers.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            لست عضوًا في أي سيرفر حاليًا. أنشئ سيرفرًا أولًا لدعوة أصدقائك إليه.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {activeServers.map((m) => (
              <div
                key={m.serverId}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    style={{ backgroundColor: m.serverIconColor }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                  >
                    {m.serverName.charAt(0)}
                  </div>
                  <span className="text-sm font-bold truncate">{m.serverName}</span>
                </div>
                <button
                  type="button"
                  disabled={sendingServerId !== null}
                  onClick={async () => {
                    setSendingServerId(m.serverId);
                    setError(null);
                    try {
                      await onInvite(m);
                      onClose();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'تعذّر إرسال الدعوة');
                    } finally {
                      setSendingServerId(null);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{sendingServerId === m.serverId ? 'جارٍ الإرسال...' : 'إرسال دعوة'}</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {error && <p className="text-xs font-medium text-red-500">{error}</p>}
      </div>
    </BaseModal>
  );
};

/* ---------------- Remove Member Choice Modal (Kick vs Soft Kick vs Permanent Ban) ---------------- */
export const RemoveMemberChoiceModal: React.FC<{
  member: ServerMember;
  serverName: string;
  canKick?: boolean;
  canBan?: boolean;
  onSoftKick: () => Promise<void>;
  onFullKick: () => Promise<void>;
  onPermanentBan: () => Promise<void>;
  onClose: () => void;
}> = ({ member, serverName, canKick = true, canBan = true, onSoftKick, onFullKick, onPermanentBan, onClose }) => {
  const [submitting, setSubmitting] = useState<'soft' | 'full' | 'ban' | null>(null);

  return (
    <BaseModal title={`إدارة عضوية ${member.displayName}`} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          اختر طريقة إزالة <strong>{member.displayName}</strong> من سيرفر <strong>{serverName}</strong>:
        </p>

        <div className="space-y-2.5">
          {canKick && (
            <>
              <button
                type="button"
                disabled={submitting !== null}
                onClick={async () => {
                  setSubmitting('full');
                  try {
                    await onFullKick();
                    onClose();
                  } finally {
                    setSubmitting(null);
                  }
                }}
                className="w-full text-right rounded-xl border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/15 p-3.5 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-indigo-700 dark:text-indigo-300 mb-1">
                  <UserMinus className="h-4 w-4 shrink-0" />
                  <span>{submitting === 'full' ? 'جارٍ الطرد...' : 'طرد من السيرفر (Kick)'}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  يُزال العضو من السيرفر ومن قائمته، ويمكنه العودة لاحقًا فقط عبر رابط دعوة جديد.
                </p>
              </button>

              <button
                type="button"
                disabled={submitting !== null}
                onClick={async () => {
                  setSubmitting('soft');
                  try {
                    await onSoftKick();
                    onClose();
                  } finally {
                    setSubmitting(null);
                  }
                }}
                className="w-full text-right rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/15 p-3.5 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-amber-700 dark:text-amber-300 mb-1">
                  <UserMinus className="h-4 w-4 shrink-0" />
                  <span>{submitting === 'soft' ? 'جارٍ الإخراج...' : 'إخراج عادي (مع إبقاء السيرفر)'}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  يُزال العضو من السيرفر، لكن يبقى السيرفر ظاهرًا في قائمته ويستطيع إعادة الدخول بضغطة واحدة.
                </p>
              </button>
            </>
          )}

          {canBan && (
            <button
              type="button"
              disabled={submitting !== null}
              onClick={async () => {
                setSubmitting('ban');
                try {
                  await onPermanentBan();
                  onClose();
                } finally {
                  setSubmitting(null);
                }
              }}
              className="w-full text-right rounded-xl border border-red-500/30 bg-red-500/10 hover:bg-red-500/15 p-3.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-red-600 dark:text-red-400 mb-1">
                <Ban className="h-4 w-4 shrink-0" />
                <span>{submitting === 'ban' ? 'جارٍ الحظر...' : 'حظر نهائي من السيرفر'}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                يُمنع العضو من الدخول إلى السيرفر نهائيًا (حتى عبر روابط الدعوة)، ويختفي السيرفر من قائمته.
              </p>
            </button>
          )}
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting !== null}
            className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
          >
            إلغاء
          </button>
        </div>
      </div>
    </BaseModal>
  );
};

/* ---------------- Banned Members Modal ---------------- */
export const BannedMembersModal: React.FC<{
  serverName: string;
  bans: ServerBan[];
  onUnban: (uid: string) => Promise<void>;
  onClose: () => void;
}> = ({ serverName, bans, onUnban, onClose }) => {
  const [unbanningUid, setUnbanningUid] = useState<string | null>(null);

  return (
    <BaseModal title={`المحظورون في ${serverName}`} onClose={onClose}>
      <div className="space-y-3">
        {bans.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            لا يوجد أعضاء محظورون حاليًا.
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {bans.map((ban) => (
              <div
                key={ban.uid}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0E14] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ShieldBan className="h-4 w-4 text-red-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold truncate">{ban.displayName}</p>
                    <p className="text-[11px] font-mono text-slate-500 truncate">{ban.uid}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={unbanningUid === ban.uid}
                  onClick={async () => {
                    setUnbanningUid(ban.uid);
                    try {
                      await onUnban(ban.uid);
                    } finally {
                      setUnbanningUid(null);
                    }
                  }}
                  className="rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#171C28] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {unbanningUid === ban.uid ? 'جارٍ الرفع...' : 'رفع الحظر'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </BaseModal>
  );
};
