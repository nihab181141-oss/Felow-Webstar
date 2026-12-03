import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BadgeCheck,
  Bookmark,
  BookOpen,
  Calendar,
  ChevronRight,
  Clock,
  Edit3,
  ExternalLink,
  GraduationCap,
  MapPin,
  MessageCircle,
  Search,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  UserCheck
} from 'lucide-react';
import { trackAnalyticsEvent } from '../../utils/analytics';
import { recordTutorProfileViewInFirestore } from '../../services/firebase';
import { useApp } from '../../context/AppContext';
import {
  TutorPrivateContact,
  isTutorVerified,
  DEFAULT_PLACEHOLDER_AVATAR
} from '../../types';
import {
  buildWhatsAppUrl,
  launchWhatsAppUrl,
  sanitizeFacebookUrl,
  DEFAULT_TUTOR_WHATSAPP_MESSAGE
} from '../../utils/contactLinks';
import { buildTutorSharePayload } from '../../utils/shareLinks';
import { computeTutorMilestones } from '../../utils/tutorBadges';
import { ShareModal } from '../shared/ShareModal';
import { TutorReviewsSection } from './TutorReviewsSection';

export const TutorFullProfilePage: React.FC = () => {
  const {
    tutors,
    adminTutorProfiles,
    selectedTutor,
    setSelectedTutor,
    setActiveView,
    setDirectoryTab,
    savedTutorIds,
    toggleSaveTutor,
    canViewTutorWhatsApp,
    getTutorContactInfo,
    sendInvitation,
    tuitionPosts,
    tutorOfferPosts,
    currentUser,
    currentRole,
    openAdminUserProfile,
    isAuthenticated,
    setIsAuthModalOpen,
    setAuthModalMode,
    submitReport,
    showToast,
    language
  } = useApp();

  const tutor =
    tutors.find(t => t.id === selectedTutor?.id) ||
    adminTutorProfiles.find(t => t.id === selectedTutor?.id) ||
    selectedTutor ||
    null;

  const [openingWa, setOpeningWa] = useState(false);
  const [privateContact, setPrivateContact] = useState<TutorPrivateContact | null>(null);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [selectedPostId, setSelectedPostId] = useState('');
  const [inviteClass, setInviteClass] = useState('');
  const [inviteSubject, setInviteSubject] = useState('');
  const [inviteOfferBDT, setInviteOfferBDT] = useState(8000);
  const [inviteMessage, setInviteMessage] = useState('');
  const [isShareOpen, setIsShareOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setPrivateContact(null);
    if (!tutor) return;
    const canView = canViewTutorWhatsApp(tutor);
    if (
      isAuthenticated &&
      canView &&
      (!tutor.whatsappNumber || !tutor.facebookUrl)
    ) {
      getTutorContactInfo(tutor.uid || tutor.id).then(info => {
        if (active && info) setPrivateContact(info);
      });
    }
    return () => {
      active = false;
    };
  }, [
    tutor?.id,
    tutor?.uid,
    tutor?.whatsappNumber,
    tutor?.facebookUrl,
    isAuthenticated,
    canViewTutorWhatsApp,
    getTutorContactInfo
  ]);

  useEffect(() => {
    if (!tutor || !isAuthenticated) return;
    if (tutor.isPublished === false) return;
    const targetId = tutor.uid || tutor.id;
    if (!targetId || targetId === currentUser.id) return;
    void recordTutorProfileViewInFirestore(targetId, 'full_profile').catch(() => {
      // Non-blocking analytics write
    });
  }, [tutor?.id, tutor?.uid, tutor?.isPublished, isAuthenticated, currentUser.id]);

  if (!tutor) {
    return (
      <div className="min-h-[70vh] bg-[#FCFBFA] flex items-center justify-center px-4">
        <div className="ivory-card p-8 max-w-md w-full text-center space-y-4">
          <h1 className="font-display text-xl font-extrabold text-[#18181B]">Tutor not found</h1>
          <p className="text-sm text-[#6B6B6B]">
            This tutor profile may have been unpublished or removed.
          </p>
          <button
            type="button"
            onClick={() => {
              setDirectoryTab('tutors');
              setActiveView('landing');
            }}
            className="h-10 px-6 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-bold cursor-pointer transition-all"
          >
            Back to Tutors
          </button>
        </div>
      </div>
    );
  }

  const isBn = language === 'bn';
  const milestones = computeTutorMilestones(tutor);
  const verified = milestones.isGoldVerified || isTutorVerified(tutor);
  const isSaved = savedTutorIds.includes(tutor.id);
  const isOwnProfile = Boolean(
    isAuthenticated &&
      (tutor.id === currentUser.id || (tutor.uid && tutor.uid === currentUser.id))
  );
  const canWa = canViewTutorWhatsApp(tutor);
  const fbUrl = sanitizeFacebookUrl(privateContact?.facebookUrl || tutor.facebookUrl);
  const openMyPosts = tuitionPosts.filter(
    p => p.learnerId === currentUser.id && p.status === 'open'
  );

  const openInviteModal = () => {
    if (!isAuthenticated) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      return;
    }
    const defaultPost = openMyPosts[0];
    setSelectedPostId(defaultPost?.id || '');
    setInviteClass(defaultPost?.classGrade || tutor.classes[0] || 'Class 11 - 12 (HSC)');
    setInviteSubject(
      defaultPost?.subjects.join(', ') || tutor.subjects.slice(0, 2).join(', ') || 'Mathematics'
    );
    setInviteOfferBDT(defaultPost?.salaryOfferBDT || tutor.expectedSalaryMin || 8000);
    setInviteMessage('');
    setIsInviteOpen(true);
  };

  const handleWhatsAppClick = async () => {
    if (!isAuthenticated) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Sign in with Google to message tutors on WhatsApp.', 'info');
      return;
    }

    if (!canWa) {
      openInviteModal();
      showToast('Send a quick invite to unlock WhatsApp contact with this tutor.', 'info');
      return;
    }

    let phone =
      privateContact?.normalizedWhatsappNumber ||
      privateContact?.whatsappNumber ||
      tutor.normalizedWhatsappNumber ||
      tutor.whatsappNumber ||
      tutor.phone;

    if (!phone) {
      setOpeningWa(true);
      try {
        const priv = await getTutorContactInfo(tutor.uid || tutor.id);
        phone = priv?.normalizedWhatsappNumber || priv?.whatsappNumber || '';
      } finally {
        setOpeningWa(false);
      }
    }

    const url = buildWhatsAppUrl(
      phone,
      `${DEFAULT_TUTOR_WHATSAPP_MESSAGE} (Tutor: ${tutor.name})`
    );
    if (url) {
      trackAnalyticsEvent('whatsapp_contact_click', {
        target_type: 'tutor',
        district: tutor.district
      });
      const opened = launchWhatsAppUrl(url);
      if (!opened) {
        showToast('Could not open WhatsApp automatically. Please allow popups and try again.', 'info');
      }
    } else {
      showToast('WhatsApp number is not available on this profile yet.', 'info');
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendInvitation(
      tutor,
      inviteMessage.trim() ||
        `Hello ${tutor.name}, we would like to discuss tuition for ${inviteClass} (${inviteSubject}).`,
      Number(inviteOfferBDT),
      inviteClass,
      inviteSubject
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
      selectedPostId || undefined,
      openMyPosts.find(p => p.id === selectedPostId)?.preferredTime || '3 days/week'
    );
    setIsInviteOpen(false);
    setInviteMessage('');
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#FCFBFA] pb-14 text-left animate-fade-up">
      {/* Full-Width Dribbble Pastel Bento Profile Cover */}
      <div className="bg-gradient-to-r from-[#FFF5F2] via-[#F2EEFF] to-[#E2F0FF] border-b border-[#EFEAE7]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-20 sm:pb-24 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedTutor(tutor);
              setDirectoryTab('tutors');
              setActiveView('landing');
            }}
            className="h-10 px-4 rounded-full bg-white/95 hover:bg-white border border-[#EFEAE7] text-[#18181B] text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-2xs transition-all active:scale-[0.98] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Tutors</span>
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveView('search');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="h-10 px-3.5 sm:px-4 rounded-full bg-white/95 hover:bg-white border border-[#EFEAE7] text-[#18181B] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer shadow-2xs"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{isBn ? 'অন্য টিউটর খুঁজুন' : 'Search Tutors'}</span>
              <span className="sm:hidden">{isBn ? 'খুঁজুন' : 'Find'}</span>
            </button>

            {currentRole === 'admin' && (
              <button
                type="button"
                onClick={() => openAdminUserProfile(tutor.uid || tutor.id)}
                className="h-10 px-4 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer shadow-2xs"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Admin Inspect</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsShareOpen(true)}
              className="h-10 px-4 rounded-full bg-white/95 hover:bg-white border border-[#EFEAE7] text-[#18181B] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer shadow-2xs"
            >
              <Share2 className="w-4 h-4 shrink-0" />
              <span>Share</span>
            </button>

            {!isOwnProfile && (
              <button
                type="button"
                onClick={() => toggleSaveTutor(tutor.id)}
                className={`h-10 px-4 rounded-full text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all active:scale-[0.98] cursor-pointer shadow-2xs ${
                  isSaved
                    ? 'bg-[#EB624B] text-white'
                    : 'bg-white/95 hover:bg-white border border-[#EFEAE7] text-[#18181B]'
                }`}
              >
                <Bookmark className={`w-4 h-4 shrink-0 ${isSaved ? 'fill-white' : ''}`} />
                <span>{isSaved ? 'Saved' : 'Save Tutor'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Full-Page Profile Container */}
      <div className="max-w-5xl mx-auto px-3 sm:px-6 -mt-14 sm:-mt-16 space-y-6">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#6B6B6B] flex-wrap pt-2">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              setDirectoryTab('tutors');
              setActiveView('landing');
            }}
            className="hover:text-[#C94A35] transition-colors"
          >
            Home
          </a>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <a
            href="/tutors"
            onClick={(e) => {
              e.preventDefault();
              setDirectoryTab('tutors');
              setActiveView('tutors');
            }}
            className="hover:text-[#C94A35] transition-colors"
          >
            Tutors
          </a>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="font-semibold text-[#252525] truncate max-w-[220px]">{tutor.name}</span>
        </nav>

        {/* Identity & Primary CTA Card */}
        <section className="ivory-card p-5 sm:p-7 space-y-5">
          {tutor.isPublished === false && (
            <div className="px-4 py-2.5 rounded-2xl bg-[#EFEAFF]/75 border border-[#E1D8FF] text-xs font-semibold text-[#18181B] flex flex-wrap items-center justify-between gap-2">
              <span>
                {isBn
                  ? 'প্রোফাইল সেটআপ চলমান — নিবন্ধিত টিউটরের প্রাথমিক তথ্য এখানে প্রদর্শিত হচ্ছে।'
                  : 'Profile Setup Pending — Basic registered tutor account details are shown while full details are being completed.'}
              </span>
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setActiveView('tutor-onboarding')}
                  className="text-xs font-bold text-[#EB624B] hover:underline cursor-pointer"
                >
                  {isBn ? 'সম্পূর্ণ করুন →' : 'Complete Setup →'}
                </button>
              )}
            </div>
          )}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
            <div className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-6 min-w-0">
              <img
                src={tutor.profilePhotoURL || tutor.avatar || DEFAULT_PLACEHOLDER_AVATAR}
                alt={`${tutor.name} — ${tutor.university || 'University'} tutor in ${tutor.district}`}
                width={144}
                height={176}
                fetchPriority="high"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-28 h-32 sm:w-36 sm:h-44 rounded-3xl object-cover object-top border-4 border-white shadow-md bg-[#FFF3EF] shrink-0 -mt-10 sm:-mt-14"
              />

              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#18181B] leading-tight tracking-tight break-words">
                    {tutor.name}
                  </h1>
                  {verified && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#F59E0B]/40 text-xs font-extrabold text-[#92400E] shrink-0">
                      <BadgeCheck className="w-4 h-4 text-[#D97706] fill-[#FDE68A] shrink-0" />
                      <span>{isBn ? 'ভেরিফাইড টিউটর' : 'Verified Tutor'}</span>
                    </span>
                  )}
                </div>

                <p className="text-sm sm:text-base font-semibold text-[#EB624B] leading-snug break-words">
                  {tutor.university}
                </p>

                <div className="text-xs sm:text-sm text-[#18181B] leading-relaxed">
                  {[
                    tutor.department,
                    tutor.degree,
                    tutor.academicYear,
                    tutor.gpa ? `CGPA ${tutor.gpa}` : ''
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-[#6B6B6B] tabular-nums pt-0.5">
                  <a
                    href="#tutor-reviews-heading"
                    className="inline-flex items-center gap-1 font-bold text-[#18181B] hover:text-[#EB624B] transition-colors"
                  >
                    <Star className="w-4 h-4 text-[#F5A04E] fill-[#F5A04E] shrink-0" />
                    <span>{tutor.rating > 0 ? tutor.rating.toFixed(1) : 'New'}</span>
                    <span className="font-normal text-[#6B6B6B]">
                      ({Math.max(tutor.reviewCount || 0, tutor.reviews?.length || 0)} reviews)
                    </span>
                  </a>
                  <span>·</span>
                  <span>
                    {tutor.experienceYears > 0 ? `${tutor.experienceYears} years exp` : 'New Tutor'}
                  </span>
                  <span>·</span>
                  <span>{tutor.completedTuitionsCount} tuitions completed</span>
                  <span>·</span>
                  <span className="font-semibold text-[#15803D]">{tutor.availability}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row md:flex-col lg:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              {isOwnProfile ? (
                <button
                  type="button"
                  onClick={() => setActiveView('tutor-onboarding')}
                  className="h-11 px-6 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-4 h-4 shrink-0" />
                  <span>{isBn ? 'প্রোফাইল এডিট করুন' : 'Edit My Profile'}</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={openingWa}
                    onClick={handleWhatsAppClick}
                    className="h-11 px-6 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>{openingWa ? 'Opening...' : 'Message on WhatsApp'}</span>
                  </button>

                  {!canWa && (
                    <button
                      type="button"
                      onClick={openInviteModal}
                      className="h-11 px-5 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-4 h-4 shrink-0" />
                      <span>Send Invite</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {tutor.headline && (
            <p className="text-sm sm:text-base font-medium text-[#252525] leading-relaxed border-t border-[#F1E1DC] pt-4">
              {tutor.headline}
            </p>
          )}
        </section>

        {/* Main 2-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left 2 Columns: Full Academic & Teaching Details */}
          <div className="lg:col-span-2 space-y-5">
            {/* About & Teaching Approach */}
            {(tutor.bio || tutor.teachingStyleSummary || tutor.experienceSummary) && (
              <section className="ivory-card p-5 sm:p-6 space-y-3">
                <h2 className="font-display text-lg font-bold text-[#252525]">
                  About & Teaching Approach
                </h2>
                {tutor.bio && (
                  <p className="text-sm text-[#252525] leading-relaxed">{tutor.bio}</p>
                )}
                {tutor.teachingStyleSummary && (
                  <p className="text-sm text-[#858585] leading-relaxed">
                    {tutor.teachingStyleSummary}
                  </p>
                )}
                {tutor.experienceSummary && (
                  <div className="p-3.5 rounded-2xl bg-[#FFF3EF] text-xs sm:text-sm text-[#252525]">
                    <strong className="font-semibold">Experience Highlight: </strong>
                    {tutor.experienceSummary}
                  </div>
                )}
              </section>
            )}

            {/* Subjects & Classes Taught */}
            <section className="ivory-card p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-extrabold text-[#18181B] flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#EB624B]" />
                <span>Subjects, Classes & Curriculum</span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
                <div className="p-4 rounded-2xl bg-[#FFF6F3] border border-[#F5E4DF] space-y-1.5">
                  <div className="text-xs font-semibold text-[#6B6B6B]">Subjects Taught</div>
                  <div className="font-semibold text-[#18181B] leading-relaxed">
                    {tutor.subjects.length > 0 ? tutor.subjects.join(', ') : 'General Academic Mentoring'}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#EFEAFF] border border-[#E1D8FF] space-y-1.5">
                  <div className="text-xs font-semibold text-[#52525B]">Classes & Levels</div>
                  <div className="font-semibold text-[#18181B] leading-relaxed">
                    {tutor.classes.length > 0 ? tutor.classes.join(', ') : 'All School & College Levels'}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#EFF6FF] border border-[#DCEBFA] space-y-1.5">
                  <div className="text-xs font-semibold text-[#52525B]">Education Mediums</div>
                  <div className="font-semibold text-[#18181B] leading-relaxed">
                    {tutor.mediums.length > 0 ? tutor.mediums.join(', ') : 'Bangla & English Medium'}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-[#FFF4D6] border border-[#F8E4AE] space-y-1.5">
                  <div className="text-xs font-semibold text-[#52525B]">Tuition Modes</div>
                  <div className="font-semibold text-[#18181B] leading-relaxed">
                    {tutor.tuitionTypes.length > 0 ? tutor.tuitionTypes.join(', ') : 'Home & Online Tuition'}
                  </div>
                </div>
              </div>
            </section>

            {/* Achievements & Trust Badges */}
            <section
              aria-labelledby="tutor-achievements-heading"
              className="ivory-card p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3">
                <h2
                  id="tutor-achievements-heading"
                  className="font-display text-lg font-extrabold text-[#18181B] flex items-center gap-2"
                >
                  <Trophy className="w-5 h-5 text-[#D97706] shrink-0" />
                  <span>{isBn ? 'অ্যাচিভমেন্ট ও ট্রাস্ট ব্যাজ' : 'Achievements & Trust Badges'}</span>
                </h2>
                <span className="text-xs font-semibold text-[#6B6B6B] tabular-nums">
                  {milestones.badges.length + (tutor.achievements?.length || 0)}{' '}
                  {isBn ? 'টি অর্জন' : 'earned'}
                </span>
              </div>

              {milestones.badges.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {milestones.badges.map(badge => {
                    const toneClasses =
                      badge.tone === 'gold'
                        ? 'bg-[#FEF3C7]/75 border-[#F59E0B]/40'
                        : badge.tone === 'coral'
                          ? 'bg-[#FFF6F3] border-[#F5E4DF]'
                          : badge.tone === 'sky'
                            ? 'bg-[#DCEBFA]/70 border-[#C6DDF5]'
                            : badge.tone === 'emerald'
                              ? 'bg-emerald-50/80 border-emerald-200'
                              : 'bg-[#EFEAFF]/75 border-[#E1D8FF]';
                    const Icon =
                      badge.kind === 'verified'
                        ? BadgeCheck
                        : badge.kind === 'top-rated'
                          ? Star
                          : badge.kind === 'super-tutor'
                            ? Sparkles
                            : Award;
                    const iconClass =
                      badge.tone === 'gold'
                        ? 'text-[#D97706] fill-[#FDE68A]'
                        : badge.tone === 'coral'
                          ? 'text-[#EB624B]'
                          : badge.tone === 'emerald'
                            ? 'text-[#15803D]'
                            : 'text-[#7C5DFA]';

                    return (
                      <div
                        key={badge.id}
                        className={`p-4 rounded-2xl border ${toneClasses} flex items-start gap-3`}
                      >
                        <div className="w-9 h-9 rounded-full bg-white border border-[#EFEAE7] flex items-center justify-center shrink-0">
                          <Icon className={`w-4 h-4 ${iconClass}`} />
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="font-display text-sm font-extrabold text-[#18181B]">
                            {isBn ? badge.titleBn : badge.title}
                          </div>
                          <p className="text-xs text-[#52525B] leading-relaxed">
                            {isBn ? badge.descriptionBn : badge.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 rounded-2xl bg-[#F8F6F5] border border-[#EFEAE7] flex items-center gap-3 text-xs text-[#52525B]">
                  <ShieldCheck className="w-4 h-4 text-[#EB624B] shrink-0" />
                  <span>
                    {isBn
                      ? 'এই টিউটর এখনো আনুষ্ঠানিক ভেরিফিকেশন বা রেটিং ব্যাজ আনলক করার প্রক্রিয়ায় আছেন।'
                      : 'Active community tutor — badges unlock as identity verification, student ratings, and completed tuitions are confirmed.'}
                  </span>
                </div>
              )}

              {tutor.achievements && tutor.achievements.length > 0 && (
                <div className="p-4 rounded-2xl bg-[#DCEBFA]/55 border border-[#C6DDF5] space-y-2">
                  <div className="text-xs font-bold text-[#18181B] flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-[#EB624B]" />
                    <span>{isBn ? 'একাডেমিক সম্মাননা ও কৃতিত্ব' : 'Academic Honors & Milestones'}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {tutor.achievements.map(item => (
                      <span
                        key={item}
                        className="px-3 py-1 rounded-xl bg-white border border-[#C6DDF5] text-xs font-semibold text-[#18181B]"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* Full Educational Background */}
            <section className="ivory-card p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-extrabold text-[#18181B] flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[#EB624B]" />
                <span>Educational Background</span>
              </h2>

              <div className="space-y-3 text-sm">
                <div className="p-4 rounded-2xl bg-[#FFF6F3] border border-[#F5E4DF] space-y-1">
                  <div className="text-xs font-bold text-[#EB624B]">University</div>
                  <div className="font-bold text-[#18181B]">{tutor.university || 'University Student / Graduate'}</div>
                  <div className="text-xs sm:text-sm text-[#52525B]">
                    {[
                      tutor.degree,
                      tutor.department,
                      tutor.academicYear,
                      tutor.semester,
                      tutor.passingYear ? `Passing ${tutor.passingYear}` : ''
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                  {tutor.gpa && (
                    <div className="text-xs font-mono font-semibold text-[#18181B] pt-0.5">
                      CGPA: {tutor.gpa}
                    </div>
                  )}
                </div>

                {(tutor.collegeName || tutor.hscGpa) && (
                  <div className="p-4 rounded-2xl bg-[#EFEAFF] border border-[#E1D8FF] space-y-1">
                    <div className="text-xs font-semibold text-[#52525B]">College / HSC</div>
                    <div className="font-bold text-[#18181B]">
                      {tutor.collegeName || 'Higher Secondary'}
                    </div>
                    {tutor.hscGpa && (
                      <div className="text-xs font-mono font-semibold text-[#52525B]">
                        HSC GPA: {tutor.hscGpa}
                      </div>
                    )}
                  </div>
                )}

                {(tutor.schoolName || tutor.sscGpa) && (
                  <div className="p-4 rounded-2xl bg-[#FFF4D6] border border-[#F8E4AE] space-y-1">
                    <div className="text-xs font-semibold text-[#52525B]">School / SSC</div>
                    <div className="font-bold text-[#18181B]">
                      {tutor.schoolName || 'Secondary School'}
                    </div>
                    {tutor.sscGpa && (
                      <div className="text-xs font-mono font-semibold text-[#52525B]">
                        SSC GPA: {tutor.sscGpa}
                      </div>
                    )}
                  </div>
                )}

                {tutor.achievements && tutor.achievements.length > 0 && (
                  <div className="p-4 rounded-2xl bg-[#DCEBFA]/75 border border-[#C6DDF5] space-y-1.5">
                    <div className="text-xs font-bold text-[#18181B] flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-[#EB624B]" />
                      <span>Academic Honors & Achievements</span>
                    </div>
                    <ul className="text-xs sm:text-sm text-[#18181B] space-y-1">
                      {tutor.achievements.map(item => (
                        <li key={item}>· {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </section>

            {/* Tutor's Active Post Tuition Teaching Offers */}
            {(() => {
              const tutorOffers = tutorOfferPosts.filter(
                o => o.status === 'open' && (o.tutorId === tutor.id || o.tutorId === tutor.uid)
              );
              if (tutorOffers.length === 0) return null;
              return (
                <section className="ivory-card p-6 sm:p-7 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-extrabold text-[#18181B] flex items-center gap-2">
                      <BookOpen className="w-5 h-5 text-[#EB624B] shrink-0" />
                      <span>
                        {isBn
                          ? `পড়ানোর অফারসমূহ (Post Tuition · ${tutorOffers.length})`
                          : `Active Teaching Offers (Post Tuition · ${tutorOffers.length})`}
                      </span>
                    </h2>
                  </div>

                  <div className="space-y-3">
                    {tutorOffers.map(offer => (
                      <div
                        key={offer.id}
                        className="p-4 rounded-2xl bg-[#FFF6F3]/75 border border-[#F5E4DF] space-y-2 text-xs sm:text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-display font-bold text-[#18181B]">{offer.title}</h3>
                          <span className="font-mono font-bold text-[#C94A35] tabular-nums">
                            ৳{offer.expectedSalaryMin.toLocaleString()}–{offer.expectedSalaryMax.toLocaleString()}/mo
                          </span>
                        </div>
                        {offer.headline && (
                          <p className="text-xs text-[#52525B]">{offer.headline}</p>
                        )}
                        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-[#52525B]">
                          <span>
                            <strong className="text-[#18181B]">Subjects:</strong> {offer.subjects.join(', ')}
                          </span>
                          <span>·</span>
                          <span>
                            <strong className="text-[#18181B]">Classes:</strong> {offer.classes.join(', ')}
                          </span>
                          <span>·</span>
                          <span>
                            {offer.preferredAreas.slice(0, 3).join(', ') || offer.district}, {offer.district}
                          </span>
                          <span>·</span>
                          <span>{offer.daysPerWeek}d/wk</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })()}

            {/* Interactive Student & Guardian Reviews & Star Ratings */}
            <TutorReviewsSection tutor={tutor} />
          </div>

          {/* Right Column: Fee, Areas & Contact Details */}
          <aside className="space-y-4 lg:sticky lg:top-[84px]">
            <div className="ivory-card p-5 sm:p-6 space-y-4 text-sm">
              <div className="p-4 rounded-2xl bg-[#DCEBFA]/75 border border-[#C6DDF5]">
                <div className="text-xs font-bold text-[#18181B]">Expected Monthly Fee</div>
                {tutor.expectedSalaryMin > 0 || tutor.expectedSalaryMax > 0 ? (
                  <div className="font-mono text-2xl font-extrabold text-[#18181B] mt-1 tabular-nums">
                    ৳{tutor.expectedSalaryMin.toLocaleString()}–
                    {tutor.expectedSalaryMax.toLocaleString()}
                    <span className="text-xs font-sans font-normal text-[#52525B]"> /month</span>
                  </div>
                ) : (
                  <div className="font-display text-base font-bold text-[#18181B] mt-1">
                    {isBn ? 'আলোচনা সাপেক্ষে' : 'Negotiable / Setup pending'}
                  </div>
                )}
              </div>

              <div className="border-t border-[#F1E1DC] pt-4 space-y-3 text-xs sm:text-sm">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-[#F47C68] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#252525]">
                      {[tutor.upazila, tutor.district, tutor.division].filter(Boolean).join(', ') || 'Bangladesh'}
                    </div>
                    <div className="text-[#858585] leading-relaxed mt-0.5">
                      {tutor.preferredAreas.length > 0
                        ? tutor.preferredAreas.join(', ')
                        : tutor.district || 'Nationwide / Online'}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Calendar className="w-4 h-4 text-[#F5A04E] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#252525]">Weekly Availability</div>
                    <div className="text-[#858585]">
                      {tutor.daysPerWeek.length > 0
                        ? `${tutor.daysPerWeek.join('–')} days per week`
                        : 'Flexible weekly schedule'}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#252525]">Schedule Status</div>
                    <div className="text-[#15803D] font-medium">{tutor.availability}</div>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <UserCheck className="w-4 h-4 text-[#F47C68] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#252525]">Tutor Gender</div>
                    <div className="text-[#858585]">{tutor.gender}</div>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#F47C68] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-[#252525]">Verification</div>
                    <div className="text-[#858585]">
                      {verified
                        ? 'Identity & University Verified'
                        : 'Active Community Tutor'}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-[#F1E1DC] pt-4 space-y-2.5">
                {isOwnProfile ? (
                  <button
                    type="button"
                    onClick={() => setActiveView('tutor-onboarding')}
                    className="w-full h-11 px-5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4 shrink-0" />
                    <span>{isBn ? 'প্রোফাইল এডিট করুন' : 'Edit My Profile'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={openingWa}
                    onClick={handleWhatsAppClick}
                    className="w-full h-11 px-5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>{openingWa ? 'Opening...' : 'Contact via WhatsApp'}</span>
                  </button>
                )}

                {fbUrl ? (
                  <a
                    href={fbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-10 px-5 rounded-full bg-[#DCEBFA]/70 hover:bg-[#DCEBFA] text-[#252525] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <span>View Facebook Profile</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                ) : (
                  <div className="w-full h-10 px-5 rounded-full bg-[#F6F4F3] text-[#858585] text-xs font-medium flex items-center justify-center">
                    <span>Facebook: Not provided</span>
                  </div>
                )}

                {!isOwnProfile && (
                  <button
                    type="button"
                    onClick={() =>
                      submitReport({
                        reportedItemType: 'tutor',
                        targetTitle: `${tutor.name} (${tutor.university})`,
                        targetId: tutor.id,
                        reportedBy: currentUser.name,
                        reportedById: currentUser.id,
                        reason: 'Reported from Full Tutor Profile'
                      })
                    }
                    className="w-full py-2 text-xs text-[#858585] hover:text-[#252525] hover:underline cursor-pointer text-center"
                  >
                    Report this profile
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Invite Modal */}
      {isInviteOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsInviteOpen(false)}
        >
          <div
            className="bg-white rounded-[28px] border border-[#EFEAE7] max-w-md w-full p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-extrabold text-[#18181B]">
              Invite {tutor.name}
            </h3>
            <form onSubmit={handleSendInvite} className="space-y-3 text-xs">
              {openMyPosts.length > 0 && (
                <div>
                  <label className="block font-semibold text-[#18181B] mb-1">
                    Tuition Post (Optional)
                  </label>
                  <select
                    value={selectedPostId}
                    onChange={(e) => {
                      setSelectedPostId(e.target.value);
                      const chosen = openMyPosts.find(p => p.id === e.target.value);
                      if (chosen) {
                        setInviteClass(chosen.classGrade);
                        setInviteSubject(chosen.subjects.join(', '));
                        setInviteOfferBDT(chosen.salaryOfferBDT);
                      }
                    }}
                    className="w-full p-2.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] focus:bg-white focus:border-[#18181B] focus:outline-none text-[#18181B]"
                  >
                    <option value="">Direct Invitation</option>
                    {openMyPosts.map(p => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-[#18181B] mb-1">Class *</label>
                  <input
                    type="text"
                    required
                    value={inviteClass}
                    onChange={(e) => setInviteClass(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] focus:bg-white focus:border-[#18181B] focus:outline-none text-[#18181B]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#18181B] mb-1">Offer (৳/mo) *</label>
                  <input
                    type="number"
                    required
                    min={1000}
                    value={inviteOfferBDT}
                    onChange={(e) => setInviteOfferBDT(Number(e.target.value))}
                    className="w-full p-2.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] focus:bg-white focus:border-[#18181B] focus:outline-none text-[#18181B] font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#18181B] mb-1">Subjects *</label>
                <input
                  type="text"
                  required
                  value={inviteSubject}
                  onChange={(e) => setInviteSubject(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] focus:bg-white focus:border-[#18181B] focus:outline-none text-[#18181B]"
                />
              </div>

              <div>
                <label className="block font-semibold text-[#18181B] mb-1">Message</label>
                <textarea
                  rows={2}
                  value={inviteMessage}
                  onChange={(e) => setInviteMessage(e.target.value)}
                  placeholder="Share area, timing, or demo request..."
                  className="w-full p-2.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] focus:bg-white focus:border-[#18181B] focus:outline-none text-[#18181B] placeholder:text-[#858585]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsInviteOpen(false)}
                  className="h-10 px-5 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-[#18181B] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-10 px-5 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white font-bold cursor-pointer"
                >
                  Send Invite
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        {...buildTutorSharePayload(tutor)}
      />
    </div>
  );
};
