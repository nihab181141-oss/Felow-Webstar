import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Loader2, Send, AlertCircle } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  getWebPushStatus,
  sendTestWebPush,
  WebPushStatus
} from '../../utils/webPush';
import { PWAInstallButton } from './PWAInstallButton';

export const PushNotificationCard: React.FC = () => {
  const {
    currentUser,
    isAuthenticated,
    language,
    isPushEnabled,
    isPushBusy,
    requestBrowserNotifications,
    disableBrowserNotifications,
    refreshPushStatus,
    showToast
  } = useApp();
  const isBn = language === 'bn';

  const [status, setStatus] = useState<WebPushStatus | null>(null);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const syncLocalStatus = useCallback(async () => {
    const next = await getWebPushStatus(currentUser?.id);
    setStatus(next);
  }, [currentUser?.id]);

  useEffect(() => {
    void syncLocalStatus();
  }, [syncLocalStatus, isPushEnabled]);

  const isOn = Boolean(isPushEnabled && status?.isSubscribed);
  const isBlocked = status?.permission === 'denied';
  const isUnsupported = status !== null && !status.supported;
  const busy = isPushBusy || testing;

  const handleToggle = async () => {
    if (busy) return;
    setFeedback(null);

    if (!isAuthenticated || !currentUser?.id) {
      const msg = isBn
        ? 'নোটিফিকেশন চালু করতে অনুগ্রহ করে প্রথমে Google দিয়ে সাইন ইন করুন।'
        : 'Please sign in first to manage notifications.';
      setFeedback({ type: 'error', text: msg });
      showToast(msg, 'info');
      return;
    }

    if (isOn) {
      await disableBrowserNotifications();
      await syncLocalStatus();
      setFeedback({
        type: 'success',
        text: isBn ? 'নোটিফিকেশন বন্ধ করা হয়েছে।' : 'Notifications turned off'
      });
    } else {
      await requestBrowserNotifications();
      await refreshPushStatus();
      const next = await getWebPushStatus(currentUser.id);
      setStatus(next);
      if (next.isSubscribed) {
        setFeedback({
          type: 'success',
          text: isBn ? 'নোটিফিকেশন চালু হয়েছে।' : 'Notifications turned on'
        });
      } else if (next.permission === 'denied') {
        setFeedback({
          type: 'error',
          text: isBn
            ? 'ব্রাউজার থেকে পারমিশন ব্লক করা আছে। অনুগ্রহ করে ব্রাউজার সেটিংস থেকে Notifications Allow করুন।'
            : 'Permission blocked, please allow notifications from your browser settings.'
        });
      } else if (!next.supported) {
        setFeedback({
          type: 'error',
          text: next.unsupportedReason || 'Notifications are not supported on this browser tab.'
        });
      }
    }
  };

  const handleTestPush = async () => {
    if (busy) return;
    setTesting(true);
    setFeedback(null);
    try {
      const result = await sendTestWebPush(
        'FeLoW WebStaR',
        isBn
          ? 'অভিনন্দন! আপনার ডিভাইসে নোটিফিকেশন সঠিকভাবে কাজ করছে।'
          : 'Notifications are turned on and working on this device.',
        '/dashboard',
        currentUser?.id
      );
      setFeedback({ type: result.ok ? 'success' : 'error', text: result.message });
      showToast(result.message, result.ok ? 'success' : 'error');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="ivory-card p-5 sm:p-6 space-y-3.5 text-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-full bg-[#FFF6F3] border border-[#F5E4DF] flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4 text-[#EB624B]" />
          </span>
          <div>
            <h2 className="font-display text-base font-extrabold text-[#18181B]">
              {isBn ? 'অ্যাপ ও পুশ নোটিফিকেশন' : 'App & Push Notifications'}
            </h2>
            <p className="text-[11px] text-[#6B6B6B]">
              {isBn
                ? 'নতুন টিউশন, আবেদন ও ইনভাইটেশনের তাৎক্ষণিক অ্যালার্ট পান'
                : 'Get instant alerts for tuition posts, proposals & invitations'}
            </p>
          </div>
        </div>

        <PWAInstallButton variant="pill" />
      </div>

      {status === null ? (
        <div className="p-3 rounded-2xl bg-[#F8F6F5] border border-[#EFEAE7] text-[#6B6B6B] flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          <span>{isBn ? 'অ্যালার্ট স্ট্যাটাস যাচাই হচ্ছে...' : 'Checking device notification status...'}</span>
        </div>
      ) : isUnsupported ? (
        <div className="p-3.5 rounded-2xl bg-[#F8F6F5] border border-[#EFEAE7] text-[#52525B] leading-relaxed">
          {status.unsupportedReason ||
            (isBn
              ? 'এই ব্রাউজারে নোটিফিকেশন সমর্থিত নয়। iPhone/iPad-এ Safari Share → Add to Home Screen দিয়ে অ্যাপটি ইনস্টল করুন।'
              : 'Notifications are not supported in this browser tab. On iPhone/iPad, install FeLoW WebStaR to your Home Screen first via Safari Share → Add to Home Screen.')}
        </div>
      ) : isBlocked ? (
        <div className="p-3.5 rounded-2xl bg-[#FFEBE6] border border-[#FAD5CB] text-[#9A3412] flex items-start gap-2 leading-relaxed">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {isBn
              ? 'পারমিশন ব্লক করা আছে। অনুগ্রহ করে ব্রাউজারের সাইট সেটিংস (Lock আইকন) থেকে Notifications অনুমোদন করুন এবং রিলোড দিন।'
              : 'Permission blocked, please allow notifications from your browser settings (site lock icon → Notifications → Allow), then reload.'}
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Persistent ON / OFF Toggle Row */}
          <div className="p-3.5 rounded-2xl bg-[#F8F6F5] border border-[#EFEAE7] flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-bold text-[#18181B] flex items-center gap-1.5">
                {isOn && <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />}
                <span>
                  {isOn
                    ? isBn
                      ? 'নোটিফিকেশন চালু আছে (ON)'
                      : 'Notifications ON'
                    : isBn
                      ? 'নোটিফিকেশন বন্ধ আছে (OFF)'
                      : 'Notifications OFF'}
                </span>
              </div>
              <div className="text-[11px] text-[#6B6B6B] mt-0.5 leading-relaxed">
                {isOn
                  ? status.mode === 'push'
                    ? isBn
                      ? 'ব্যাকগ্রাউন্ড ও লাইভ অ্যালার্ট এই ডিভাইসে সক্রিয় রয়েছে।'
                      : 'Live & background alerts are active on this device.'
                    : isBn
                      ? 'এই ডিভাইসে তাৎক্ষণিক ব্রাউজার ও ইন-অ্যাপ অ্যালার্ট চালু রয়েছে।'
                      : 'Instant browser & in-app alerts are active on this device.'
                  : isBn
                    ? 'টিউশন ও প্রোপোজাল অ্যালার্ট পেতে সুইচটি ON করুন।'
                    : 'Toggle ON to receive tuition & invitation alerts.'}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isOn}
              aria-label={isOn ? 'Turn off notifications' : 'Turn on notifications'}
              disabled={busy}
              onClick={handleToggle}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EB624B] ${
                isOn ? 'bg-[#15803D]' : 'bg-[#D6D0CC]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  isOn ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {isOn && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTestPush}
                disabled={busy}
                className="h-9 px-4 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {testing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Send className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{isBn ? 'টেস্ট অ্যালার্ট পাঠান' : 'Send Test Alert'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-[11px] font-medium leading-relaxed ${
            feedback.type === 'success'
              ? 'bg-[#E8F8EE]/80 border-[#C6EBD5] text-[#15803D]'
              : 'bg-[#FFF6F3] border-[#F5E4DF] text-[#9A3412]'
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
};
