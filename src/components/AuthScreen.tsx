import React from 'react';
import { Hash, Lock, MessageSquare, Moon, Sun, UserPlus } from 'lucide-react';
import { FIXED_APP_NAME } from '../types/chat';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  onSignIn: () => void;
  signingIn: boolean;
  error: string | null;
  pendingInviteCode: string | null;
  pendingProfileId?: string | null;
  isDark: boolean;
  onToggleTheme: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onSignIn,
  signingIn,
  error,
  pendingInviteCode,
  pendingProfileId,
  isDark,
  onToggleTheme,
}) => {
  return (
    <div className="relative min-h-screen flex flex-col bg-[#12111A] text-slate-100 overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden opacity-[0.09]"
      >
        <img
          src="/app-icon.png?v=2"
          alt=""
          className="h-[min(78vw,480px)] w-[min(78vw,480px)] rounded-3xl object-contain select-none"
        />
      </div>
      <header className="relative z-10 flex items-center justify-between gap-4 px-6 py-4 bg-[#161420]/90 backdrop-blur-md border-b border-white/[0.06]">
        <div className="flex items-center gap-3 shrink-0">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#6B7BFF] to-[#A855F7] p-[2px] shadow-[0_6px_18px_rgba(123,97,255,0.35)] overflow-hidden shrink-0">
            <img
              src="/app-icon.png?v=2"
              alt={`شعار ${FIXED_APP_NAME}`}
              className="h-full w-full rounded-[10px] object-cover"
            />
          </div>
          <span className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap">
            {FIXED_APP_NAME}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'تفعيل الوضع الفاتح' : 'تفعيل الوضع المظلم'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#222030] text-slate-300 hover:bg-[#29273A] hover:text-white transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <section className="lg:col-span-7 flex flex-col justify-center space-y-6">
            {pendingInviteCode && (
              <div className="rounded-2xl border border-[#7B61FF]/35 bg-[#7B61FF]/15 px-4 py-3 text-sm text-[#B3A4FF]">
                لديك رابط دعوة للانضمام إلى سيرفر (<span className="font-mono text-white">{pendingInviteCode}</span>). سجّل الدخول للمتابعة والانضمام مباشرة.
              </div>
            )}

            {pendingProfileId && (
              <div className="rounded-2xl border border-[#38E8C6]/35 bg-[#38E8C6]/15 px-4 py-3 text-sm text-[#38E8C6]">
                تم فتح رابط ملف شخصي (<span className="font-mono text-white" dir="ltr">{pendingProfileId}</span>). سجّل الدخول لعرض الملف الشخصي وإرسال طلب الصداقة.
              </div>
            )}

            <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-balance text-white">
              مساحتك العربية للدردشة الفورية وإدارة السيرفرات
            </h1>

            <p className="text-base text-slate-400 leading-relaxed max-w-xl">
              أنشئ سيرفرك الخاص خلال ثوانٍ، نظّم النقاشات في قنوات نصية، ادعُ أصدقاءك برابط مباشر، وتواصل برسائل لحظية محمية بقواعد أمان صارمة.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="rounded-2xl border border-white/[0.06] bg-[#1B1928] p-4 hover:bg-[#1D1B2A] transition-colors">
                <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[#7B61FF]/15 text-[#B3A4FF]">
                  <Hash className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-bold text-white mb-1">سيرفرات وقنوات منظمة</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  أنشئ قنوات نصية متعددة لكل موضوع مع مزامنة فورية للرسائل.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-[#1B1928] p-4 hover:bg-[#1D1B2A] transition-colors">
                <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[#38E8C6]/15 text-[#38E8C6]">
                  <UserPlus className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-bold text-white mb-1">دعوة الأصدقاء برابط</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  شارك رابط دعوة خاص ليتمكن أصدقاؤك من الانضمام بضغطة واحدة.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-[#1B1928] p-4 hover:bg-[#1D1B2A] transition-colors">
                <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[#7B61FF]/15 text-[#B3A4FF]">
                  <MessageSquare className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-bold text-white mb-1">صلاحيات كاملة للمالك</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  يتحكم صاحب السيرفر بحذف الرسائل وطرد الأعضاء وإدارة القنوات.
                </p>
              </div>

              <div className="rounded-2xl border border-white/[0.06] bg-[#1B1928] p-4 hover:bg-[#1D1B2A] transition-colors">
                <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-xl bg-[#38E8C6]/15 text-[#38E8C6]">
                  <Lock className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-bold text-white mb-1">خصوصية معزولة لكل سيرفر</h2>
                <p className="text-xs text-slate-400 leading-relaxed">
                  قواعد أمان Firestore تمنع قراءة أي رسالة لغير أعضاء السيرفر.
                </p>
              </div>
            </div>
          </section>

          <section className="lg:col-span-5 flex flex-col justify-center rounded-2xl border border-white/[0.08] bg-[#1B1928] p-8 shadow-2xl">
            <div className="mb-6">
              <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-[#6B7BFF] to-[#A855F7] p-[2px] shadow-[0_8px_24px_rgba(123,97,255,0.35)] overflow-hidden mb-4">
                <img
                  src="/app-icon.png?v=2"
                  alt={`شعار ${FIXED_APP_NAME}`}
                  className="h-full w-full rounded-[14px] object-cover"
                />
              </div>
              <h2 className="font-display text-2xl font-bold text-white mb-2">ابدأ المحادثة الآن</h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                سجّل الدخول بحساب Google للوصول إلى سيرفراتك أو إنشاء سيرفرك الأول.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-500/30 bg-red-500/15 px-4 py-3 text-xs font-medium text-red-300"
              >
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="w-full flex items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-5 py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(94,92,230,0.35)] hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed transition-all cursor-pointer min-h-[48px]"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FFFFFF"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                />
              </svg>
              <span>{signingIn ? 'جارٍ تسجيل الدخول...' : 'تسجيل الدخول بحساب Google'}</span>
            </button>

            <div className="mt-6 pt-6 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
              <span>واجهة عربية من اليمين لليسار</span>
              <span aria-hidden="true">·</span>
              <span>قابل للتثبيت على الهاتف</span>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
