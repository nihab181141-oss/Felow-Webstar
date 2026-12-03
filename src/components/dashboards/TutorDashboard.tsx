import React, { useState, useEffect, useRef } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  BookOpen,
  Edit3,
  Eye,
  Loader2,
  MessageCircle,
  RefreshCw,
  Upload,
  CheckCircle2,
  Globe,
  Search,
  ShieldCheck,
  Share2,
  Award,
  Plus,
  PauseCircle,
  PlayCircle,
  Trash2,
  MapPin
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { TuitionPostCard } from '../shared/TuitionPostCard';
import { DeleteAccountSection } from '../shared/DeleteAccountSection';
import { ShareModal } from '../shared/ShareModal';
import { PushNotificationCard } from '../shared/PushNotificationCard';
import { AvatarUploadControl } from '../shared/AvatarUploadControl';
import { TutorAnalyticsCard } from './TutorAnalyticsCard';
import { buildWhatsAppUrl } from '../../utils/contactLinks';
import { buildTutorSharePayload } from '../../utils/shareLinks';
import { computeTutorMilestones } from '../../utils/tutorBadges';
import { DEFAULT_PLACEHOLDER_AVATAR } from '../../types';
import { UploadProgressInfo, extractFriendlyErrorMessage } from '../../services/firebase';

