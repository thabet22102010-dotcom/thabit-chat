import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { FIXED_APP_NAME } from '../types/chat';

interface PWAInstallButtonProps {
  compact?: boolean;
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="تثبيت التطبيق على جهازك"
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] px-3.5 py-2 text-xs font-bold text-white shadow-[0_6px_18px_rgba(94,92,230,0.28)] hover:brightness-110 transition-all whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer ${className}`}
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>{compact ? 'تثبيت' : 'تثبيت التطبيق'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="تثبيت التطبيق على iPhone"
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#222030] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-[#29273A] transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer ${className}`}
        >
          <Download className="h-4 w-4 shrink-0 text-[#8B68FF]" />
          <span>{compact ? 'تثبيت' : 'تثبيت على iOS'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-sm rounded-2xl border border-white/[0.08] bg-[#1B1928] p-6 text-slate-100 shadow-2xl">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-base font-bold text-white">تثبيت {FIXED_APP_NAME} على هاتفك</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="space-y-3 text-sm text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-[#B3A4FF] tabular-nums">1.</span>
                  <span>
                    اضغط على زر المشاركة <Share className="inline h-4 w-4 text-[#8B68FF] mx-1" /> في أسفل متصفح Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-[#B3A4FF] tabular-nums">2.</span>
                  <span>مرر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية</strong> (Add to Home Screen).</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-bold text-[#B3A4FF] tabular-nums">3.</span>
                  <span>اضغط <strong>إضافة</strong> ليظهر التطبيق على شاشة هاتفك كتطبيق مستقل.</span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full rounded-xl bg-gradient-to-r from-[#4B79FF] to-[#7B61FF] py-2.5 text-sm font-bold text-white shadow-lg shadow-[#6A55FF]/20 hover:brightness-110 transition-all cursor-pointer"
              >
                فهمت
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
