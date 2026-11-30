import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  MessageSquare,
  Phone,
  PhoneMissed,
  Settings,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import type {
  NotificationSettings,
  UserFriend,
  UserMembership,
  UserNotification,
} from '../types/chat';

interface NotificationsPanelProps {
  notifications: UserNotification[];
  settings: NotificationSettings;
  memberships: UserMembership[];
  friends: UserFriend[];
  browserPermission: NotificationPermission | 'unsupported';
  onRequestBrowserPermission: () => Promise<void>;
  onUpdateSettings: (next: NotificationSettings) => Promise<void>;
  onMarkRead: (notifId: string) => Promise<void>;
  onMarkAllRead: () => Promise<void>;
  onDeleteNotification: (notifId: string) => Promise<void>;
  onAcceptServerInvite: (notif: UserNotification) => Promise<void>;
  onAcceptCallInvite: (notif: UserNotification) => Promise<void>;
  onCallBackFromMissed?: (notif: UserNotification) => Promise<void>;
  liveCallIds?: Set<string>;
  onRespondChannelAccessRequest?: (notif: UserNotification, approve: boolean) => Promise<void>;
  onOpenFriendRequests: () => void;
  onOpenDm: (dmId: string, fromUid: string) => void;
  onClose: () => void;
}

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  notifications,
  settings,
  memberships,
  friends,
  browserPermission,
  onRequestBrowserPermission,
  onUpdateSettings,
  onMarkRead,
  onMarkAllRead,
  onDeleteNotification,
  onAcceptServerInvite,
  onAcceptCallInvite,
  onCallBackFromMissed,
  liveCallIds,
  onRespondChannelAccessRequest,
  onOpenFriendRequests,
  onOpenDm,
  onClose,
}) => {
  const [tab, setTab] = useState<'feed' | 'settings'>('feed');
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const toggleSettingKey = (
    key:
      | 'enableServerMessages'
      | 'enableDirectMessages'
      | 'enableFriendRequests'
      | 'enableServerInvites'
      | 'enableBrowserNotifications'
  ) => {
    onUpdateSettings({
      ...settings,
      [key]: !settings[key],
    });
  };

  const toggleMutedId = (
    field: 'mutedServerIds' | 'mutedDmIds',
    id: string
  ) => {
    const current = settings[field];
    const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
    onUpdateSettings({
      ...settings,
      [field]: next,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl border border-white/[0.08] bg-[#1B1928] text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#161420] border-b border-white/[0.06] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Bell className="h-5 w-5 text-[#8B68FF]" />
            <h2 className="font-display text-lg font-bold text-white">مركز الإشعارات</h2>
            {unreadCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white tabular-nums">
                {unreadCount}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق الإشعارات"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#222030] text-slate-400 hover:bg-[#29273A] hover:text-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 pb-2.5 bg-[#161420]/60 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#12111A] border border-white/[0.05]">
            <button
              type="button"
              onClick={() => setTab('feed')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                tab === 'feed'
                  ? 'bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Bell className="h-3.5 w-3.5" />
              <span>التنبيهات</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                tab === 'settings'
                  ? 'bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] text-white shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>الإعدادات والكتم</span>
            </button>
          </div>

          {tab === 'feed' && unreadCount > 0 && (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B3A4FF] hover:text-white hover:underline cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>تحديد الكل كمقروء</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 bg-[#12111A]/60">
          {tab === 'feed' ? (
            notifications.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Bell className="h-8 w-8 mx-auto text-[#8B68FF] opacity-60" />
                <p className="text-sm font-semibold text-slate-200">
                  لا توجد إشعارات حاليًا
                </p>
                <p className="text-xs text-slate-400">
                  ستصل التنبيهات الفورية هنا عند وصول رسائل أو طلبات صداقة أو دعوات سيرفرات.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-2xl border p-3.5 transition-colors ${
                      n.read
                        ? 'border-white/[0.06] bg-[#161420]'
                        : 'border-[#7B61FF]/40 bg-[#7B61FF]/15'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <Avatar src={n.fromPhotoURL} name={n.fromName} size="sm" className="mt-0.5" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            {n.type === 'missed_call' && (
                              <PhoneMissed className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                            )}
                            <p className="text-xs font-bold text-white truncate">
                              {n.title}
                            </p>
                            {n.type === 'missed_call' && (
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                {n.fromName}
                              </span>
                            )}
                            {!n.read && (
                              <span className="text-[10px] font-bold text-[#38E8C6]">
                                · جديد
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                            {n.body}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteNotification(n.id)}
                        aria-label="حذف الإشعار"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-500/15 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-end gap-2">
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => onMarkRead(n.id)}
                          className="rounded-lg px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-white/10 cursor-pointer"
                        >
                          تحديد كمقروء
                        </button>
                      )}

                      {n.type === 'channel_access_request' &&
                        n.serverId &&
                        n.channelId &&
                        n.requestId &&
                        onRespondChannelAccessRequest && (
                          <>
                            <button
                              type="button"
                              disabled={joiningId === n.id}
                              onClick={async () => {
                                setJoiningId(n.id);
                                try {
                                  await onRespondChannelAccessRequest(n, true);
                                } finally {
                                  setJoiningId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#38E8C6] px-3 py-1.5 text-[11px] font-bold text-[#111018] hover:brightness-105 disabled:opacity-50 cursor-pointer"
                            >
                              <span>{joiningId === n.id ? 'جارٍ...' : 'موافقة'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={joiningId === n.id}
                              onClick={async () => {
                                setJoiningId(n.id);
                                try {
                                  await onRespondChannelAccessRequest(n, false);
                                } finally {
                                  setJoiningId(null);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
                            >
                              <span>رفض</span>
                            </button>
                          </>
                        )}

                      {n.type === 'server_invite' && n.inviteCode && (
                        <button
                          type="button"
                          disabled={joiningId === n.id}
                          onClick={async () => {
                            setJoiningId(n.id);
                            try {
                              await onAcceptServerInvite(n);
                              onClose();
                            } finally {
                              setJoiningId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-3 py-1.5 text-[11px] font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>{joiningId === n.id ? 'جارٍ الانضمام...' : 'قبول والانضمام'}</span>
                        </button>
                      )}

                      {n.type === 'friend_request' && (
                        <button
                          type="button"
                          onClick={() => {
                            onMarkRead(n.id);
                            onOpenFriendRequests();
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-3 py-1.5 text-[11px] font-bold text-white hover:brightness-110 cursor-pointer"
                        >
                          <Users className="h-3.5 w-3.5" />
                          <span>عرض طلبات الصداقة</span>
                        </button>
                      )}

                      {n.type === 'call_invite' && n.callId && (
                        liveCallIds && !liveCallIds.has(n.callId) ? (
                          <span className="inline-flex items-center gap-1 rounded-xl bg-[#222030] px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                            <PhoneMissed className="h-3 w-3" />
                            <span>انتهت المكالمة</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={joiningId === n.id}
                            onClick={async () => {
                              setJoiningId(n.id);
                              try {
                                await onAcceptCallInvite(n);
                                onClose();
                              } finally {
                                setJoiningId(null);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#38E8C6] px-3 py-1.5 text-[11px] font-bold text-[#111018] hover:brightness-105 disabled:opacity-50 cursor-pointer"
                          >
                            <Phone className="h-3.5 w-3.5" />
                            <span>{joiningId === n.id ? 'جارٍ الاتصال...' : 'انضمام للمكالمة'}</span>
                          </button>
                        )
                      )}

                      {n.type === 'missed_call' && onCallBackFromMissed && (
                        <button
                          type="button"
                          disabled={joiningId === n.id}
                          onClick={async () => {
                            setJoiningId(n.id);
                            try {
                              await onCallBackFromMissed(n);
                              onClose();
                            } finally {
                              setJoiningId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-3 py-1.5 text-[11px] font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>معاودة الاتصال</span>
                        </button>
                      )}

                      {n.type === 'dm_message' && n.dmId && (
                        <button
                          type="button"
                          onClick={() => {
                            onMarkRead(n.id);
                            onOpenDm(n.dmId!, n.fromUid);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-3 py-1.5 text-[11px] font-bold text-white hover:brightness-110 cursor-pointer"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>فتح المحادثة</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-6">
              {/* Browser Notifications */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#161420] p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-white">تنبيهات المتصفح الفورية</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {browserPermission === 'unsupported'
                        ? 'هذا المتصفح لا يدعم إشعارات سطح المكتب.'
                        : browserPermission === 'denied'
                        ? 'تم حظر الإشعارات من إعدادات المتصفح.'
                        : browserPermission === 'granted'
                        ? 'إذن المتصفح ممنوح ويمكنك التبديل في أي وقت.'
                        : 'اسمح للمتصفح بإظهار تنبيه عند وصول التحديثات.'}
                    </p>
                  </div>
                  {browserPermission === 'granted' ? (
                    <button
                      type="button"
                      onClick={() => toggleSettingKey('enableBrowserNotifications')}
                      className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                        settings.enableBrowserNotifications
                          ? 'bg-[#38E8C6] text-[#111018] hover:brightness-105'
                          : 'border border-white/10 bg-[#222030] text-slate-200 hover:bg-[#29273A]'
                      }`}
                    >
                      {settings.enableBrowserNotifications ? 'مفعّلة' : 'تفعيل'}
                    </button>
                  ) : browserPermission !== 'unsupported' ? (
                    <button
                      type="button"
                      onClick={onRequestBrowserPermission}
                      className="rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-3.5 py-2 text-xs font-bold text-white hover:brightness-110 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      طلب الإذن وتفعيل
                    </button>
                  ) : null}
                </div>
              </div>

              {/* Category Toggles */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-400">
                  أنواع الإشعارات المستلمة
                </h3>
                {(
                  [
                    ['enableServerMessages', 'رسائل قنوات السيرفرات'],
                    ['enableDirectMessages', 'الرسائل الخاصة من الأصدقاء'],
                    ['enableFriendRequests', 'طلبات الصداقة الجديدة'],
                    ['enableServerInvites', 'دعوات الانضمام للسيرفرات'],
                  ] as const
                ).map(([key, label]) => {
                  const active = settings[key];
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#161420] px-3.5 py-2.5"
                    >
                      <span className="text-xs font-semibold text-slate-200">{label}</span>
                      <button
                        type="button"
                        onClick={() => toggleSettingKey(key)}
                        className={`rounded-lg px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#7B61FF] text-white'
                            : 'bg-[#222030] text-slate-400 hover:text-white'
                        }`}
                      >
                        {active ? 'مفعّل' : 'مكتوم'}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Mute specific servers */}
              {memberships.filter((m) => !m.kicked).length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-400">
                    كتم إشعارات سيرفرات محددة
                  </h3>
                  <div className="space-y-1.5">
                    {memberships
                      .filter((m) => !m.kicked)
                      .map((m) => {
                        const isMuted = settings.mutedServerIds.includes(m.serverId);
                        return (
                          <div
                            key={m.serverId}
                            className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#161420] px-3.5 py-2"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                style={{ backgroundColor: m.serverIconColor }}
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white"
                              >
                                {m.serverName.charAt(0)}
                              </span>
                              <span className="text-xs font-semibold text-white truncate">{m.serverName}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleMutedId('mutedServerIds', m.serverId)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                                isMuted
                                  ? 'bg-amber-500/15 text-amber-300'
                                  : 'bg-[#222030] text-slate-300 hover:bg-[#29273A]'
                              }`}
                            >
                              {isMuted && <BellOff className="h-3 w-3" />}
                              <span>{isMuted ? 'مكتوم' : 'نشط'}</span>
                            </button>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Mute specific DM friends */}
              {friends.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-400">
                    كتم محادثات أصدقاء محددين
                  </h3>
                  <div className="space-y-1.5">
                    {friends.map((f) => {
                      const isMuted = settings.mutedDmIds.includes(f.dmId);
                      return (
                        <div
                          key={f.uid}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#161420] px-3.5 py-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar src={f.photoURL} name={f.displayName} size="sm" className="!h-6 !w-6" />
                            <span className="text-xs font-semibold text-white truncate">{f.displayName}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleMutedId('mutedDmIds', f.dmId)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                              isMuted
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-[#222030] text-slate-300 hover:bg-[#29273A]'
                            }`}
                          >
                            {isMuted && <BellOff className="h-3 w-3" />}
                            <span>{isMuted ? 'مكتوم' : 'نشط'}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