export const TutorDashboard: React.FC = () => {
  const {
    currentUser,
    myTutorProfile,
    tutorOfferPosts,
    applications,
    invitations,
    tutorProfileViews,
    tuitionPosts,
    savedTuitionIds,
    verificationQueue,
    openCreateTuitionModal,
    openEditTutorOfferModal,
    updateTutorOfferPostStatus,
    deleteTutorOfferPost,
    withdrawApplication,
    respondToInvitation,
    setActiveView,
    viewTutorDetail,
    uploadTutorDoc,
    uploadTutorAvatar,
    submitNewVerificationDoc,
    getTuitionPrivateContact,
    isAuthenticated,
    setIsUserManualOpen,
    setIsTutorSearchOpen,
    showToast,
    language,
    setLanguage
  } = useApp();

  const isBn = language === 'bn';
  const [activeTab, setActiveTab] = useState<'offers' | 'applications' | 'invitations' | 'saved' | 'settings'>('applications');
  const [confirmDeleteOfferId, setConfirmDeleteOfferId] = useState<string | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docProgress, setDocProgress] = useState<UploadProgressInfo | null>(null);
  const [docError, setDocError] = useState('');
  const lastFailedDocRef = useRef<{
    file: File;
    type: 'identity' | 'institution' | 'qualification';
    source: 'saved' | 'settings';
  } | null>(null);
  const [reqVerifyType, setReqVerifyType] = useState<'institution' | 'identity' | 'qualification'>('institution');
  const [reqVerifyFile, setReqVerifyFile] = useState<File | null>(null);
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [guardianContacts, setGuardianContacts] = useState<Record<string, string>>({});
  const [isShareOpen, setIsShareOpen] = useState(false);

  const milestones = myTutorProfile ? computeTutorMilestones(myTutorProfile) : null;
  const isGoldVerified = Boolean(milestones?.isGoldVerified);

  const myApps = applications.filter(
    a => a.tutorId === currentUser.id || a.tutorId === currentUser.tutorProfileId
  );
  const myOffers = tutorOfferPosts.filter(
    o => o.tutorId === currentUser.id || o.tutorId === currentUser.tutorProfileId
  );
  const myInvites = invitations.filter(
    i => i.tutorId === currentUser.id || i.tutorId === currentUser.tutorProfileId
  );
  const savedTuitions = tuitionPosts.filter(p => savedTuitionIds.includes(p.id));
  const myVerificationItems = verificationQueue.filter(
    v => v.tutorId === currentUser.id || v.tutorId === myTutorProfile?.id
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    const unlockedMissing = myApps.filter(
      a =>
        (a.status === 'shortlisted' || a.status === 'invited' || a.status === 'accepted') &&
        !a.guardianWhatsApp &&
        !guardianContacts[a.tuitionPostId]
    );
    if (unlockedMissing.length === 0) return;

    Promise.all(
      unlockedMissing.map(async a => {
        const priv = await getTuitionPrivateContact(a.tuitionPostId);
        return priv?.whatsappNumber ? [a.tuitionPostId, priv.whatsappNumber] as const : null;
      })
    ).then(results => {
      if (!active) return;
      const next: Record<string, string> = {};
      results.forEach(entry => {
        if (entry) next[entry[0]] = entry[1];
      });
      if (Object.keys(next).length > 0) {
        setGuardianContacts(prev => ({ ...prev, ...next }));
      }
    });

    return () => {
      active = false;
    };
  }, [myApps, isAuthenticated, getTuitionPrivateContact, guardianContacts]);

  const runVerificationDocSubmission = async (
    file: File,
    type: 'identity' | 'institution' | 'qualification',
    source: 'saved' | 'settings'
  ) => {
    setDocError('');
    setDocProgress({
      progress: 5,
      bytesTransferred: 0,
      totalBytes: Math.max(1, file.size),
      stage: 'preparing'
    });
    if (source === 'saved') {
      setUploadingDoc(true);
    } else {
      setSubmittingRequest(true);
    }

    try {
      const url = await uploadTutorDoc(file, (info) => {
        setDocProgress(info);
      });
      if (!url) return;
      setDocProgress({
        progress: 96,
        bytesTransferred: file.size,
        totalBytes: file.size,
        stage: 'saving'
      });
      await submitNewVerificationDoc(
        myTutorProfile?.id || currentUser.id,
        type,
        file.name,
        url
      );
      lastFailedDocRef.current = null;
      if (source === 'settings') {
        setReqVerifyFile(null);
      }
    } catch (err: any) {
      lastFailedDocRef.current = { file, type, source };
      setDocError(
        extractFriendlyErrorMessage(
          err,
          isBn
            ? 'ডকুমেন্ট আপলোড করা যায়নি। আবার চেষ্টা করুন।'
            : 'Document could not be uploaded. Please tap Retry.'
        )
      );
    } finally {
      setDocProgress(null);
      setUploadingDoc(false);
      setSubmittingRequest(false);
    }
  };

  const handleDocUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'identity' | 'institution' | 'qualification'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await runVerificationDocSubmission(file, type, 'saved');
  };

  const handleSettingsVerificationRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqVerifyFile) {
      showToast(
        isBn
          ? 'দয়া করে আপনার পরিচয়পত্র বা স্টুডেন্ট আইডি ফাইল সংযুক্ত করুন।'
          : 'Please attach your ID card or certificate file before requesting verification.',
        'info'
      );
      return;
    }
    await runVerificationDocSubmission(reqVerifyFile, reqVerifyType, 'settings');
  };

  return (
    <div className="min-h-screen bg-[#FCFBFA] pb-12 text-left animate-fade-up">
      {/* Tutor Profile Manager Header */}
      <div className="bg-white border-b border-[#EFEAE7]">
        <div className="max-w-4xl mx-auto">
          <div className="h-28 sm:h-36 bg-gradient-to-r from-[#FFF5F2] via-[#F2EEFF] to-[#E2F0FF] border-b border-[#EFEAE7] sm:rounded-b-[28px]" />

          <div className="px-4 sm:px-6 pb-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-12 sm:-mt-14">
              <div className="flex items-end gap-4 min-w-0">
                <img
                  src={myTutorProfile?.profilePhotoURL || myTutorProfile?.avatar || currentUser.avatar || DEFAULT_PLACEHOLDER_AVATAR}
                  alt={currentUser.name}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-4 border-white shadow-sm bg-white shrink-0"
                />
                <div className="pb-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#18181B] leading-snug break-words text-balance">
                      {myTutorProfile?.name || currentUser.name}
                    </h1>
                    {isGoldVerified && (
                      <span
                        title={isBn ? 'ভেরিফাইড টিউটর (গোল্ড ব্যাজ)' : 'Verified Tutor'}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] text-xs font-extrabold shrink-0"
                      >
                        <BadgeCheck className="w-4 h-4 text-[#D97706] fill-[#FDE68A] shrink-0" aria-hidden="true" />
                        <span>{isBn ? 'ভেরিফাইড' : 'Verified'}</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-[#6B6B6B] break-words mt-0.5">
                    {myTutorProfile?.university || 'Tutor Profile'}
                    {myTutorProfile?.department ? ` · ${myTutorProfile.department}` : ''}
                    {' · '}
                    {myTutorProfile?.isPublished ? 'Public Profile Live' : 'Draft Profile'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openCreateTuitionModal}
                  className="h-10 px-4 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap shrink-0 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>{isBn ? 'টিউশন পোস্ট (পড়াতে চাই)' : 'Post Tuition'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTutorSearchOpen(true)}
                  className="h-10 px-4 rounded-full bg-[#DCEBFA]/85 hover:bg-[#DCEBFA] border border-[#C6DDF5] text-[#18181B] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
                >
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  <span>{isBn ? 'টিউটর খুঁজুন' : 'Find Tutors'}</span>
                </button>
                {myTutorProfile && (
                  <>
                    <button
                      type="button"
                      onClick={() => viewTutorDetail(myTutorProfile)}
                      className="h-10 px-4 rounded-full bg-[#FFF6F3] hover:bg-[#FFEBE6] border border-[#F5E4DF] text-[#18181B] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0 text-[#EB624B]" />
                      <span>View My Profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsShareOpen(true)}
                      className="h-10 px-4 rounded-full bg-[#EFEAFF] hover:bg-[#E1D8FF] border border-[#E1D8FF] text-[#18181B] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
                    >
                      <Share2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{isBn ? 'শেয়ার করুন' : 'Share Profile'}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setActiveView('tutor-onboarding')}
                  className="h-10 px-4 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Edit3 className="w-3.5 h-3.5 shrink-0" />
                  <span>Edit Profile</span>
                </button>
              </div>
            </div>

            {/* Interactive 4-Card Bento Overview Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 mt-5">
              <button
                type="button"
                onClick={() => setActiveTab('offers')}
                className={`p-3 sm:p-4 rounded-[20px] border text-left cursor-pointer transition-all duration-150 ${
                  activeTab === 'offers'
                    ? 'bg-[#DCEBFA] border-[#4D8AF0]/60 shadow-xs'
                    : 'bg-[#DCEBFA]/65 border-[#C6DDF5] hover:bg-[#DCEBFA]'
                }`}
              >
                <div className="text-[11px] font-medium text-[#52525B] truncate">
                  {isBn ? 'Post Tuition অফার' : 'Post Tuition'}
                </div>
                <div className="font-display text-lg sm:text-2xl font-extrabold text-[#18181B] font-mono tabular-nums mt-0.5">
                  {myOffers.length}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('applications')}
                className={`p-3 sm:p-4 rounded-[20px] border text-left cursor-pointer transition-all duration-150 ${
                  activeTab === 'applications'
                    ? 'bg-[#FFF6F3] border-[#EB624B]/60 shadow-xs'
                    : 'bg-[#FFF6F3]/65 border-[#F5E4DF] hover:bg-[#FFF6F3]'
                }`}
              >
                <div className="text-[11px] font-medium text-[#52525B] truncate">
                  {isBn ? 'আবেদনসমূহ' : 'Applications'}
                </div>
                <div className="font-display text-lg sm:text-2xl font-extrabold text-[#18181B] font-mono tabular-nums mt-0.5">
                  {myApps.length}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('invitations')}
                className={`p-3 sm:p-4 rounded-[20px] border text-left cursor-pointer transition-all duration-150 ${
                  activeTab === 'invitations'
                    ? 'bg-[#EFEAFF] border-[#7C5DFA]/50 shadow-xs'
                    : 'bg-[#EFEAFF]/65 border-[#E1D8FF] hover:bg-[#EFEAFF]'
                }`}
              >
                <div className="text-[11px] font-medium text-[#52525B] truncate">
                  {isBn ? 'টিউশন আমন্ত্রণ' : 'Invitations'}
                </div>
                <div className="font-display text-lg sm:text-2xl font-extrabold text-[#18181B] font-mono tabular-nums mt-0.5">
                  {myInvites.length}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('saved')}
                className={`p-3 sm:p-4 rounded-[20px] border text-left cursor-pointer transition-all duration-150 ${
                  activeTab === 'saved'
                    ? 'bg-[#FFF4D6] border-[#F5A04E]/70 shadow-xs'
                    : 'bg-[#FFF4D6]/65 border-[#F8E4AE] hover:bg-[#FFF4D6]'
                }`}
              >
                <div className="text-[11px] font-medium text-[#52525B] truncate">
                  {isBn ? 'সেভড ও যাচাই' : 'Saved & Verify'}
                </div>
                <div className="font-display text-lg sm:text-2xl font-extrabold text-[#18181B] font-mono tabular-nums mt-0.5">
                  {savedTuitions.length}
                </div>
              </button>
            </div>

            <div className="mt-4 inline-flex max-w-full items-center gap-1 p-1 rounded-full bg-[#F6F4F3] border border-[#EAE4E1] overflow-x-auto no-scrollbar">
              {[
                { id: 'applications', label: isBn ? `আমার আবেদন (${myApps.length})` : `My Applications (${myApps.length})` },
                { id: 'offers', label: isBn ? `Post Tuition (${myOffers.length})` : `Post Tuition (${myOffers.length})` },
                { id: 'invitations', label: isBn ? `আমন্ত্রণ (${myInvites.length})` : `Invitations (${myInvites.length})` },
                { id: 'saved', label: isBn ? `সেভড ও ভেরিফিকেশন (${savedTuitions.length})` : `Saved & Verification (${savedTuitions.length})` },
                { id: 'settings', label: isBn ? 'অ্যাকাউন্ট সেটিংস' : 'Account Settings' }
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`h-9 px-4 text-xs sm:text-sm rounded-full whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                    activeTab === tab.id
                      ? 'bg-[#18181B] text-white font-bold shadow-xs'
                      : 'text-[#52525B] font-semibold hover:text-[#18181B] hover:bg-white/70'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-6 space-y-4">
        <TutorAnalyticsCard
          profileViews={tutorProfileViews}
          invitations={myInvites}
          language={language}
          onViewInquiries={() => setActiveTab('invitations')}
        />

        {activeTab === 'offers' && (
          <div className="space-y-4">
            <div className="ivory-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base sm:text-lg font-extrabold text-[#18181B]">
                  {isBn ? 'আপনার Post Tuition অফারসমূহ' : 'Your Post Tuition Offers'}
                </h2>
                <p className="text-xs text-[#6B6B6B] mt-0.5">
                  {isBn
                    ? 'আপনি যে বিষয়, শ্রেণি ও এলাকায় পড়াতে চান তা প্রকাশ করুন—শিক্ষার্থী ও অভিভাবকরা সরাসরি যোগাযোগ করবে।'
                    : 'Share the subjects, classes, and areas you teach so students and guardians can invite you directly.'}
                </p>
              </div>
              <button
                type="button"
                onClick={openCreateTuitionModal}
                className="h-10 px-5 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>{isBn ? 'নতুন Post Tuition তৈরি করুন' : 'Create New Post Tuition Offer'}</span>
              </button>
            </div>

            {myOffers.length === 0 ? (
              <div className="ivory-card p-8 sm:p-10 text-center space-y-3">
                <div className="font-display text-lg font-extrabold text-[#18181B]">
                  {isBn ? 'এখনো কোনো Post Tuition অফার নেই' : 'No Post Tuition offers published yet'}
                </div>
                <p className="text-sm text-[#6B6B6B] max-w-md mx-auto">
                  {isBn
                    ? 'আপনি কী পড়াতে চান তা জানিয়ে প্রথম Post Tuition প্রকাশ করুন যাতে অভিভাবকরা আপনাকে খুঁজে পান।'
                    : 'Publish your first Post Tuition teaching offer showing your subjects, preferred areas, and monthly fee.'}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={openCreateTuitionModal}
                    className="h-10 px-6 bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs sm:text-sm font-bold rounded-full cursor-pointer transition-colors"
                  >
                    {isBn ? 'Post Tuition প্রকাশ করুন' : 'Create Post Tuition Offer'}
                  </button>
                </div>
              </div>
            ) : (
              myOffers.map(offer => {
                const isOpen = offer.status === 'open';
                const confirmingDelete = confirmDeleteOfferId === offer.id;
                return (
                  <div key={offer.id} className="ivory-card p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className={`px-2.5 py-0.5 rounded-full font-bold uppercase ${
                              isOpen
                                ? 'bg-[#E8F8EE] text-[#15803D] border border-[#C6EBD5]'
                                : 'bg-[#FFF4D6] text-[#92400E] border border-[#F8E4AE]'
                            }`}
                          >
                            {offer.status}
                          </span>
                          <span className="font-mono font-bold text-[#18181B] tabular-nums">
                            ৳{offer.expectedSalaryMin.toLocaleString()}–{offer.expectedSalaryMax.toLocaleString()}/mo
                          </span>
                          <span className="text-[#6B6B6B]">· {offer.availability}</span>
                          <span className="text-[#858585]">· {offer.postedDate}</span>
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-[#18181B] leading-snug break-words">
                          {offer.title}
                        </h3>
                        {offer.headline && (
                          <p className="text-xs text-[#52525B] break-words">{offer.headline}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditTutorOfferModal(offer)}
                          className="h-9 px-3.5 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-[#18181B] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{isBn ? 'এডিট' : 'Edit'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateTutorOfferPostStatus(offer.id, isOpen ? 'paused' : 'open')
                          }
                          className="h-9 px-3.5 rounded-full bg-[#EFEAFF] hover:bg-[#E1D8FF] text-[#18181B] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          {isOpen ? (
                            <>
                              <PauseCircle className="w-3.5 h-3.5" />
                              <span>{isBn ? 'বিরতি' : 'Pause'}</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-3.5 h-3.5 text-[#15803D]" />
                              <span>{isBn ? 'চালু করুন' : 'Reopen'}</span>
                            </>
                          )}
                        </button>
                        {confirmingDelete ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteTutorOfferPost(offer.id);
                                setConfirmDeleteOfferId(null);
                              }}
                              className="h-9 px-3 rounded-full bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              {isBn ? 'নিশ্চিত' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOfferId(null)}
                              className="h-9 px-3 rounded-full bg-[#F6F4F3] text-[#18181B] text-xs font-semibold cursor-pointer whitespace-nowrap"
                            >
                              {isBn ? 'বাতিল' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteOfferId(offer.id)}
                            className="h-9 px-3.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{isBn ? 'মুছুন' : 'Delete'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#52525B] pt-2 border-t border-[#EFEAE7]">
                      <span>
                        <strong className="text-[#18181B]">Subjects:</strong> {offer.subjects.join(', ')}
                      </span>
                      <span>·</span>
                      <span>
                        <strong className="text-[#18181B]">Classes:</strong> {offer.classes.join(', ')}
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#EB624B]" />
                        {offer.preferredAreas.slice(0, 3).join(', ') || offer.district}, {offer.district}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">{offer.daysPerWeek}d/wk</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === 'applications' && (
          <>
            {myApps.length === 0 ? (
              <div className="ivory-card p-8 sm:p-10 text-center space-y-3">
                <div className="font-display text-lg font-extrabold text-[#18181B]">No applications sent yet</div>
                <p className="text-sm text-[#6B6B6B] max-w-md mx-auto">
                  Browse open Tuition Requests to find matching students in your area.
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveView('tuitions')}
                    className="h-10 px-6 bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs sm:text-sm font-bold rounded-full cursor-pointer transition-colors"
                  >
                    Browse Tuitions
                  </button>
                </div>
              </div>
            ) : (
              myApps.map(app => {
                const unlockedGuardianPhone =
                  app.guardianWhatsApp || guardianContacts[app.tuitionPostId];
                const canContact =
                  (app.status === 'shortlisted' || app.status === 'invited' || app.status === 'accepted') &&
                  Boolean(unlockedGuardianPhone);
                const guardianWa = canContact
                  ? buildWhatsAppUrl(
                      unlockedGuardianPhone,
                      `Assalamu Alaikum, following up regarding "${app.tuitionTitle}" on FeLoW WebStaR.`
                    )
                  : null;

                return (
                  <div key={app.id} className="ivory-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 text-xs min-w-0">
                      <div className="font-display font-bold text-sm sm:text-base text-[#18181B] leading-snug break-words">
                        {app.tuitionTitle}
                      </div>
                      <div className="text-[#6B6B6B] tabular-nums">
                        Proposed: ৳{app.proposedSalaryBDT.toLocaleString()}/mo · Applied {app.appliedAt} ·{' '}
                        <span className="font-bold text-[#C94A35] uppercase">{app.status}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {guardianWa && (
                        <a
                          href={guardianWa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-4 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>WhatsApp Guardian</span>
                        </a>
                      )}
                      {(app.status === 'pending' || app.status === 'shortlisted') && (
                        <button
                          type="button"
                          onClick={() => withdrawApplication(app.id)}
                          className="h-9 px-4 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap"
                        >
                          Withdraw
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {activeTab === 'invitations' && (
          <>
            {myInvites.length === 0 ? (
              <div className="ivory-card p-8 text-center text-sm text-[#6B6B6B]">
                No direct invitations from parents or students yet.
              </div>
            ) : (
              myInvites.map(inv => {
                const guardianWa =
                  inv.status === 'accepted'
                    ? buildWhatsAppUrl(
                        inv.learnerWhatsApp,
                        `Assalamu Alaikum ${inv.learnerName}, I accepted your tuition invitation on FeLoW WebStaR.`
                      )
                    : null;

                return (
                  <div key={inv.id} className="ivory-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="font-display font-bold text-sm sm:text-base text-[#18181B] break-words">
                        {inv.learnerName} invited you for {inv.classGrade}
                      </div>
                      <div className="text-[#6B6B6B] tabular-nums">
                        {inv.subjects.join(', ')} · ৳{inv.offerSalaryBDT.toLocaleString()}/mo ·{' '}
                        <span className="font-bold text-[#C94A35] uppercase">{inv.status}</span>
                      </div>
                      <p className="text-[#252525] leading-relaxed">{inv.message}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {inv.status === 'pending' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => respondToInvitation(inv.id, 'accepted')}
                            className="h-9 px-4 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white font-bold cursor-pointer transition-colors whitespace-nowrap"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => respondToInvitation(inv.id, 'declined')}
                            className="h-9 px-4 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-[#18181B] font-semibold cursor-pointer transition-colors whitespace-nowrap"
                          >
                            Decline
                          </button>
                        </>
                      ) : guardianWa ? (
                        <a
                          href={guardianWa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-4 rounded-full bg-[#15803D] hover:bg-[#166534] text-white font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>WhatsApp</span>
                        </a>
                      ) : null}
                    </div>
                  </div>
                );
              })
            )}
          </>
        )}

        {activeTab === 'saved' && (
          <div className="space-y-4">
            <div className="ivory-card p-5 sm:p-6 space-y-4 text-xs">
              <div>
                <h2 className="font-display text-base sm:text-lg font-extrabold text-[#18181B]">
                  Verify Your Tutor Profile (Optional Badge)
                </h2>
                <p className="text-[#6B6B6B] mt-1">
                  Upload your University Student ID or NID to receive the verified checkmark on your Tutor Profile.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <label className="h-10 px-4 rounded-full bg-[#DCEBFA] hover:bg-[#CBE0F7] text-[#18181B] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors">
                  {uploadingDoc ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <Upload className="w-4 h-4 shrink-0" />}
                  <span>
                    {uploadingDoc
                      ? `Uploading ${docProgress?.progress ?? 0}%`
                      : 'Upload University ID'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    disabled={uploadingDoc || submittingRequest}
                    onChange={(e) => handleDocUpload(e, 'institution')}
                    className="hidden"
                  />
                </label>

                <label className="h-10 px-4 rounded-full bg-[#FFF6F3] hover:bg-[#FFEBE6] border border-[#F5E4DF] text-[#18181B] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors">
                  <CheckCircle2 className="w-4 h-4 text-[#EB624B] shrink-0" />
                  <span>
                    {uploadingDoc
                      ? `Uploading ${docProgress?.progress ?? 0}%`
                      : 'Upload NID'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    disabled={uploadingDoc || submittingRequest}
                    onChange={(e) => handleDocUpload(e, 'identity')}
                    className="hidden"
                  />
                </label>
              </div>

              {uploadingDoc && docProgress && (
                <div className="space-y-1 max-w-sm">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#18181B]">
                    <span>
                      {docProgress.stage === 'preparing'
                        ? isBn
                          ? 'ডকুমেন্ট প্রস্তুত হচ্ছে...'
                          : 'Preparing document...'
                        : docProgress.stage === 'saving'
                          ? isBn
                            ? 'জমা দেওয়া হচ্ছে...'
                            : 'Submitting verification request...'
                          : isBn
                            ? `আপলোড হচ্ছে ${docProgress.progress}%...`
                            : `Uploading ${docProgress.progress}%...`}
                    </span>
                    <span className="font-mono tabular-nums">{docProgress.progress}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#EAE4E1] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#EB624B] transition-all duration-200"
                      style={{ width: `${Math.min(100, Math.max(6, docProgress.progress))}%` }}
                    />
                  </div>
                </div>
              )}

              {docError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex items-start gap-1.5 min-w-0 flex-1">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span className="break-words">{docError}</span>
                  </div>
                  {lastFailedDocRef.current && (
                    <button
                      type="button"
                      onClick={() => {
                        const failed = lastFailedDocRef.current;
                        if (failed) {
                          void runVerificationDocSubmission(failed.file, failed.type, failed.source);
                        }
                      }}
                      className="h-7 px-3 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{isBn ? 'আবার চেষ্টা' : 'Retry'}</span>
                    </button>
                  )}
                </div>
              )}

              {(myTutorProfile || myVerificationItems.length > 0) && (
                <div className="pt-3 border-t border-[#EFEAE7] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="p-3.5 rounded-[16px] bg-[#EFEAFF]/70 border border-[#E1D8FF]">
                      <div className="text-[11px] font-medium text-[#52525B]">University ID Status</div>
                      <div className="font-display text-sm font-bold text-[#18181B] capitalize mt-0.5">
                        {myTutorProfile?.verification?.institution?.status || 'unverified'}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-[16px] bg-[#DCEBFA]/65 border border-[#C6DDF5]">
                      <div className="text-[11px] font-medium text-[#52525B]">NID / Identity Status</div>
                      <div className="font-display text-sm font-bold text-[#18181B] capitalize mt-0.5">
                        {myTutorProfile?.verification?.identity?.status || 'unverified'}
                      </div>
                    </div>
                  </div>

                  {myVerificationItems.slice(0, 3).map(v => (
                    <div
                      key={v.id}
                      className="p-3 rounded-[14px] bg-[#F8F6F5] border border-[#EFEAE7] flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <div className="text-[#18181B] font-medium break-words">
                        {v.verificationType} · {v.documentName}
                      </div>
                      <div className="font-bold uppercase text-[#C94A35]">
                        {v.status}
                        {v.status === 'rejected' && v.rejectionReason ? ` — ${v.rejectionReason}` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {savedTuitions.length > 0 && (
              <div className="space-y-3">
                <h3 className="font-display text-sm sm:text-base font-extrabold text-[#18181B] px-1">
                  Saved Tuition Posts
                </h3>
                {savedTuitions.map(post => (
                  <TuitionPostCard key={post.id} post={post} />
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'settings' && (
          <div className="space-y-4">
            <div className="ivory-card p-5 sm:p-6 space-y-4 text-xs">
              <h2 className="font-display text-base font-extrabold text-[#18181B] flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-[#EFEAFF] border border-[#E1D8FF] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4 text-[#18181B]" />
                </span>
                <span>{isBn ? 'টিউটর অ্যাকাউন্ট ও পছন্দসমূহ' : 'Tutor Account & Preferences'}</span>
              </h2>

              <div className="p-3.5 rounded-[18px] bg-[#F8F6F5] border border-[#EFEAE7]">
                <AvatarUploadControl
                  compact
                  currentPhotoUrl={
                    myTutorProfile?.profilePhotoURL || myTutorProfile?.avatar || currentUser.avatar
                  }
                  name={myTutorProfile?.name || currentUser.name}
                  onUpload={uploadTutorAvatar}
                  language={language}
                  title={isBn ? 'টিউটর প্রোফাইল ছবি' : 'Tutor Profile Photo'}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-[18px] bg-[#FFF6F3] border border-[#F5E4DF] space-y-1">
                  <div className="text-[#52525B]">{isBn ? 'সাইন-ইন ইমেইল' : 'Signed-in Email'}</div>
                  <div className="font-semibold text-[#18181B] break-all">
                    {currentUser.email || 'Google Account'}
                  </div>
                </div>
                <div className="p-4 rounded-[18px] bg-[#EFEAFF]/70 border border-[#E1D8FF] space-y-1">
                  <div className="text-[#52525B]">{isBn ? 'প্রোফাইল দৃশ্যমানতা' : 'Profile Status'}</div>
                  <div className="font-semibold text-[#18181B]">
                    {myTutorProfile?.isPublished ? 'Published in Directory' : 'Draft / Incomplete'}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveView('tutor-onboarding')}
                  className="h-10 px-4 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5 shrink-0" />
                  <span>{isBn ? 'টিউটর প্রোফাইল এডিট' : 'Edit Tutor Profile & Contact'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
                  className="h-10 px-4 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-[#18181B] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <Globe className="w-3.5 h-3.5 text-[#EB624B] shrink-0" />
                  <span>{language === 'en' ? 'বাংলা ভাষা' : 'English Language'}</span>
                </button>
              </div>
            </div>

            {/* Profile Settings: Credential Verification Request Card */}
            <div className="ivory-card p-5 sm:p-6 space-y-4 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="w-9 h-9 rounded-full bg-[#FEF3C7] border border-[#F59E0B]/40 flex items-center justify-center shrink-0">
                    <BadgeCheck className="w-5 h-5 text-[#D97706] fill-[#FDE68A]" />
                  </span>
                  <div>
                    <h3 className="font-display text-base font-extrabold text-[#18181B]">
                      {isBn ? 'ভেরিফিকেশন রিকোয়েস্ট ও গোল্ড ব্যাজ' : 'Profile Verification & Gold Badge'}
                    </h3>
                    <p className="text-[#6B6B6B] mt-0.5 leading-relaxed">
                      {isGoldVerified
                        ? isBn
                          ? 'আপনার টিউটর প্রোফাইল সম্পূর্ণ ভেরিফাইড এবং গোল্ড চেকমার্ক সক্রিয় রয়েছে।'
                          : 'Your profile is verified with the Gold Checkmark badge. You can submit additional qualifications anytime.'
                        : isBn
                          ? 'গোল্ড ভেরিফাইড চেকমার্ক পেতে আপনার বিশ্ববিদ্যালয় আইডি কার্ড এবং এনআইডি জমা দিয়ে রিকোয়েস্ট করুন।'
                          : 'Submit your University ID, NID, or qualification credential to request the Gold Verified Checkmark on your tutor profile.'}
                    </p>
                  </div>
                </div>

                <span
                  className={`px-3 py-1 rounded-full font-bold text-[11px] uppercase whitespace-nowrap ${
                    isGoldVerified
                      ? 'bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40'
                      : 'bg-[#F6F4F3] text-[#52525B] border border-[#EAE4E1]'
                  }`}
                >
                  {isGoldVerified ? 'Verified' : 'Standard Tutor'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    label: isBn ? 'বিশ্ববিদ্যালয় আইডি' : 'University ID',
                    status: myTutorProfile?.verification?.institution?.status || 'unverified'
                  },
                  {
                    label: isBn ? 'জাতীয় পরিচয়পত্র (NID)' : 'Identity (NID)',
                    status: myTutorProfile?.verification?.identity?.status || 'unverified'
                  },
                  {
                    label: isBn ? 'শিক্ষাগত যোগ্যতা' : 'Qualification',
                    status: myTutorProfile?.verification?.qualification?.status || 'unverified'
                  }
                ].map(item => (
                  <div
                    key={item.label}
                    className="p-3 rounded-[16px] bg-[#F8F6F5] border border-[#EFEAE7] flex items-center justify-between gap-2"
                  >
                    <span className="font-semibold text-[#18181B]">{item.label}</span>
                    <span
                      className={`font-bold capitalize ${
                        item.status === 'verified'
                          ? 'text-[#D97706]'
                          : item.status === 'pending'
                            ? 'text-[#C94A35]'
                            : 'text-[#6B6B6B]'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSettingsVerificationRequest} className="pt-2 border-t border-[#EFEAE7] space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-[#18181B] mb-1">
                      {isBn ? 'ডকুমেন্টের ধরন' : 'Credential Type'}
                    </label>
                    <select
                      value={reqVerifyType}
                      onChange={(e) =>
                        setReqVerifyType(e.target.value as 'institution' | 'identity' | 'qualification')
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-[#18181B] font-semibold focus:bg-white focus:border-[#18181B] focus:outline-none"
                    >
                      <option value="institution">University Student ID Card</option>
                      <option value="identity">National ID (NID)</option>
                      <option value="qualification">Academic Certificate / Transcript</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-[#18181B] mb-1">
                      {isBn ? 'ফাইল নির্বাচন করুন (ছবি বা PDF)' : 'Credential Document (Image or PDF)'}
                    </label>
                    <label className="w-full h-10 px-3 rounded-xl bg-[#F6F4F3] hover:bg-[#EAE4E1] border border-[#EAE4E1] text-[#18181B] font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors">
                      <span className="truncate text-[#52525B]">
                        {reqVerifyFile ? reqVerifyFile.name : 'Choose file...'}
                      </span>
                      <Upload className="w-3.5 h-3.5 shrink-0 text-[#EB624B]" />
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        onChange={(e) => setReqVerifyFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[11px] text-[#6B6B6B] inline-flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                    <span>
                      {isBn
                        ? 'আপনার ডকুমেন্ট শুধুমাত্র অ্যাডমিন যাচাইয়ের জন্য নিরাপদে সংরক্ষিত থাকে।'
                        : 'Credentials remain private and are reviewed solely by FeLoW WebStaR admins.'}
                    </span>
                  </span>

                  <button
                    type="submit"
                    disabled={submittingRequest || uploadingDoc}
                    className="h-10 px-5 rounded-full bg-[#18181B] hover:bg-[#27272A] disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  >
                    {submittingRequest ? (
                      <Loader2 className="w-4 h-4 animate-spin text-[#FBBF24] shrink-0" />
                    ) : (
                      <BadgeCheck className="w-4 h-4 text-[#FBBF24] shrink-0" />
                    )}
                    <span>
                      {submittingRequest
                        ? isBn
                          ? `জমা হচ্ছে ${docProgress?.progress ?? 0}%...`
                          : `Uploading ${docProgress?.progress ?? 0}%...`
                        : isBn
                          ? 'ভেরিফিকেশন রিকোয়েস্ট পাঠান'
                          : 'Request Verification'}
                    </span>
                  </button>
                </div>

                {submittingRequest && docProgress && (
                  <div className="space-y-1 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#18181B]">
                      <span>
                        {docProgress.stage === 'preparing'
                          ? isBn
                            ? 'ডকুমেন্ট প্রস্তুত হচ্ছে...'
                            : 'Preparing document...'
                          : docProgress.stage === 'saving'
                            ? isBn
                              ? 'ভেরিফিকেশন জমা হচ্ছে...'
                              : 'Submitting verification request...'
                            : isBn
                              ? `আপলোড হচ্ছে ${docProgress.progress}%...`
                              : `Uploading ${docProgress.progress}%...`}
                      </span>
                      <span className="font-mono tabular-nums">{docProgress.progress}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#EAE4E1] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#EB624B] transition-all duration-200"
                        style={{ width: `${Math.min(100, Math.max(6, docProgress.progress))}%` }}
                      />
                    </div>
                  </div>
                )}

                {docError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-medium flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-start gap-1.5 min-w-0 flex-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span className="break-words">{docError}</span>
                    </div>
                    {lastFailedDocRef.current && (
                      <button
                        type="button"
                        onClick={() => {
                          const failed = lastFailedDocRef.current;
                          if (failed) {
                            void runVerificationDocSubmission(failed.file, failed.type, failed.source);
                          }
                        }}
                        className="h-7 px-3 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{isBn ? 'আবার চেষ্টা' : 'Retry'}</span>
                      </button>
                    )}
                  </div>
                )}
              </form>
            </div>

            <PushNotificationCard />

            <DeleteAccountSection />
          </div>
        )}

        {/* Account Page Bottom User Manual Card */}
        <section className="ivory-card p-5 sm:p-6 bg-[#FFF6F3]/80 border-[#F5E4DF] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <span className="w-10 h-10 rounded-full bg-white border border-[#F5E4DF] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-[#EB624B]" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="font-display text-sm sm:text-base font-extrabold text-[#18181B]">
                {isBn ? 'টিউটর ইউজার ম্যানুয়াল ও গাইড' : 'Platform User Manual'}
              </h2>
              <p className="text-xs text-[#52525B] leading-relaxed">
                {isBn
                  ? 'ভেরিফিকেশন, টিউশন আবেদন ও প্রোফাইল সেটআপ সংক্রান্ত বিস্তারিত গাইড (ইংরেজি বা বাংলা) পড়ুন।'
                  : 'Read our complete step-by-step guide (English & বাংলা) covering Tutor verification, applications, and WhatsApp tips.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsUserManualOpen(true)}
            className="h-10 px-5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>{isBn ? 'ইউজার ম্যানুয়াল খুলুন' : 'Open User Manual'}</span>
          </button>
        </section>
      </div>

      <div className="max-w-4xl mx-auto px-3 sm:px-6 pt-12 pb-6 flex justify-center">
        <img
          src="/assets/aistudio/felow-webstar-color_11ef6d13.svg"
          alt="FeLoW WebStaR"
          className="w-[300px] sm:w-[420px] md:w-[500px] max-w-full h-auto block select-none"
        />
      </div>

      {myTutorProfile && (
        <ShareModal
          isOpen={isShareOpen}
          onClose={() => setIsShareOpen(false)}
          {...buildTutorSharePayload(myTutorProfile)}
        />
      )}
    </div>
  );
};
