import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { UploadProgressInfo } from '../../services/firebase';
import { DEFAULT_PLACEHOLDER_AVATAR, isPlaceholderAvatar } from '../../types';

interface AvatarUploadControlProps {
  currentPhotoUrl?: string;
  name?: string;
  onUpload: (file: File, onProgress?: (info: UploadProgressInfo) => void) => Promise<string>;
  onUploaded?: (url: string) => void;
  onUploadingChange?: (uploading: boolean) => void;
  required?: boolean;
  compact?: boolean;
  language?: 'en' | 'bn';
  title?: string;
  helperText?: string;
}

export const AvatarUploadControl: React.FC<AvatarUploadControlProps> = ({
  currentPhotoUrl,
  name,
  onUpload,
  onUploaded,
  onUploadingChange,
  required = false,
  compact = false,
  language = 'en',
  title,
  helperText
}) => {
  const isBn = language === 'bn';
  const [uploading, setUploading] = useState(false);
  const [progressInfo, setProgressInfo] = useState<UploadProgressInfo | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const lastFailedFileRef = useRef<File | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const clearPreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setLocalPreviewUrl(null);
  };

  const runUpload = async (file: File) => {
    setErrorMsg('');
    setUploading(true);
    onUploadingChange?.(true);
    setProgressInfo({
      progress: 5,
      bytesTransferred: 0,
      totalBytes: Math.max(1, file.size),
      stage: 'preparing'
    });

    try {
      const nextPreview = URL.createObjectURL(file);
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
      previewUrlRef.current = nextPreview;
      setLocalPreviewUrl(nextPreview);
    } catch {
      // Continue cleanly if browser restricts object URL previews
    }

    try {
      const uploadedUrl = await onUpload(file, (info) => {
        setProgressInfo(info);
      });
      lastFailedFileRef.current = null;
      onUploaded?.(uploadedUrl);
      clearPreview();
    } catch (err: any) {
      lastFailedFileRef.current = file;
      clearPreview();
      setErrorMsg(
        err?.message ||
          (isBn
            ? 'প্রোফাইল ছবি আপলোড করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Profile photo could not be uploaded. Please tap Retry or choose a JPG, PNG, or WebP photo.')
      );
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
      setProgressInfo(null);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await runUpload(file);
  };

  const handleRetry = () => {
    if (lastFailedFileRef.current && !uploading) {
      void runUpload(lastFailedFileRef.current);
    }
  };

  const displayUrl = localPreviewUrl || currentPhotoUrl || DEFAULT_PLACEHOLDER_AVATAR;
  const hasRealPhoto = Boolean(currentPhotoUrl && !isPlaceholderAvatar(currentPhotoUrl));

  const stageLabel = (() => {
    if (!progressInfo) return '';
    if (progressInfo.stage === 'preparing') {
      return isBn ? 'ছবি প্রস্তুত হচ্ছে...' : 'Preparing & optimizing photo...';
    }
    if (progressInfo.stage === 'saving') {
      return isBn ? 'প্রোফাইলে সেভ হচ্ছে...' : 'Saving to your profile...';
    }
    return isBn
      ? `আপলোড হচ্ছে ${progressInfo.progress}%...`
      : `Uploading ${progressInfo.progress}%...`;
  })();

  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      <div className="flex items-start gap-3.5 sm:gap-4">
        <div className="relative shrink-0">
          <img
            src={displayUrl}
            alt={name || 'Profile Photo'}
            referrerPolicy="no-referrer"
            className={`${
              compact ? 'w-16 h-16' : 'w-20 h-20'
            } rounded-full object-cover border-2 border-[#EFEAE7] bg-[#F6F4F3]`}
          />
          {uploading ? (
            <div className="w-6 h-6 bg-[#18181B] text-white rounded-full absolute bottom-0 right-0 flex items-center justify-center shadow-xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            </div>
          ) : (
            hasRealPhoto && (
              <CheckCircle2 className="w-5 h-5 text-[#15803D] bg-white rounded-full absolute bottom-0 right-0" />
            )
          )}
        </div>

        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="font-semibold text-[#18181B] text-xs">
            {title || (isBn ? 'প্রোফাইল ছবি' : 'Profile Photo')}
            {required && ' *'}{' '}
            {required && !hasRealPhoto && (
              <span className="text-rose-700 font-semibold">
                ({isBn ? 'আপলোড আবশ্যক' : 'Upload required'})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              className={`inline-flex items-center gap-1.5 ${
                compact ? 'h-9 px-3.5 text-xs' : 'h-10 px-4 text-xs'
              } rounded-full bg-[#DCEBFA] hover:bg-[#CBE0F7] text-[#18181B] font-semibold cursor-pointer transition-colors ${
                uploading ? 'opacity-65 pointer-events-none' : ''
              }`}
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
              ) : (
                <Camera className="w-4 h-4 shrink-0" />
              )}
              <span>
                {uploading
                  ? isBn
                    ? `আপলোড হচ্ছে ${progressInfo?.progress ?? 0}%`
                    : `Uploading ${progressInfo?.progress ?? 0}%`
                  : hasRealPhoto
                    ? isBn
                      ? 'ছবি পরিবর্তন করুন'
                      : 'Change Photo'
                    : isBn
                      ? 'ছবি আপলোড করুন'
                      : 'Upload Photo'}
              </span>
              <input
                type="file"
                accept="image/*,.jpg,.jpeg,.png,.webp,.heic,.heif"
                disabled={uploading}
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {hasRealPhoto && !uploading && !errorMsg && (
              <span className="text-[11px] font-semibold text-[#15803D]">
                {isBn ? 'অ্যাকাউন্টে সংরক্ষিত' : 'Saved to your account'}
              </span>
            )}
          </div>

          {uploading && progressInfo && (
            <div className="space-y-1 pt-0.5 max-w-sm">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#18181B]">
                <span>{stageLabel}</span>
                <span className="font-mono tabular-nums">{progressInfo.progress}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#EAE4E1] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#EB624B] transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(6, progressInfo.progress))}%` }}
                />
              </div>
            </div>
          )}

          <p className="text-[11px] text-[#6B6B6B]">
            {helperText ||
              (isBn
                ? 'মোবাইল ক্যামেরার ছবি, JPG, PNG বা WebP সমর্থিত (আপলোডের আগে স্বয়ংক্রিয়ভাবে অপ্টিমাইজ হয়)।'
                : 'Supports mobile camera photos, JPG, PNG, and WebP (auto-optimized before multipart upload).')}
          </p>

          {errorMsg && (
            <div
              role="alert"
              className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex flex-wrap items-start justify-between gap-2"
            >
              <div className="flex items-start gap-1.5 min-w-0 flex-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span className="break-words">{errorMsg}</span>
              </div>
              {lastFailedFileRef.current && (
                <button
                  type="button"
                  onClick={handleRetry}
                  className="h-7 px-3 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{isBn ? 'আবার চেষ্টা' : 'Retry Upload'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
