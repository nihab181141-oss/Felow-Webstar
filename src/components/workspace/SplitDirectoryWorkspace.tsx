import React, { useMemo, useState, useEffect, useRef, memo, useCallback } from 'react';
import {
  ArrowUpRight,
  ArrowRightLeft,
  BadgeCheck,
  BookOpen,
  Bookmark,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  GraduationCap,
  History,
  Loader2,
  MapPin,
  MessageCircle,
  Search,
  Send,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Trash2,
  Users,
  Briefcase,
  X
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BD_DISTRICTS_BY_DIVISION, POPULAR_SUBJECTS } from '../../data/bangladeshData';
import { BrandWordmark } from '../shared/BrandWordmark';
import { ShareModal } from '../shared/ShareModal';
import { HomeBentoHero } from './HomeBentoHero';
import { TuitionBentoHero } from './TuitionBentoHero';
import {
  TutorProfile,
  TutorPrivateContact,
  TuitionPost,
  TutorOfferPost,
  isTutorVerified,
  DEFAULT_PLACEHOLDER_AVATAR
} from '../../types';
import { fetchTutorProfileById } from '../../services/firebase';
import {
  buildWhatsAppUrl,
  launchWhatsAppUrl,
  sanitizeFacebookUrl,
  DEFAULT_TUTOR_WHATSAPP_MESSAGE
} from '../../utils/contactLinks';
import { buildTutorSharePayload, buildTuitionSharePayload } from '../../utils/shareLinks';
import { TutorReviewsSection } from '../tutors/TutorReviewsSection';
import { trackAnalyticsEvent } from '../../utils/analytics';
import { getLocationByDistrict } from '../../utils/routing';
import { matchesTutorSearchQuery, scoreTutorSearchMatch } from '../../utils/tutorSearch';
import {
  RecentSearchEntry,
  clearRecentSearches,
  loadRecentSearches,
  removeRecentSearch,
  saveRecentSearch
} from '../../utils/recentSearches';

const ALL_DISTRICTS = Array.from(new Set(Object.values(BD_DISTRICTS_BY_DIVISION).flat())).sort();

interface TutorCardItemProps {
  tutor: TutorProfile;
  index: number;
  isSelected: boolean;
  isSaved: boolean;
  openingWa: boolean;
  onPreview: (tutor: TutorProfile) => void;
  onOpenFullProfile: (tutor: TutorProfile) => void;
  onToggleSave: (tutorId: string) => void;
  onWhatsApp: (tutor: TutorProfile, e: React.MouseEvent) => void;
}

const TutorCardItem = memo<TutorCardItemProps>(({
  tutor,
  index,
  isSelected,
  isSaved,
  openingWa,
  onPreview,
  onOpenFullProfile,
  onToggleSave,
  onWhatsApp
}) => {
  const verified = isTutorVerified(tutor);
  const extraAreas = Math.max(0, tutor.preferredAreas.length - 3);

  const handleCardClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1280) {
      onPreview(tutor);
    } else {
      onOpenFullProfile(tutor);
    }
  };

  return (
    <article
      onClick={handleCardClick}
      className={`ivory-card ivory-card-hover p-4 sm:p-5 cursor-pointer space-y-4 ${
        isSelected
          ? 'xl:border-[#F47C68] xl:ring-1 xl:ring-[#F47C68] xl:bg-[#DCEBFA]/20'
          : ''
      }`}
    >
      {/* Top Identity Row */}
      <div className="flex items-start gap-3.5 sm:gap-4">
        <img
          src={tutor.profilePhotoURL || tutor.avatar || DEFAULT_PLACEHOLDER_AVATAR}
          alt={`${tutor.name} — ${tutor.university || 'University'} tutor in ${tutor.district}`}
          width={128}
          height={96}
          referrerPolicy="no-referrer"
          loading={index < 3 ? 'eager' : 'lazy'}
          fetchPriority={index === 0 ? 'high' : undefined}
          decoding="async"
          className="w-28 min-h-[84px] sm:w-32 sm:min-h-[96px] aspect-[4/3] rounded-2xl object-cover object-top border border-[#F1E1DC] shrink-0 bg-[#FFF3EF]"
        />

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h3 className="font-display text-base sm:text-lg font-bold text-[#252525] leading-snug break-words">
                  <a
                    href={`/tutors/${encodeURIComponent(tutor.id)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onOpenFullProfile(tutor);
                    }}
                    className="hover:text-[#C94A35] transition-colors"
                  >
                    {tutor.name}
                  </a>
                </h3>
                {verified && (
                  <BadgeCheck
                    className="w-4 h-4 sm:w-5 sm:h-5 text-[#D97706] fill-[#FDE68A] shrink-0"
                    aria-label="Verified Tutor"
                  />
                )}
              </div>
              <p className="text-xs sm:text-[13px] font-semibold text-[#C94A35] leading-snug break-words mt-0.5">
                {tutor.university || 'University Tutor'}
              </p>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(tutor.id);
              }}
              aria-label={isSaved ? 'Remove saved tutor' : 'Save tutor'}
              className={`w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#FFF3EF] cursor-pointer shrink-0 transition-colors ${
                isSaved ? 'text-[#C94A35] bg-[#FFF3EF]' : 'text-[#858585]'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#F47C68]' : ''}`} />
            </button>
          </div>

          <div className="text-xs text-[#252525] leading-relaxed break-words">
            {[
              tutor.department,
              tutor.academicYear,
              tutor.gpa ? `CGPA ${tutor.gpa}` : ''
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>

          {(tutor.collegeName || tutor.hscGpa || tutor.sscGpa) && (
            <div className="text-xs text-[#858585] leading-relaxed break-words">
              {[
                tutor.collegeName,
                tutor.hscGpa ? `HSC ${tutor.hscGpa}` : '',
                tutor.sscGpa ? `SSC ${tutor.sscGpa}` : ''
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          )}

          <div className="pt-0.5 flex items-start gap-1.5 text-xs text-[#252525] font-medium leading-snug">
            <MapPin className="w-3.5 h-3.5 text-[#F47C68] shrink-0 mt-0.5" />
            <span className="break-words">
              {tutor.preferredAreas.slice(0, 3).join(', ') || tutor.district}
              {extraAreas > 0 ? ` (+${extraAreas})` : ''}, {tutor.district}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#858585] tabular-nums">
            {tutor.rating > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#252525]">
                <Star className="w-3.5 h-3.5 text-[#F5A04E] fill-[#F5A04E] shrink-0" />
                <span>{tutor.rating.toFixed(1)}</span>
                <span className="text-[#858585] font-normal">({tutor.reviewCount})</span>
              </span>
            )}
            {tutor.rating > 0 && <span aria-hidden="true">·</span>}
            <span>
              {tutor.experienceYears > 0 ? `${tutor.experienceYears} yrs exp` : 'New Tutor'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-[#15803D]">{tutor.availability}</span>
          </div>
        </div>
      </div>

      {/* Headline & Bio Summary */}
      {(tutor.headline || tutor.bio) && (
        <div className="border-t border-[#F1E1DC] pt-3 space-y-1">
          {tutor.headline && (
            <p className="text-xs sm:text-[13px] font-semibold text-[#252525] leading-snug break-words">
              {tutor.headline}
            </p>
          )}
          {tutor.bio && (
            <p className="text-xs text-[#858585] leading-relaxed line-clamp-2 break-words">
              {tutor.bio}
            </p>
          )}
        </div>
      )}

      {/* Teaching Spec 2x2 Pastel Bento Mini-Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div className="min-w-0 bg-[#FFF6F3] border border-[#F5E4DF] rounded-2xl p-3">
          <div className="text-[11px] font-semibold text-[#858585]">Subjects</div>
          <div className="font-semibold text-[#18181B] mt-0.5 leading-snug break-words">
            {tutor.subjects.slice(0, 4).join(', ')}
            {tutor.subjects.length > 4 ? ` +${tutor.subjects.length - 4} more` : ''}
          </div>
        </div>

        <div className="min-w-0 bg-[#F4F1FF] border border-[#E6DFFD] rounded-2xl p-3">
          <div className="text-[11px] font-semibold text-[#858585]">Classes & Levels</div>
          <div className="font-semibold text-[#18181B] mt-0.5 leading-snug break-words">
            {tutor.classes.slice(0, 3).join(', ')}
            {tutor.classes.length > 3 ? ` +${tutor.classes.length - 3} more` : ''}
          </div>
        </div>

        <div className="min-w-0 bg-[#EFF6FF] border border-[#DCEBFA] rounded-2xl p-3">
          <div className="text-[11px] font-semibold text-[#858585]">Medium & Mode</div>
          <div className="text-[#18181B] font-medium mt-0.5 leading-snug break-words">
            {tutor.mediums.join(', ')} · {tutor.tuitionTypes.join(', ')}
          </div>
        </div>

        <div className="min-w-0 bg-[#FFF9E6] border border-[#F5E8C0] rounded-2xl p-3">
          <div className="text-[11px] font-semibold text-[#858585]">
            {tutor.achievements && tutor.achievements.length > 0
              ? 'Highlights'
              : 'Schedule & Gender'}
          </div>
          <div className="text-[#18181B] font-medium mt-0.5 leading-snug break-words">
            {tutor.achievements && tutor.achievements.length > 0
              ? tutor.achievements.slice(0, 2).join(' · ')
              : `${tutor.daysPerWeek.join('–')} days/wk · ${tutor.gender} Tutor`}
          </div>
        </div>
      </div>

      {/* Footer: Salary Range + Smooth Rounded-Full Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div className="min-w-0">
          <div className="font-mono text-sm sm:text-base font-bold text-[#252525] tabular-nums">
            ৳{tutor.expectedSalaryMin.toLocaleString()}–
            {tutor.expectedSalaryMax.toLocaleString()}
            <span className="text-xs font-sans font-normal text-[#858585]"> /month</span>
          </div>
          {tutor.completedTuitionsCount > 0 && (
            <div className="text-[11px] text-[#858585] tabular-nums">
              {tutor.completedTuitionsCount} tuitions completed · {tutor.gender} Tutor
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
          <a
            href={`/tutors/${encodeURIComponent(tutor.id)}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onOpenFullProfile(tutor);
            }}
            className="h-10 px-4 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold flex items-center justify-center transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            View Full Profile
          </a>

          <button
            type="button"
            disabled={openingWa}
            onClick={(e) => onWhatsApp(tutor, e)}
            className="h-10 px-4 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 shrink-0" />
            <span>{openingWa ? '...' : 'WhatsApp'}</span>
          </button>
        </div>
      </div>
    </article>
  );
});

TutorCardItem.displayName = 'TutorCardItem';

interface TuitionCardItemProps {
  post: TuitionPost;
  isSelected: boolean;
  isSaved: boolean;
  alreadyApplied: boolean;
  isOwn: boolean;
  onPreview: (post: TuitionPost) => void;
  onOpenFullDetail: (post: TuitionPost) => void;
  onToggleSave: (postId: string) => void;
  onApply: (post: TuitionPost, e: React.MouseEvent) => void;
}

const TuitionCardItem = memo<TuitionCardItemProps>(({
  post,
  isSelected,
  isSaved,
  alreadyApplied,
  isOwn,
  onPreview,
  onOpenFullDetail,
  onToggleSave,
  onApply
}) => {
  const initials = (post.learnerName || 'G')
    .split(' ')
    .map(w => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleCardClick = () => {
    if (typeof window !== 'undefined' && window.innerWidth >= 1280) {
      onPreview(post);
    } else {
      onOpenFullDetail(post);
    }
  };

  return (
    <article
      onClick={handleCardClick}
      className={`ivory-card ivory-card-hover p-4 sm:p-5 cursor-pointer space-y-3 ${
        isSelected
          ? 'xl:border-[#18181B] xl:ring-1 xl:ring-[#18181B] xl:bg-[#FCFBFA]'
          : ''
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-full bg-[#EFEAFF] border border-[#E1D8FF] text-[#18181B] font-bold text-xs flex items-center justify-center shrink-0">
          {initials}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#18181B] leading-snug break-words">
              <a
                href={`/tuitions/${encodeURIComponent(post.id)}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenFullDetail(post);
                }}
                className="hover:text-[#EB624B] transition-colors"
              >
                {post.title}
              </a>
            </h3>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleSave(post.id);
              }}
              aria-label={isSaved ? 'Unsave post' : 'Save post'}
              className={`w-9 h-9 rounded-full flex items-center justify-center hover:bg-[#FFF6F3] cursor-pointer shrink-0 transition-colors ${
                isSaved ? 'text-[#EB624B] bg-[#FFF6F3]' : 'text-[#6B6B6B]'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[#EB624B]' : ''}`} />
            </button>
          </div>

          <div className="text-xs text-[#6B6B6B] leading-relaxed break-words">
            <span className="font-semibold text-[#18181B]">{post.learnerName}</span>
            <span> · {post.area}, {post.district}</span>
            <span> · {post.postedDate}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-[#FFF6F3] border border-[#F5E4DF] px-3 py-2 text-[#18181B] leading-snug break-words">
              <span className="font-bold">{post.classGrade}</span>
              <span className="text-[#52525B]"> · {post.subjects.slice(0, 3).join(', ')}</span>
            </div>
            <div className="rounded-xl bg-[#DCEBFA]/70 border border-[#C6DDF5] px-3 py-2 text-[#52525B] tabular-nums flex flex-wrap items-center gap-x-1.5">
              <span className="font-mono font-bold text-[#18181B]">
                ৳{post.salaryOfferBDT.toLocaleString()}/mo
              </span>
              <span>· {post.daysPerWeek}d/wk · {post.tuitionType}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <a
              href={`/tuitions/${encodeURIComponent(post.id)}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenFullDetail(post);
              }}
              className="h-9 px-4 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-bold flex items-center justify-center cursor-pointer whitespace-nowrap transition-colors"
            >
              Details
            </a>

            {isOwn ? (
              <span className="text-xs font-semibold text-[#EB624B] whitespace-nowrap tabular-nums px-2">
                {post.totalApplicants} applicants
              </span>
            ) : alreadyApplied ? (
              <span className="text-xs font-semibold text-[#15803D] whitespace-nowrap px-2">
                Applied
              </span>
            ) : (
              <button
                type="button"
                onClick={(e) => onApply(post, e)}
                className="h-9 px-4 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs font-bold cursor-pointer whitespace-nowrap transition-all active:scale-[0.98]"
              >
                Apply
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
});

TuitionCardItem.displayName = 'TuitionCardItem';

export const SplitDirectoryWorkspace: React.FC = () => {
  const {
    tutors,
    tuitionPosts,
    tutorOfferPosts,
    applications,
    activeView,
    setActiveView,
    directoryTab,
    setDirectoryTab,
    districtFilter,
    setDistrictFilter,
    searchQuery,
    setSearchQuery,
    selectedTutor,
    setSelectedTutor,
    selectedTuition,
    setSelectedTuition,
    viewTutorDetail,
    viewTuitionDetail,
    savedTutorIds,
    toggleSaveTutor,
    savedTuitionIds,
    toggleSaveTuition,
    canViewTutorWhatsApp,
    canViewLearnerWhatsApp,
    getTutorContactInfo,
    getTuitionPrivateContact,
    hasAppliedToPost,
    getUserApplicationForPost,
    withdrawApplication,
    updateApplicationStatus,
    sendInvitation,
    setIsApplyModalOpen,
    openEditTuitionModal,
    deleteTuitionPost,
    transferTuitionPostToTutorOffer,
    openCreateTuitionModal,
    currentUser,
    currentRole,
    isAuthenticated,
    setIsAuthModalOpen,
    setAuthModalMode,
    openLoginForPortal,
    submitReport,
    showToast,
    language,
    isMarketplaceLoading,
    setIsTutorSearchOpen
  } = useApp();

  const [subjectFilter, setSubjectFilter] = useState('All');
  const [rateRangeFilter, setRateRangeFilter] = useState<
    'all' | 'under-4k' | '4k-8k' | '8k-12k' | '12k-plus' | 'custom'
  >('all');
  const [customMinRate, setCustomMinRate] = useState('');
  const [customMaxRate, setCustomMaxRate] = useState('');
  const [verifiedOnlyFilter, setVerifiedOnlyFilter] = useState(false);
  const [showAllOffers, setShowAllOffers] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [recentSearches, setRecentSearches] = useState<RecentSearchEntry[]>(() =>
    loadRecentSearches()
  );
  const skipNextQuerySaveRef = useRef(false);
  const [openingWaId, setOpeningWaId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<'about' | 'reviews'>('about');
  const [privateContact, setPrivateContact] = useState<TutorPrivateContact | null>(null);
  const [activeTuitionPrivateWa, setActiveTuitionPrivateWa] = useState('');
  const [transferringTuitionId, setTransferringTuitionId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(10);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const directorySectionRef = useRef<HTMLDivElement | null>(null);

  const scrollToDirectory = () => {
    directorySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Invite modal state for invite-gated tutors
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [selectedPostId, setSelectedPostId] = useState('');
  const [inviteClass, setInviteClass] = useState('');
  const [inviteSubject, setInviteSubject] = useState('');
  const [inviteOfferBDT, setInviteOfferBDT] = useState(8000);
  const [inviteMessage, setInviteMessage] = useState('');
  const [shareTarget, setShareTarget] = useState<
    { kind: 'tutor'; tutor: TutorProfile } | { kind: 'tuition'; post: TuitionPost } | null
  >(null);

  const q = searchQuery.trim().toLowerCase();

  const resolvedRateBounds = useMemo(() => {
    if (rateRangeFilter === 'under-4k') return { min: 0, max: 4000 };
    if (rateRangeFilter === '4k-8k') return { min: 4000, max: 8000 };
    if (rateRangeFilter === '8k-12k') return { min: 8000, max: 12000 };
    if (rateRangeFilter === '12k-plus') return { min: 12000, max: Infinity };
    if (rateRangeFilter === 'custom') {
      const min = customMinRate ? Math.max(0, Number(customMinRate)) : 0;
      const max = customMaxRate ? Math.max(0, Number(customMaxRate)) : Infinity;
      return { min, max: max >= min ? max : Infinity };
    }
    return null;
  }, [rateRangeFilter, customMinRate, customMaxRate]);

  const filteredTutors = useMemo(() => {
    const matched = tutors.filter(tutor => {
      if (tutor.isPublished === false || tutor.profileVisibility === 'hidden') return false;
      if (districtFilter !== 'All' && tutor.district !== districtFilter) return false;
      if (subjectFilter !== 'All' && !tutor.subjects.includes(subjectFilter)) return false;
      if (verifiedOnlyFilter && !isTutorVerified(tutor)) return false;
      if (resolvedRateBounds) {
        const tMin = tutor.expectedSalaryMin || 0;
        const tMax = tutor.expectedSalaryMax || tMin || 0;
        if (tMax < resolvedRateBounds.min || tMin > resolvedRateBounds.max) return false;
      }
      if (q && !matchesTutorSearchQuery(tutor, q)) return false;
      return true;
    });
    if (!q) return matched;
    return [...matched].sort((a, b) => scoreTutorSearchMatch(b, q) - scoreTutorSearchMatch(a, q));
  }, [tutors, districtFilter, subjectFilter, verifiedOnlyFilter, resolvedRateBounds, q]);

  const filteredTutorOffers = useMemo<TutorOfferPost[]>(() => {
    return tutorOfferPosts.filter(offer => {
      if (offer.status !== 'open') return false;
      if (districtFilter !== 'All' && offer.district !== districtFilter) return false;
      if (subjectFilter !== 'All' && !offer.subjects.includes(subjectFilter)) return false;
      if (resolvedRateBounds) {
        const oMin = offer.expectedSalaryMin || 0;
        const oMax = offer.expectedSalaryMax || oMin || 0;
        if (oMax < resolvedRateBounds.min || oMin > resolvedRateBounds.max) return false;
      }
      if (q) {
        const hay = [
          offer.title,
          offer.tutorName,
          offer.tutorUniversity,
          offer.tutorDepartment,
          offer.headline,
          offer.district,
          offer.upazila,
          offer.experienceSummary,
          offer.teachingMethod,
          ...offer.subjects,
          ...offer.classes,
          ...offer.preferredAreas
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!q.split(/\s+/).every(tok => hay.includes(tok))) return false;
      }
      return true;
    });
  }, [tutorOfferPosts, districtFilter, subjectFilter, resolvedRateBounds, q]);

  const filteredTuitions = useMemo(() => {
    return tuitionPosts.filter(post => {
      if (post.status !== 'open') return false;
      if (districtFilter !== 'All' && post.district !== districtFilter) return false;
      if (subjectFilter !== 'All' && !post.subjects.includes(subjectFilter)) return false;
      if (q) {
        const hay = [
          post.title,
          post.learnerName,
          post.classGrade,
          post.curriculum,
          post.medium,
          post.tuitionType,
          post.preferredUniversity,
          post.requirementsDescription,
          post.district,
          post.area,
          ...post.subjects
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!q.split(/\s+/).every(tok => hay.includes(tok))) return false;
      }
      return true;
    });
  }, [tuitionPosts, districtFilter, subjectFilter, q]);

  useEffect(() => {
    setVisibleCount(10);
  }, [directoryTab, districtFilter, subjectFilter, rateRangeFilter, customMinRate, customMaxRate, verifiedOnlyFilter, q]);

  useEffect(() => {
    if (!q && districtFilter === 'All' && subjectFilter === 'All') return;
    const timer = window.setTimeout(() => {
      trackAnalyticsEvent('tutor_search', {
        tab: directoryTab,
        district: districtFilter !== 'All' ? districtFilter : undefined,
        subject: subjectFilter !== 'All' ? subjectFilter : undefined,
        has_query: q.length > 0
      });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [directoryTab, districtFilter, subjectFilter, q]);

  // Persist last 5 location selections
  useEffect(() => {
    if (districtFilter === 'All') return;
    setRecentSearches(
      saveRecentSearch({
        kind: 'location',
        label: districtFilter,
        district: districtFilter
      })
    );
  }, [districtFilter]);

  // Persist last 5 subject selections
  useEffect(() => {
    if (subjectFilter === 'All') return;
    setRecentSearches(
      saveRecentSearch({
        kind: 'subject',
        label: subjectFilter,
        subject: subjectFilter
      })
    );
  }, [subjectFilter]);

  // Persist settled search queries (debounced to avoid keystroke noise)
  useEffect(() => {
    const clean = searchQuery.trim();
    if (clean.length < 2) return;
    if (skipNextQuerySaveRef.current) {
      skipNextQuerySaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      setRecentSearches(
        saveRecentSearch({
          kind: 'query',
          label: clean,
          query: clean
        })
      );
    }, 850);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const applyRecentSearch = (entry: RecentSearchEntry) => {
    if (entry.kind === 'location' && entry.district) {
      setDistrictFilter(entry.district);
    } else if (entry.kind === 'subject' && entry.subject) {
      setSubjectFilter(entry.subject);
    } else if (entry.query) {
      skipNextQuerySaveRef.current = true;
      setSearchQuery(entry.query);
    }
    setRecentSearches(
      saveRecentSearch({
        kind: entry.kind,
        label: entry.label,
        query: entry.query,
        district: entry.district,
        subject: entry.subject
      })
    );
  };

  const activeFeedLength =
    directoryTab === 'tutors' ? filteredTutors.length : filteredTuitions.length;
  const visibleTutors = useMemo(
    () => filteredTutors.slice(0, visibleCount),
    [filteredTutors, visibleCount]
  );
  const visibleTuitions = useMemo(
    () => filteredTuitions.slice(0, visibleCount),
    [filteredTuitions, visibleCount]
  );
  const hasMoreItems = visibleCount < activeFeedLength;

  useEffect(() => {
    if (!hasMoreItems) return;
    const node = loadMoreRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount(prev => Math.min(activeFeedLength, prev + 10));
        }
      },
      { rootMargin: '450px' }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreItems, activeFeedLength]);

  const activeTutor: TutorProfile | null = useMemo(() => {
    if (selectedTutor && filteredTutors.some(t => t.id === selectedTutor.id)) {
      return filteredTutors.find(t => t.id === selectedTutor.id) || selectedTutor;
    }
    return filteredTutors[0] || null;
  }, [selectedTutor, filteredTutors]);

  const activeTuition: TuitionPost | null = useMemo(() => {
    if (selectedTuition && filteredTuitions.some(p => p.id === selectedTuition.id)) {
      return filteredTuitions.find(p => p.id === selectedTuition.id) || selectedTuition;
    }
    return filteredTuitions[0] || null;
  }, [selectedTuition, filteredTuitions]);

  useEffect(() => {
    let active = true;
    setPrivateContact(null);
    if (!activeTutor) return;
    const canView = canViewTutorWhatsApp(activeTutor);
    if (
      isAuthenticated &&
      canView &&
      (!activeTutor.whatsappNumber || !activeTutor.facebookUrl)
    ) {
      getTutorContactInfo(activeTutor.uid || activeTutor.id).then(info => {
        if (active && info) setPrivateContact(info);
      });
    }
    return () => {
      active = false;
    };
  }, [
    activeTutor?.id,
    activeTutor?.uid,
    activeTutor?.whatsappNumber,
    activeTutor?.facebookUrl,
    isAuthenticated,
    canViewTutorWhatsApp,
    getTutorContactInfo
  ]);

  const activeTuitionCanViewWa = activeTuition ? canViewLearnerWhatsApp(activeTuition.learnerId) : false;

  useEffect(() => {
    let active = true;
    setActiveTuitionPrivateWa('');
    if (
      !activeTuition ||
      !isAuthenticated ||
      !activeTuitionCanViewWa ||
      activeTuition.whatsappNumber
    ) {
      return;
    }
    getTuitionPrivateContact(activeTuition.id).then(priv => {
      if (active && priv?.whatsappNumber) {
        setActiveTuitionPrivateWa(priv.whatsappNumber);
      }
    });
    return () => {
      active = false;
    };
  }, [
    activeTuition?.id,
    activeTuition?.whatsappNumber,
    isAuthenticated,
    activeTuitionCanViewWa,
    getTuitionPrivateContact
  ]);

  const openMyPosts = tuitionPosts.filter(
    p => p.learnerId === currentUser.id && p.status === 'open'
  );

  const openInviteForTutor = (tutor: TutorProfile) => {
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

  const openTutorWhatsApp = async (tutor: TutorProfile, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!isAuthenticated) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Sign in with Google to message tutors on WhatsApp.', 'info');
      return;
    }

    if (!canViewTutorWhatsApp(tutor)) {
      setSelectedTutor(tutor);
      openInviteForTutor(tutor);
      showToast('Send a quick invite to unlock WhatsApp contact with this tutor.', 'info');
      return;
    }

    let phone =
      (activeTutor?.id === tutor.id
        ? privateContact?.normalizedWhatsappNumber || privateContact?.whatsappNumber
        : undefined) ||
      tutor.normalizedWhatsappNumber ||
      tutor.whatsappNumber ||
      tutor.phone;

    if (!phone) {
      setOpeningWaId(tutor.id);
      try {
        const priv = await getTutorContactInfo(tutor.uid || tutor.id);
        phone = priv?.normalizedWhatsappNumber || priv?.whatsappNumber || '';
      } finally {
        setOpeningWaId(null);
      }
    }

    const subjectList = tutor.subjects.slice(0, 3).join(', ') || 'Tutoring';
    const prefilledMsg = `${DEFAULT_TUTOR_WHATSAPP_MESSAGE} (Tutor: ${tutor.name}, Subjects: ${subjectList}, District: ${tutor.district})`;
    const url = buildWhatsAppUrl(phone, prefilledMsg);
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
      viewTutorDetail(tutor);
      showToast('WhatsApp number is not available on this profile yet.', 'info');
    }
  };

  const handlePreviewTutor = useCallback((t: TutorProfile) => {
    setSelectedTutor(t);
    setInspectorTab('about');
  }, []);

  const handleOpenFullTutorProfile = useCallback((t: TutorProfile) => {
    trackAnalyticsEvent('tutor_profile_view', {
      district: t.district
    });
    viewTutorDetail(t);
  }, [viewTutorDetail]);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTutor) return;
    await sendInvitation(
      activeTutor,
      inviteMessage.trim() ||
        `Hello ${activeTutor.name}, we would like to discuss tuition for ${inviteClass} (${inviteSubject}).`,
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

  const activeFilterCount =
    (districtFilter !== 'All' ? 1 : 0) +
    (subjectFilter !== 'All' ? 1 : 0) +
    (rateRangeFilter !== 'all' ? 1 : 0) +
    (verifiedOnlyFilter ? 1 : 0) +
    (q.length > 0 ? 1 : 0);

  const hasFilters = activeFilterCount > 0;

  const resetAllFilters = () => {
    setDistrictFilter('All');
    setSubjectFilter('All');
    setRateRangeFilter('all');
    setCustomMinRate('');
    setCustomMaxRate('');
    setVerifiedOnlyFilter(false);
    setSearchQuery('');
  };

  const activeTutorVerified = activeTutor ? isTutorVerified(activeTutor) : false;
  const activeTutorSaved = activeTutor ? savedTutorIds.includes(activeTutor.id) : false;
  const activeTutorCanWa = activeTutor ? canViewTutorWhatsApp(activeTutor) : false;
  const activeTutorFb = sanitizeFacebookUrl(
    privateContact?.facebookUrl || activeTutor?.facebookUrl
  );

  const activeTuitionSaved = activeTuition ? savedTuitionIds.includes(activeTuition.id) : false;
  const activeTuitionOwn = activeTuition ? activeTuition.learnerId === currentUser.id : false;
  const activeTuitionApp = activeTuition ? getUserApplicationForPost(activeTuition.id) : undefined;
  const activeTuitionApps = activeTuition
    ? applications.filter(a => a.tuitionPostId === activeTuition.id && a.status !== 'withdrawn')
    : [];
  const activeTuitionResolvedPhone = activeTuition
    ? activeTuition.whatsappNumber || activeTuitionApp?.guardianWhatsApp || activeTuitionPrivateWa
    : '';
  const activeTuitionWa =
    activeTuition && activeTuitionCanViewWa && activeTuitionResolvedPhone
      ? buildWhatsAppUrl(
          activeTuitionResolvedPhone,
          `Assalamu Alaikum ${activeTuition.learnerName}, following up on "${activeTuition.title}" on FeLoW WebStaR.`
        )
      : null;

  const activeLocationInfo = getLocationByDistrict(districtFilter);

  const isTuitionsMode = activeView === 'tuitions' || directoryTab === 'tuitions';

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#FCFBFA] text-left">
      {isTuitionsMode ? (
        <TuitionBentoHero
          tuitionPosts={tuitionPosts}
          subjectFilter={subjectFilter}
          setSubjectFilter={setSubjectFilter}
          savedTuitionIds={savedTuitionIds}
          onToggleSaveTuition={toggleSaveTuition}
          onOpenTuitionDetail={(post) => {
            trackAnalyticsEvent('tuition_view', {
              district: post.district
            });
            viewTuitionDetail(post);
          }}
          onScrollToDirectory={scrollToDirectory}
        />
      ) : (
        <HomeBentoHero
          tutors={tutors}
          tuitionPosts={tuitionPosts}
          subjectFilter={subjectFilter}
          setSubjectFilter={setSubjectFilter}
          savedTutorIds={savedTutorIds}
          onToggleSaveTutor={toggleSaveTutor}
          onOpenTutorProfile={(t) => {
            trackAnalyticsEvent('tutor_profile_view', {
              district: t.district
            });
            viewTutorDetail(t);
          }}
          onScrollToDirectory={scrollToDirectory}
        />
      )}

      <div
        id="directory-feed"
        ref={directorySectionRef}
        className="max-w-[1440px] mx-auto py-5 sm:py-6 px-3 sm:px-5 flex flex-col lg:flex-row gap-5 items-start scroll-mt-20"
      >
        {/* TUTORS DIRECTORY FILTERING SIDEBAR (Desktop lg+) */}
        {directoryTab === 'tutors' && (
          <aside
            aria-label={language === 'bn' ? 'টিউটর ফিল্টার সাইডবার' : 'Tutor filters sidebar'}
            className="hidden lg:block w-[252px] xl:w-[248px] shrink-0 lg:sticky lg:top-[84px]"
          >
            <div className="ivory-card p-4 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#EFEAE7]">
                <div className="flex items-center gap-1.5 font-display text-sm font-extrabold text-[#18181B]">
                  <SlidersHorizontal className="w-4 h-4 text-[#EB624B] shrink-0" />
                  <span>{language === 'bn' ? 'ফিল্টার টিউটর' : 'Filter Tutors'}</span>
                </div>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-[11px] font-bold text-[#C94A35] hover:underline cursor-pointer"
                  >
                    {language === 'bn' ? 'রিসেট' : 'Reset'}
                  </button>
                )}
              </div>

              {/* Location Filter */}
              <div className="space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wide text-[#52525B]">
                  {language === 'bn' ? 'লোকেশন (জেলা)' : 'Location'}
                </label>
                <select
                  value={districtFilter}
                  onChange={(e) => setDistrictFilter(e.target.value)}
                  aria-label="Filter tutors by district"
                  className="w-full h-9 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs font-semibold text-[#18181B] focus:bg-white focus:border-[#18181B] focus:outline-none cursor-pointer"
                >
                  <option value="All">{language === 'bn' ? 'সকল জেলা' : 'All Locations'}</option>
                  {ALL_DISTRICTS.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {['All', 'Dhaka', 'Chattogram', 'Rajshahi', 'Sylhet', 'Khulna'].map(city => {
                    const active = districtFilter === city;
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() => setDistrictFilter(city)}
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#18181B] text-white'
                            : 'bg-[#F8F6F5] text-[#52525B] hover:bg-[#EAE4E1] hover:text-[#18181B]'
                        }`}
                      >
                        {city === 'All' ? (language === 'bn' ? 'সব' : 'All') : city}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Subject Filter */}
              <div className="space-y-2 pt-2 border-t border-[#EFEAE7]">
                <label className="block text-[11px] font-bold uppercase tracking-wide text-[#52525B]">
                  {language === 'bn' ? 'বিষয় (Subject)' : 'Subject'}
                </label>
                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  aria-label="Filter tutors by subject"
                  className="w-full h-9 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs font-semibold text-[#18181B] focus:bg-white focus:border-[#18181B] focus:outline-none cursor-pointer"
                >
                  <option value="All">{language === 'bn' ? 'সকল বিষয়' : 'All Subjects'}</option>
                  {POPULAR_SUBJECTS.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {['Higher Mathematics', 'Physics', 'Chemistry', 'English Language & Grammar'].map(sub => {
                    const active = subjectFilter === sub;
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setSubjectFilter(active ? 'All' : sub)}
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors truncate max-w-full ${
                          active
                            ? 'bg-[#EB624B] text-white'
                            : 'bg-[#FFF6F3] text-[#18181B] border border-[#F5E4DF] hover:bg-[#FFE8E1]'
                        }`}
                      >
                        {sub === 'Higher Mathematics'
                          ? 'Higher Math'
                          : sub === 'English Language & Grammar'
                            ? 'English'
                            : sub}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hourly / Monthly Rate Range Filter */}
              <div className="space-y-2 pt-2 border-t border-[#EFEAE7]">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-[#52525B]">
                    {language === 'bn' ? 'সম্মানী সীমা (BDT)' : 'Rate Range (BDT)'}
                  </span>
                  <span className="text-[10px] text-[#858585]">Mo / ~Hr</span>
                </div>
                <div className="space-y-1.5">
                  {(
                    [
                      { id: 'all', label: 'Any Rate', sub: 'All fees' },
                      { id: 'under-4k', label: 'Up to ৳4,000/mo', sub: '~৳330/hr' },
                      { id: '4k-8k', label: '৳4,000 – ৳8,000/mo', sub: '~৳330–৳650/hr' },
                      { id: '8k-12k', label: '৳8,000 – ৳12,000/mo', sub: '~৳650–৳1,000/hr' },
                      { id: '12k-plus', label: '৳12,000+/mo', sub: '~৳1,000+/hr' }
                    ] as const
                  ).map(opt => {
                    const active = rateRangeFilter === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setRateRangeFilter(opt.id);
                          setCustomMinRate('');
                          setCustomMaxRate('');
                        }}
                        className={`w-full px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#EFEAFF] border-[#7C5DFA]/50 text-[#18181B] font-bold'
                            : 'bg-[#F8F6F5] border-[#EAE4E1] text-[#52525B] hover:text-[#18181B]'
                        }`}
                      >
                        <span className="truncate tabular-nums">{opt.label}</span>
                        <span className="text-[10px] font-mono text-[#6B6B6B] shrink-0 tabular-nums">
                          {opt.sub}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Min-Max Monthly Fee */}
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={customMinRate}
                    onChange={(e) => {
                      setCustomMinRate(e.target.value);
                      setRateRangeFilter('custom');
                    }}
                    placeholder="Min ৳"
                    aria-label="Minimum monthly rate in BDT"
                    className="w-full h-8 px-2.5 rounded-lg bg-[#F6F4F3] border border-[#EAE4E1] text-xs font-mono text-[#18181B] focus:bg-white focus:border-[#18181B] focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={customMaxRate}
                    onChange={(e) => {
                      setCustomMaxRate(e.target.value);
                      setRateRangeFilter('custom');
                    }}
                    placeholder="Max ৳"
                    aria-label="Maximum monthly rate in BDT"
                    className="w-full h-8 px-2.5 rounded-lg bg-[#F6F4F3] border border-[#EAE4E1] text-xs font-mono text-[#18181B] focus:bg-white focus:border-[#18181B] focus:outline-none"
                  />
                </div>
              </div>

              {/* Verified Only Toggle */}
              <div className="pt-2 border-t border-[#EFEAE7]">
                <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                  <span className="flex items-center gap-1.5 font-semibold text-[#18181B]">
                    <BadgeCheck className="w-4 h-4 text-[#D97706] fill-[#FDE68A] shrink-0" />
                    <span>{language === 'bn' ? 'শুধু ভেরিফাইড টিউটর' : 'Verified Tutors Only'}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={verifiedOnlyFilter}
                    onChange={(e) => setVerifiedOnlyFilter(e.target.checked)}
                    className="w-4 h-4 accent-[#D97706] rounded cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </aside>
        )}

        {/* MASTER LIST PANE */}
        <section
          className={`w-full max-w-3xl mx-auto lg:mx-0 shrink-0 space-y-4 ${
            directoryTab === 'tutors'
              ? 'lg:flex-1 lg:min-w-0 xl:flex-none xl:w-[490px] 2xl:w-[540px]'
              : 'xl:w-[540px] 2xl:w-[600px]'
          }`}
        >
          <div className="px-0.5 space-y-1">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#18181B] leading-snug">
              {isTuitionsMode
                ? activeLocationInfo
                  ? language === 'bn'
                    ? `${activeLocationInfo.banglaName}-য় খোলা টিউশন তালিকা`
                    : `Open Tuitions in ${activeLocationInfo.displayName}`
                  : language === 'bn'
                    ? 'সকল খোলা টিউশন তালিকা'
                    : 'All Open Tuition Listings'
                : activeLocationInfo
                  ? language === 'bn'
                    ? `${activeLocationInfo.banglaName}-য় টিউটর তালিকা`
                    : `Verified Tutors in ${activeLocationInfo.displayName}`
                  : language === 'bn'
                    ? 'সকল বিশ্ববিদ্যালয় টিউটর ডিরেক্টরি'
                    : 'All Verified University Tutors'}
            </h2>
            {activeLocationInfo ? (
              <p className="text-xs text-[#6B6B6B] leading-relaxed">
                {language === 'bn'
                  ? `কভার করা এলাকা: ${activeLocationInfo.highlights}`
                  : `Covering ${activeLocationInfo.highlights}.`}
              </p>
            ) : (
              <p className="text-xs text-[#6B6B6B] leading-relaxed">
                {language === 'bn'
                  ? 'ঢাকা, রাজশাহী, চট্টগ্রাম, সিলেটসহ সারাদেশে টিউটর প্রোফাইল ও টিউশন খুঁজে সরাসরি WhatsApp-এ যোগাযোগ করুন।'
                  : 'Discover tutor profiles, explore open home or online tuition listings, and connect directly through WhatsApp.'}
              </p>
            )}
          </div>

          {/* Mobile Full-Width Search + District Filter */}
          <div className="md:hidden space-y-2.5">
            <div className="flex items-center bg-[#F6F4F3] rounded-full border border-[#EAE4E1] focus-within:border-[#18181B] focus-within:bg-white px-3.5 h-11 transition-colors">
              <Search className="w-4 h-4 text-[#6B6B6B] shrink-0 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const clean = searchQuery.trim();
                    if (clean.length >= 2) {
                      skipNextQuerySaveRef.current = true;
                      setRecentSearches(
                        saveRecentSearch({
                          kind: 'query',
                          label: clean,
                          query: clean
                        })
                      );
                    }
                    e.currentTarget.blur();
                  }
                }}
                placeholder={
                  language === 'bn'
                    ? 'টিউটরের নাম, প্রোফাইল, বিষয় বা এলাকা খুঁজুন...'
                    : 'Search tutor name, profile, subject, area...'
                }
                className="flex-1 min-w-0 bg-transparent px-2.5 text-sm text-[#18181B] placeholder:text-[#858585] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="w-7 h-7 rounded-full bg-[#EAE4E1] flex items-center justify-center text-[#18181B] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {q.length > 0 && !isTuitionsMode && (
              <div className="bg-white rounded-2xl border border-[#EFEAE7] shadow-[0_10px_28px_rgba(24,24,27,0.08)] overflow-hidden">
                <div className="px-3.5 py-2 bg-[#F8F6F5] border-b border-[#EFEAE7] flex items-center justify-between text-[11px] font-bold text-[#52525B]">
                  <span>
                    {language === 'bn'
                      ? `টিউটর অ্যাকাউন্ট (${filteredTutors.length})`
                      : `Matching Tutor Profiles (${filteredTutors.length})`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsTutorSearchOpen(true)}
                    className="text-[#C94A35] hover:underline cursor-pointer"
                  >
                    {language === 'bn' ? 'পূর্ণ সার্চ →' : 'Full Search →'}
                  </button>
                </div>
                {filteredTutors.length === 0 ? (
                  <div className="px-3.5 py-3 text-xs text-[#6B6B6B]">
                    {language === 'bn'
                      ? `"${searchQuery.trim()}" নামে কোনো টিউটর প্রোফাইল পাওয়া যায়নি।`
                      : `No tutor profiles matched "${searchQuery.trim()}".`}
                  </div>
                ) : (
                  <div className="divide-y divide-[#F6F4F3]">
                    {filteredTutors.slice(0, 5).map(tutor => (
                      <button
                        key={tutor.id}
                        type="button"
                        onClick={() => viewTutorDetail(tutor)}
                        className="w-full px-3.5 py-2.5 hover:bg-[#FFF6F3] flex items-center justify-between gap-2.5 text-left cursor-pointer transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <img
                            src={tutor.profilePhotoURL || tutor.avatar || DEFAULT_PLACEHOLDER_AVATAR}
                            alt={tutor.name}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover border border-[#EFEAE7] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#18181B] flex items-center gap-1 truncate">
                              <span className="truncate">{tutor.name}</span>
                              {isTutorVerified(tutor) && (
                                <BadgeCheck className="w-3.5 h-3.5 text-[#EB624B] shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] text-[#6B6B6B] truncate">
                              {[tutor.university, tutor.department, tutor.district]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          </div>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-[#858585] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              aria-label="Filter by district"
              className="w-full h-10 px-4 rounded-full bg-[#F6F4F3] border border-[#EAE4E1] text-xs font-bold text-[#18181B] focus:border-[#18181B] focus:outline-none"
            >
              <option value="All">All Districts in Bangladesh</option>
              {ALL_DISTRICTS.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          {/* Quiet Guest Quick Sign-In Strip (strictly separated; no cross-role promo for signed-in learners) */}
          {!isAuthenticated && (
            <div className="ivory-card bg-[#FFF6F3] border-[#F5E4DF] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-bold text-[#18181B]">
                  {language === 'bn' ? 'সরাসরি WhatsApp-এ যোগাযোগ করুন' : 'Connect directly on WhatsApp'}
                </div>
                <div className="text-xs text-[#6B6B6B] leading-snug">
                  {language === 'bn'
                    ? 'টিউটর পেজ খুলতে বা মেসেজ দিতে সাইন ইন করুন'
                    : 'Sign in with Google to message or post'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('login');
                  setIsAuthModalOpen(true);
                }}
                className="h-9 px-4 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-all"
              >
                {language === 'bn' ? 'সাইন ইন' : 'Sign In'}
              </button>
            </div>
          )}

          {/* Instant Tutors | Tuitions Segmented Switch + Mobile/Quick Filter Controls */}
          <div className="ivory-card p-3 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1 bg-[#F6F4F3] p-1 rounded-full self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    if (isTuitionsMode) {
                      setDirectoryTab('tutors');
                      setActiveView('tutors');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                  className={`h-9 px-4 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                    !isTuitionsMode
                      ? 'bg-[#18181B] text-white shadow-xs font-bold'
                      : 'text-[#6B6B6B] hover:text-[#18181B]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span>{language === 'bn' ? 'টিউটর' : 'Tutors'}</span>
                  <span className="tabular-nums opacity-75">({filteredTutors.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!isTuitionsMode) {
                      setDirectoryTab('tuitions');
                      setActiveView('tuitions');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }
                  }}
                  className={`h-9 px-4 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
                    isTuitionsMode
                      ? 'bg-[#18181B] text-white shadow-xs font-bold'
                      : 'text-[#6B6B6B] hover:text-[#18181B]'
                  }`}
                >
                  <Briefcase className="w-3.5 h-3.5 shrink-0" />
                  <span>{language === 'bn' ? 'টিউশন' : 'Tuitions'}</span>
                  <span className="tabular-nums opacity-75">({filteredTuitions.length})</span>
                </button>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {directoryTab === 'tutors' && (
                  <button
                    type="button"
                    onClick={() => setMobileFiltersOpen(prev => !prev)}
                    className={`lg:hidden h-9 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 border transition-colors ${
                      mobileFiltersOpen || activeFilterCount > 0
                        ? 'bg-[#FFF6F3] border-[#EB624B]/50 text-[#C94A35]'
                        : 'bg-[#F6F4F3] border-[#EAE4E1] text-[#18181B]'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span>{language === 'bn' ? 'ফিল্টার' : 'Filters'}</span>
                    {activeFilterCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-[#EB624B] text-white text-[10px] font-mono tabular-nums">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                )}

                <select
                  value={subjectFilter}
                  onChange={(e) => setSubjectFilter(e.target.value)}
                  aria-label="Filter by subject"
                  className="flex-1 sm:flex-initial h-9 px-3.5 rounded-full bg-[#F6F4F3] text-xs font-bold text-[#18181B] border border-[#EAE4E1] focus:border-[#18181B] focus:outline-none cursor-pointer sm:max-w-[200px]"
                >
                  <option value="All">{language === 'bn' ? 'সকল বিষয়' : 'All Subjects'}</option>
                  {POPULAR_SUBJECTS.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>

                {hasFilters && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="h-9 px-3.5 rounded-full bg-[#EFEAFF] text-xs font-bold text-[#18181B] hover:bg-[#E1D8FF] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Mobile / Tablet Expandable Tutors Filter Panel */}
            {directoryTab === 'tutors' && mobileFiltersOpen && (
              <div className="lg:hidden pt-3 border-t border-[#EFEAE7] space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                      {language === 'bn' ? 'লোকেশন (জেলা)' : 'Location (District)'}
                    </label>
                    <select
                      value={districtFilter}
                      onChange={(e) => setDistrictFilter(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs font-semibold text-[#18181B]"
                    >
                      <option value="All">All Locations</option>
                      {ALL_DISTRICTS.map(d => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#52525B] mb-1">
                      {language === 'bn' ? 'সম্মানী সীমা' : 'Rate Range (Monthly / ~Hr)'}
                    </label>
                    <select
                      value={rateRangeFilter}
                      onChange={(e) => setRateRangeFilter(e.target.value as any)}
                      className="w-full h-9 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs font-semibold text-[#18181B]"
                    >
                      <option value="all">Any Rate Range</option>
                      <option value="under-4k">Up to ৳4,000/mo (~৳330/hr)</option>
                      <option value="4k-8k">৳4,000 – ৳8,000/mo (~৳330–৳650/hr)</option>
                      <option value="8k-12k">৳8,000 – ৳12,000/mo (~৳650–৳1,000/hr)</option>
                      <option value="12k-plus">৳12,000+/mo (~৳1,000+/hr)</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between gap-2 pt-1 cursor-pointer select-none">
                  <span className="flex items-center gap-1.5 font-semibold text-[#18181B]">
                    <BadgeCheck className="w-4 h-4 text-[#D97706] fill-[#FDE68A]" />
                    <span>{language === 'bn' ? 'শুধু ভেরিফাইড টিউটর দেখুন' : 'Verified Tutors Only'}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={verifiedOnlyFilter}
                    onChange={(e) => setVerifiedOnlyFilter(e.target.checked)}
                    className="w-4 h-4 accent-[#D97706] cursor-pointer"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Recent Searches (Last 5 locations, subjects, or keyword queries in localStorage) */}
          {recentSearches.length > 0 && (
            <div
              aria-label={language === 'bn' ? 'সাম্প্রতিক অনুসন্ধান' : 'Recent searches'}
              className="bg-white rounded-[20px] border border-[#EFEAE7] px-3.5 py-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#52525B] uppercase tracking-wide">
                  <History className="w-3.5 h-3.5 text-[#EB624B] shrink-0" />
                  <span>{language === 'bn' ? 'সাম্প্রতিক অনুসন্ধান' : 'Recent Searches'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRecentSearches(clearRecentSearches())}
                  className="text-[11px] font-semibold text-[#858585] hover:text-[#C94A35] cursor-pointer transition-colors whitespace-nowrap"
                >
                  {language === 'bn' ? 'সব মুছুন' : 'Clear all'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {recentSearches.map(entry => {
                  const isActive =
                    (entry.kind === 'location' && districtFilter === entry.district) ||
                    (entry.kind === 'subject' && subjectFilter === entry.subject) ||
                    (entry.kind === 'query' &&
                      Boolean(entry.query) &&
                      searchQuery.trim().toLowerCase() === entry.query?.toLowerCase());
                  return (
                    <div
                      key={entry.id}
                      className={`inline-flex items-center rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-[#FFF3EF] border-[#EB624B]/60 text-[#C94A35]'
                          : 'bg-[#F8F6F5] border-[#EAE4E1] text-[#18181B] hover:border-[#D5CCC7]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => applyRecentSearch(entry)}
                        className="h-8 pl-2.5 pr-1.5 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap max-w-[190px]"
                      >
                        {entry.kind === 'location' ? (
                          <MapPin className="w-3 h-3 text-[#EB624B] shrink-0" />
                        ) : entry.kind === 'subject' ? (
                          <BookOpen className="w-3 h-3 text-[#7C5DFA] shrink-0" />
                        ) : (
                          <Search className="w-3 h-3 text-[#6B6B6B] shrink-0" />
                        )}
                        <span className="truncate">{entry.label}</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${entry.label} from recent searches`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setRecentSearches(removeRecentSearch(entry.id));
                        }}
                        className="h-8 w-6 flex items-center justify-center text-[#858585] hover:text-[#18181B] cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Detailed Feed Stream */}
          {directoryTab === 'tutors' ? (
            isMarketplaceLoading && tutors.length === 0 && tutorOfferPosts.length === 0 ? (
              <div className="ivory-card p-8 text-center space-y-2">
                <div className="text-base font-bold text-[#252525]">
                  {language === 'bn' ? 'টিউটর লোড হচ্ছে...' : 'Loading verified tutors...'}
                </div>
                <p className="text-xs sm:text-sm text-[#858585]">
                  {language === 'bn'
                    ? 'লাইভ ডাটাবেজ থেকে টিউটর প্রোফাইল আনা হচ্ছে।'
                    : <>Fetching live tutor profiles from <BrandWordmark />.</>}
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {filteredTutorOffers.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <div>
                        <h3 className="font-display text-sm sm:text-base font-extrabold text-[#18181B] flex items-center gap-1.5">
                          <GraduationCap className="w-4 h-4 text-[#EB624B] shrink-0" />
                          <span>
                            {language === 'bn'
                              ? `টিউটরদের পড়ানোর অফার (Post Tuition · ${filteredTutorOffers.length})`
                              : `Tutor Teaching Offers (Post Tuition · ${filteredTutorOffers.length})`}
                          </span>
                        </h3>
                        <p className="text-[11px] text-[#6B6B6B]">
                          {language === 'bn'
                            ? 'টিউটররা যেসব শ্রেণি, বিষয় ও এলাকায় পড়াতে চান'
                            : 'Active teaching offers posted directly by registered tutors'}
                        </p>
                      </div>
                      {filteredTutorOffers.length > 4 && (
                        <button
                          type="button"
                          onClick={() => setShowAllOffers(prev => !prev)}
                          className="text-xs font-bold text-[#C94A35] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          {showAllOffers
                            ? language === 'bn'
                              ? 'কম দেখুন'
                              : 'Show fewer'
                            : language === 'bn'
                              ? `সব ${filteredTutorOffers.length}টি দেখুন`
                              : `Show all (${filteredTutorOffers.length})`}
                        </button>
                      )}
                    </div>

                    <div className="space-y-3">
                      {(showAllOffers ? filteredTutorOffers : filteredTutorOffers.slice(0, 4)).map(offer => {
                        const matchedTutor = tutors.find(
                          t => t.id === offer.tutorId || t.uid === offer.tutorId
                        );
                        const offerVerified = matchedTutor ? isTutorVerified(matchedTutor) : false;

                        const openOfferTutor = async (previewOnly: boolean) => {
                          if (matchedTutor) {
                            if (previewOnly && typeof window !== 'undefined' && window.innerWidth >= 1280) {
                              handlePreviewTutor(matchedTutor);
                            } else {
                              handleOpenFullTutorProfile(matchedTutor);
                            }
                            return;
                          }
                          const fetched = await fetchTutorProfileById(offer.tutorId);
                          if (fetched) {
                            handleOpenFullTutorProfile(fetched);
                          } else {
                            showToast(
                              language === 'bn'
                                ? 'টিউটর প্রোফাইল পাওয়া যায়নি।'
                                : 'Tutor profile is not available right now.',
                              'info'
                            );
                          }
                        };

                        return (
                          <article
                            key={offer.id}
                            onClick={() => void openOfferTutor(true)}
                            className="ivory-card ivory-card-hover p-4 space-y-2.5 bg-gradient-to-br from-white via-white to-[#FFF6F3]/60 cursor-pointer"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <img
                                  src={
                                    offer.tutorAvatar ||
                                    matchedTutor?.profilePhotoURL ||
                                    matchedTutor?.avatar ||
                                    DEFAULT_PLACEHOLDER_AVATAR
                                  }
                                  alt={offer.tutorName}
                                  referrerPolicy="no-referrer"
                                  className="w-11 h-11 rounded-full object-cover object-top border border-[#F1E1DC] shrink-0 bg-[#FFF3EF]"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-display text-sm font-extrabold text-[#18181B] truncate">
                                      {offer.tutorName}
                                    </span>
                                    {offerVerified && (
                                      <BadgeCheck
                                        className="w-4 h-4 text-[#D97706] fill-[#FDE68A] shrink-0"
                                        aria-label="Verified Tutor"
                                      />
                                    )}
                                  </div>
                                  <div className="text-[11px] text-[#6B6B6B] truncate">
                                    {[offer.tutorUniversity, offer.tutorDepartment, offer.district]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                </div>
                              </div>

                              <span className="px-2.5 py-0.5 rounded-full bg-[#E8F8EE] border border-[#C6EBD5] text-[#15803D] text-[10px] font-bold whitespace-nowrap shrink-0">
                                {offer.availability}
                              </span>
                            </div>

                            <div className="space-y-1">
                              <h4 className="font-display text-sm sm:text-base font-extrabold text-[#18181B] leading-snug break-words">
                                {offer.title}
                              </h4>
                              {offer.headline && (
                                <p className="text-xs text-[#52525B] line-clamp-2 break-words">
                                  {offer.headline}
                                </p>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              <div className="rounded-xl bg-[#EFEAFF]/70 border border-[#E1D8FF] px-3 py-2 text-[#18181B] truncate">
                                <span className="font-bold">Subjects: </span>
                                <span className="text-[#52525B]">{offer.subjects.slice(0, 3).join(', ')}</span>
                              </div>
                              <div className="rounded-xl bg-[#DCEBFA]/70 border border-[#C6DDF5] px-3 py-2 text-[#18181B] truncate">
                                <span className="font-bold">Classes: </span>
                                <span className="text-[#52525B]">{offer.classes.slice(0, 2).join(', ')}</span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[#52525B]">
                                <span className="font-mono font-bold text-[#18181B] tabular-nums">
                                  ৳{offer.expectedSalaryMin.toLocaleString()}–{offer.expectedSalaryMax.toLocaleString()}/mo
                                </span>
                                <span>· {offer.daysPerWeek}d/wk</span>
                                <span>
                                  · {offer.preferredAreas.slice(0, 2).join(', ') || offer.district}
                                </span>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void openOfferTutor(false);
                                }}
                                className="h-8 px-3.5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                              >
                                <span>{language === 'bn' ? 'টিউটর প্রোফাইল' : 'View Tutor'}</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                )}

                {filteredTutors.length === 0 ? (
                  filteredTutorOffers.length === 0 ? (
                    <div className="ivory-card p-8 text-center space-y-3">
                      <div className="text-base font-bold text-[#252525]">
                        {hasFilters
                          ? language === 'bn'
                            ? 'কোনো টিউটর পাওয়া যায়নি'
                            : 'No matching tutors'
                          : language === 'bn'
                            ? 'এখনো কোনো পাবলিশড টিউটর নেই'
                            : 'No published tutors yet'}
                      </div>
                      <p className="text-xs sm:text-sm text-[#858585]">
                        {hasFilters
                          ? language === 'bn'
                            ? 'অন্য বিষয় বা জেলা দিয়ে খুঁজুন অথবা ফিল্টার রিসেট করুন।'
                            : 'Try another subject, district, or clear your search.'
                          : language === 'bn'
                            ? 'বাংলাদেশের বিশ্ববিদ্যালয় টিউটররা প্রোফাইল পাবলিশ করলে এখানে দেখা যাবে।'
                            : 'Verified university tutors who publish their profile will appear here.'}
                      </p>
                      {hasFilters ? (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="h-10 px-6 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          {language === 'bn' ? 'সব টিউটর দেখুন' : 'Show All Tutors'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            void openLoginForPortal('tutor', 'register');
                          }}
                          className="h-10 px-6 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs sm:text-sm font-bold cursor-pointer"
                        >
                          {language === 'bn' ? 'টিউটর পেজ খুলুন' : 'Create Tutor Page'}
                        </button>
                      )}
                    </div>
                  ) : null
                ) : (
                  <div className="space-y-4">
                    {visibleTutors.map((tutor, idx) => (
                      <TutorCardItem
                        key={tutor.id}
                        tutor={tutor}
                        index={idx}
                        isSelected={activeTutor?.id === tutor.id}
                        isSaved={savedTutorIds.includes(tutor.id)}
                        openingWa={openingWaId === tutor.id}
                        onPreview={handlePreviewTutor}
                        onOpenFullProfile={handleOpenFullTutorProfile}
                        onToggleSave={toggleSaveTutor}
                        onWhatsApp={openTutorWhatsApp}
                      />
                    ))}
                  </div>
                )}
              </div>
            )
          ) : isMarketplaceLoading && tuitionPosts.length === 0 ? (
            <div className="ivory-card p-8 text-center space-y-2">
              <div className="text-base font-bold text-[#252525]">
                {language === 'bn' ? 'টিউশন লোড হচ্ছে...' : 'Loading tuition posts...'}
              </div>
              <p className="text-xs sm:text-sm text-[#858585]">
                {language === 'bn'
                  ? 'লাইভ টিউশন বিজ্ঞপ্তি আনা হচ্ছে।'
                  : <>Fetching live tuition requirements from <BrandWordmark />.</>}
              </p>
            </div>
          ) : filteredTuitions.length === 0 ? (
            <div className="ivory-card p-8 text-center space-y-3">
              <div className="text-base font-bold text-[#252525]">
                {hasFilters
                  ? language === 'bn'
                    ? 'কোনো টিউশন পাওয়া যায়নি'
                    : 'No matching tuition posts'
                  : language === 'bn'
                    ? 'এখনো কোনো খোলা টিউশন নেই'
                    : 'No open tuition posts yet'}
              </div>
              <p className="text-xs sm:text-sm text-[#858585]">
                {hasFilters
                  ? language === 'bn'
                    ? 'ফিল্টার রিসেট করুন অথবা নতুন পোস্ট করুন।'
                    : 'Try clearing filters or publish a new post.'
                  : currentRole === 'tutor'
                    ? language === 'bn'
                      ? 'আপনার পড়ানোর বিষয়ের ওপর Post Tuition অফার প্রকাশ করুন যাতে অভিভাবকরা আপনাকে আমন্ত্রণ জানাতে পারেন।'
                      : 'Publish your Post Tuition teaching offer so parents and students can invite you directly.'
                    : language === 'bn'
                      ? 'প্রথম স্টুডেন্ট বা অভিভাবক হিসেবে আপনার টিউশন প্রয়োজন পোস্ট করুন।'
                      : 'Post your tuition requirement so qualified tutors can apply directly.'}
              </p>
              {hasFilters ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="h-10 px-6 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  {language === 'bn' ? 'সব টিউশন দেখুন' : 'Show All Tuitions'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    openCreateTuitionModal();
                  }}
                  className="h-10 px-6 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  {currentRole === 'tutor'
                    ? language === 'bn'
                      ? 'Post Tuition প্রকাশ করুন'
                      : 'Post Tuition'
                    : language === 'bn'
                      ? 'টিউটর প্রয়োজন (পোস্ট)'
                      : 'Need for a Tuition'}
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {visibleTuitions.map(post => (
                <TuitionCardItem
                  key={post.id}
                  post={post}
                  isSelected={activeTuition?.id === post.id}
                  isSaved={savedTuitionIds.includes(post.id)}
                  alreadyApplied={hasAppliedToPost(post.id)}
                  isOwn={post.learnerId === currentUser.id}
                  onPreview={setSelectedTuition}
                  onOpenFullDetail={(p) => {
                    trackAnalyticsEvent('tuition_view', {
                      district: p.district,
                      medium: p.medium
                    });
                    viewTuitionDetail(p);
                  }}
                  onToggleSave={toggleSaveTuition}
                  onApply={(p, e) => {
                    e.stopPropagation();
                    if (!isAuthenticated) {
                      setAuthModalMode('login');
                      setIsAuthModalOpen(true);
                      return;
                    }
                    setSelectedTuition(p);
                    setIsApplyModalOpen(true);
                  }}
                />
              ))}
            </div>
          )}

          {/* Endless Feed Sentinel & Manual Load More */}
          {activeFeedLength > 0 && (
            <div ref={loadMoreRef} className="pt-2 pb-8 text-center space-y-2">
              {hasMoreItems ? (
                <button
                  type="button"
                  onClick={() => setVisibleCount(prev => Math.min(activeFeedLength, prev + 10))}
                  className="h-10 px-6 rounded-full bg-[#FFF3EF] border border-[#F3D5CC] hover:bg-[#FFE6DD] text-xs font-semibold text-[#252525] cursor-pointer tabular-nums transition-colors"
                >
                  Show more ({Math.min(visibleCount, activeFeedLength)} of {activeFeedLength})
                </button>
              ) : (
                <p className="text-xs text-[#858585] tabular-nums">
                  Showing all {activeFeedLength} {directoryTab === 'tutors' ? 'tutors' : 'tuition posts'}
                </p>
              )}
            </div>
          )}
        </section>

        {/* RIGHT STICKY QUICK-PREVIEW INSPECTOR */}
        <section className="hidden xl:block flex-1 min-w-0 xl:sticky xl:top-[80px] xl:max-h-[calc(100vh-96px)] xl:overflow-y-auto pr-0.5">
          {directoryTab === 'tutors' ? (
            activeTutor ? (
              <div className="ivory-card overflow-hidden">
                {/* Warm Pastel Bento Cover Header */}
                <div className="h-24 bg-gradient-to-r from-[#FFF5F2] via-[#F2EEFF] to-[#E2F0FF] px-5 pt-3.5 flex justify-end items-start gap-2 border-b border-[#EFEAE7]">
                  <button
                    type="button"
                    onClick={() => setShareTarget({ kind: 'tutor', tutor: activeTutor })}
                    className="h-8 px-3.5 rounded-full bg-white/95 hover:bg-white border border-[#EFEAE7] text-[#18181B] text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                  <a
                    href={`/tutors/${encodeURIComponent(activeTutor.id)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      trackAnalyticsEvent('tutor_profile_view', {
                        district: activeTutor.district
                      });
                      viewTutorDetail(activeTutor);
                    }}
                    className="h-8 px-3.5 rounded-full bg-white/95 hover:bg-white border border-[#EFEAE7] text-[#18181B] text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                  >
                    <span>Open Full Profile</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>
                </div>

                <div className="px-6 pb-6">
                  <div className="flex flex-col 2xl:flex-row 2xl:items-end justify-between gap-4 -mt-14">
                    <div className="flex items-end gap-4 min-w-0">
                      <img
                        src={
                          activeTutor.profilePhotoURL ||
                          activeTutor.avatar ||
                          DEFAULT_PLACEHOLDER_AVATAR
                        }
                        alt={`${activeTutor.name} — ${activeTutor.university || 'University'} tutor in ${activeTutor.district}`}
                        width={112}
                        height={128}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-28 h-32 rounded-2xl object-cover object-top border-4 border-white shadow-sm bg-[#F6F4F3] shrink-0"
                      />
                      <div className="pb-0.5 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h2 className="font-display text-xl font-extrabold text-[#18181B] leading-snug break-words">
                            {activeTutor.name}
                          </h2>
                          {activeTutorVerified && (
                            <BadgeCheck
                              className="w-5 h-5 text-[#EB624B] shrink-0"
                              aria-label="Verified Tutor"
                            />
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-[#6B6B6B] leading-snug break-words mt-0.5">
                          {activeTutor.university}
                          {activeTutor.department ? ` · ${activeTutor.department}` : ''}
                          {activeTutor.academicYear ? ` · ${activeTutor.academicYear}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={openingWaId === activeTutor.id}
                        onClick={() => openTutorWhatsApp(activeTutor)}
                        className="h-10 px-4 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-all active:scale-[0.98]"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>
                          {openingWaId === activeTutor.id ? 'Opening...' : 'Contact via WhatsApp'}
                        </span>
                      </button>

                      {!activeTutorCanWa && (
                        <button
                          type="button"
                          onClick={() => openInviteForTutor(activeTutor)}
                          className="h-10 px-4 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Invite</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleSaveTutor(activeTutor.id)}
                        aria-label={activeTutorSaved ? 'Unsave tutor' : 'Save tutor'}
                        className={`h-10 px-4 rounded-full border text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                          activeTutorSaved
                            ? 'bg-[#FFF6F3] border-[#EB624B]/50 text-[#EB624B]'
                            : 'bg-white border-[#EFEAE7] hover:bg-[#F6F4F3] text-[#18181B]'
                        }`}
                      >
                        <Bookmark className={`w-4 h-4 ${activeTutorSaved ? 'fill-[#EB624B]' : ''}`} />
                        <span>{activeTutorSaved ? 'Saved' : 'Save'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Clean 2-Tab Switch */}
                  <div className="border-b border-[#F1E1DC] mt-5 flex items-center gap-5">
                    <button
                      type="button"
                      onClick={() => setInspectorTab('about')}
                      className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                        inspectorTab === 'about'
                          ? 'border-[#F47C68] text-[#252525]'
                          : 'border-transparent text-[#858585] hover:text-[#252525]'
                      }`}
                    >
                      Overview & Education
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectorTab('reviews')}
                      className={`pb-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                        inspectorTab === 'reviews'
                          ? 'border-[#F47C68] text-[#252525]'
                          : 'border-transparent text-[#858585] hover:text-[#252525]'
                      }`}
                    >
                      Reviews ({Math.max(activeTutor.reviewCount || 0, activeTutor.reviews?.length || 0)})
                    </button>
                  </div>

                  {inspectorTab === 'about' ? (
                    <div className="pt-4 space-y-4">
                      {activeTutor.headline && (
                        <p className="text-sm text-[#252525] leading-relaxed">
                          {activeTutor.headline}
                        </p>
                      )}

                      <div className="grid grid-cols-3 gap-2.5 text-xs">
                        <div className="p-3 rounded-2xl bg-[#DCEBFA]/75 border border-[#C6DDF5]">
                          <div className="text-[#18181B] flex items-center gap-1 font-medium">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Monthly Fee</span>
                          </div>
                          <div className="font-mono font-bold text-sm text-[#18181B] mt-1 tabular-nums">
                            ৳{activeTutor.expectedSalaryMin.toLocaleString()}–
                            {activeTutor.expectedSalaryMax.toLocaleString()}
                          </div>
                        </div>

                        <div className="p-3 rounded-2xl bg-[#EFEAFF] border border-[#E1D8FF]">
                          <div className="text-[#52525B] flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 shrink-0 text-[#EB624B]" />
                            <span>Location</span>
                          </div>
                          <div className="font-semibold text-[#18181B] mt-1 leading-snug break-words">
                            {activeTutor.district} · {activeTutor.preferredAreas.slice(0, 2).join(', ')}
                          </div>
                        </div>

                        <div className="p-3 rounded-2xl bg-[#FFF4D6] border border-[#F8E4AE]">
                          <div className="text-[#52525B] flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#EB624B] shrink-0" />
                            <span>Status</span>
                          </div>
                          <div className="font-semibold text-[#18181B] mt-1">
                            {activeTutorVerified ? 'Verified Tutor' : 'Profile Active'}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2 text-sm border-t border-[#F1E1DC] pt-4">
                        <div className="flex items-start gap-2">
                          <GraduationCap className="w-4 h-4 text-[#F47C68] shrink-0 mt-1" />
                          <div className="space-y-1.5">
                            <div>
                              <strong className="text-[#252525]">Subjects: </strong>
                              <span className="text-[#858585]">{activeTutor.subjects.join(', ')}</span>
                            </div>
                            <div>
                              <strong className="text-[#252525]">Classes: </strong>
                              <span className="text-[#858585]">{activeTutor.classes.join(', ')}</span>
                            </div>
                            <div>
                              <strong className="text-[#252525]">Medium & Mode: </strong>
                              <span className="text-[#858585]">
                                {activeTutor.mediums.join(', ')} · {activeTutor.tuitionTypes.join(', ')}
                              </span>
                            </div>
                            <div>
                              <strong className="text-[#252525]">Experience: </strong>
                              <span className="text-[#858585]">
                                {activeTutor.experienceYears > 0
                                  ? `${activeTutor.experienceYears} years`
                                  : 'New Tutor'}
                                {activeTutor.experienceSummary
                                  ? ` — ${activeTutor.experienceSummary}`
                                  : ''}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {activeTutor.bio && (
                        <p className="text-sm text-[#858585] leading-relaxed border-t border-[#F1E1DC] pt-3">
                          {activeTutor.bio}
                        </p>
                      )}

                      {(activeTutor.collegeName ||
                        activeTutor.hscGpa ||
                        activeTutor.schoolName ||
                        activeTutor.sscGpa) && (
                        <div className="grid grid-cols-2 gap-2.5 text-xs border-t border-[#EFEAE7] pt-3">
                          {(activeTutor.collegeName || activeTutor.hscGpa) && (
                            <div className="p-3 rounded-2xl bg-[#FFF6F3] border border-[#F5E4DF]">
                              <div className="text-[#6B6B6B]">College / HSC</div>
                              <div className="font-bold text-[#18181B] mt-0.5">
                                {activeTutor.collegeName || 'Provided'}
                              </div>
                              {activeTutor.hscGpa && (
                                <div className="text-[#52525B] font-mono">GPA: {activeTutor.hscGpa}</div>
                              )}
                            </div>
                          )}
                          {(activeTutor.schoolName || activeTutor.sscGpa) && (
                            <div className="p-3 rounded-2xl bg-[#EFEAFF] border border-[#E1D8FF]">
                              <div className="text-[#52525B]">School / SSC</div>
                              <div className="font-bold text-[#18181B] mt-0.5">
                                {activeTutor.schoolName || 'Provided'}
                              </div>
                              {activeTutor.sscGpa && (
                                <div className="text-[#52525B] font-mono">GPA: {activeTutor.sscGpa}</div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-[#F1E1DC] text-xs">
                        {activeTutorFb ? (
                          <a
                            href={activeTutorFb}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#C94A35] hover:underline"
                          >
                            <span>Facebook Profile</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        ) : (
                          <span className="text-[#858585]">Facebook: Not provided</span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            submitReport({
                              reportedItemType: 'tutor',
                              targetTitle: `${activeTutor.name} (${activeTutor.university})`,
                              targetId: activeTutor.id,
                              reportedBy: currentUser.name,
                              reportedById: currentUser.id,
                              reason: 'Reported from Tutor Inspector'
                            })
                          }
                          className="text-[#858585] hover:text-[#252525] hover:underline cursor-pointer"
                        >
                          Report profile
                        </button>
                      </div>
                    </div>
                  ) : (
                    <TutorReviewsSection tutor={activeTutor} compact />
                  )}
                </div>
              </div>
            ) : tutors.length === 0 && !hasFilters ? (
              <div className="ivory-card p-10 text-center space-y-3">
                <div className="text-base font-bold text-[#252525]">
                  {language === 'bn' ? 'টিউটর ডিরেক্টরি প্রস্তুত' : 'Join as a Verified Tutor'}
                </div>
                <p className="text-sm text-[#858585]">
                  {language === 'bn'
                    ? 'আপনার বিশ্ববিদ্যালয় ও বিষয় যোগ করে নিজের টিউটর প্রোফাইল পাবলিশ করুন।'
                    : 'Publish your university background, subjects, and availability to connect directly with guardians.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void openLoginForPortal('tutor', 'register');
                  }}
                  className="h-10 px-5 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {language === 'bn' ? 'টিউটর পেজ খুলুন' : 'Create Tutor Page'}
                </button>
              </div>
            ) : (
              <div className="ivory-card p-10 text-center space-y-2">
                <div className="text-base font-bold text-[#252525]">Select a tutor to inspect</div>
                <p className="text-sm text-[#858585]">
                  Choose any tutor from the list to view subjects, university background, and WhatsApp contact.
                </p>
              </div>
            )
          ) : activeTuition ? (
            <div className="ivory-card p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-bold text-[#C94A35] uppercase">
                    {activeTuition.status} · {activeTuition.tuitionType}
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#252525] leading-snug break-words">
                    {activeTuition.title}
                  </h2>
                  <div className="text-xs text-[#858585] flex flex-wrap items-center gap-2">
                    <span>
                      Posted by <strong className="text-[#252525]">{activeTuition.learnerName}</strong>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#F47C68]" />
                      <span>
                        {activeTuition.area}, {activeTuition.district}
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeTuition.postedDate}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShareTarget({ kind: 'tuition', post: activeTuition })}
                    aria-label="Share tuition post"
                    className="w-9 h-9 rounded-full bg-white border border-[#EFEAE7] hover:bg-[#F6F4F3] text-[#18181B] flex items-center justify-center cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>

                  <a
                    href={`/tuitions/${encodeURIComponent(activeTuition.id)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      trackAnalyticsEvent('tuition_view', {
                        district: activeTuition.district,
                        medium: activeTuition.medium
                      });
                      viewTuitionDetail(activeTuition);
                    }}
                    className="h-9 px-3.5 rounded-full bg-[#DCEBFA]/70 hover:bg-[#DCEBFA] text-xs font-semibold text-[#252525] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Full Page</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>

                  <button
                    type="button"
                    onClick={() => toggleSaveTuition(activeTuition.id)}
                    aria-label={activeTuitionSaved ? 'Unsave post' : 'Save post'}
                    className={`w-9 h-9 rounded-full border flex items-center justify-center cursor-pointer ${
                      activeTuitionSaved
                        ? 'bg-[#FFF3EF] border-[#F47C68]/50 text-[#C94A35]'
                        : 'bg-white border-[#F1E1DC] hover:bg-[#FFF3EF] text-[#858585]'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${activeTuitionSaved ? 'fill-[#F47C68]' : ''}`} />
                  </button>

                  {currentRole === 'admin' && (
                    <button
                      type="button"
                      disabled={transferringTuitionId === activeTuition.id}
                      onClick={async () => {
                        setTransferringTuitionId(activeTuition.id);
                        try {
                          await transferTuitionPostToTutorOffer(activeTuition);
                        } finally {
                          setTransferringTuitionId(null);
                        }
                      }}
                      title="Transfer misplaced post to Tutor Post Tuition"
                      className="h-9 px-3 rounded-full bg-[#EFEAFF] hover:bg-[#E1D8FF] border border-[#D4C7FF] text-[#18181B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                    >
                      {transferringTuitionId === activeTuition.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {transferringTuitionId === activeTuition.id
                          ? 'Moving...'
                          : 'Move to Post Tuition'}
                      </span>
                    </button>
                  )}

                  {(activeTuitionOwn || currentRole === 'admin') && (
                    <>
                      {activeTuitionOwn && (
                        <button
                          type="button"
                          onClick={() => openEditTuitionModal(activeTuition)}
                          className="w-9 h-9 rounded-full bg-[#FFF3EF] hover:bg-[#FFE6DD] text-[#252525] flex items-center justify-center cursor-pointer"
                          title="Edit post"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteTuitionPost(activeTuition.id)}
                        className="w-9 h-9 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 flex items-center justify-center cursor-pointer"
                        title="Delete post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-2xl bg-[#FFF6F3] border border-[#F5E4DF]">
                  <div className="text-[#858585]">Class</div>
                  <div className="font-bold text-[#18181B] mt-0.5">{activeTuition.classGrade}</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#EFEAFF] border border-[#E1D8FF]">
                  <div className="text-[#52525B]">Medium</div>
                  <div className="font-bold text-[#18181B] mt-0.5">{activeTuition.medium}</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#FFF4D6] border border-[#F8E4AE]">
                  <div className="text-[#52525B]">Schedule</div>
                  <div className="font-bold text-[#18181B] mt-0.5 tabular-nums">
                    {activeTuition.daysPerWeek} days/wk
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#DCEBFA]/75 border border-[#C6DDF5]">
                  <div className="text-[#18181B] font-semibold">Monthly Salary</div>
                  <div className="font-mono font-bold text-[#18181B] mt-0.5 tabular-nums">
                    ৳{activeTuition.salaryOfferBDT.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-sm">
                <p className="text-[#252525] leading-relaxed">
                  {activeTuition.requirementsDescription}
                </p>
                <div className="text-xs text-[#858585] space-y-1 pt-1">
                  <div>
                    <strong className="text-[#252525]">Subjects: </strong>
                    {activeTuition.subjects.join(', ')}
                  </div>
                  {activeTuition.preferredTutorGender !== 'Any' && (
                    <div>
                      <strong className="text-[#252525]">Preferred Tutor: </strong>
                      {activeTuition.preferredTutorGender}
                    </div>
                  )}
                </div>
              </div>

              {!activeTuitionOwn ? (
                <div className="pt-4 border-t border-[#F1E1DC] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {activeTuitionApp ? (
                      <>
                        <div className="h-10 px-4 rounded-full bg-[#DCEBFA] text-[#252525] text-xs font-semibold flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                          <span>Applied ({activeTuitionApp.status})</span>
                        </div>
                        {(activeTuitionApp.status === 'pending' ||
                          activeTuitionApp.status === 'shortlisted') && (
                          <button
                            type="button"
                            onClick={() => withdrawApplication(activeTuitionApp.id)}
                            className="h-10 px-4 rounded-full bg-[#FFF3EF] hover:bg-rose-50 text-rose-600 text-xs font-semibold cursor-pointer"
                          >
                            Withdraw
                          </button>
                        )}
                      </>
                    ) : activeTuition.status === 'open' ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isAuthenticated) {
                            setAuthModalMode('login');
                            setIsAuthModalOpen(true);
                            return;
                          }
                          setSelectedTuition(activeTuition);
                          setIsApplyModalOpen(true);
                        }}
                        className="h-10 px-5 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                        <span>Apply for Tuition</span>
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-[#858585]">
                        Applications Closed
                      </span>
                    )}

                    {activeTuitionWa && (
                      <a
                        href={activeTuitionWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-10 px-5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>WhatsApp Guardian</span>
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      submitReport({
                        reportedItemType: 'tuition',
                        targetTitle: activeTuition.title,
                        targetId: activeTuition.id,
                        reportedBy: currentUser.name,
                        reportedById: currentUser.id,
                        reason: 'Flagged tuition post'
                      })
                    }
                    className="text-xs text-[#858585] hover:text-[#252525] hover:underline cursor-pointer"
                  >
                    Report post
                  </button>
                </div>
              ) : (
                <div className="pt-4 border-t border-[#F1E1DC] space-y-3">
                  <h3 className="font-display text-sm font-bold text-[#252525]">
                    Tutor Applicants ({activeTuitionApps.length})
                  </h3>
                  {activeTuitionApps.length === 0 ? (
                    <p className="text-xs text-[#858585]">
                      No applicants yet. Tutors will appear here when they apply.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {activeTuitionApps.map(app => {
                        const matchedTutor = tutors.find(
                          t => t.id === app.tutorId || t.uid === app.tutorId
                        );
                        const isUnlockedByStatus =
                          app.status === 'shortlisted' ||
                          app.status === 'invited' ||
                          app.status === 'accepted';
                        const canShowTutorWa = matchedTutor
                          ? canViewTutorWhatsApp(matchedTutor) ||
                            (isUnlockedByStatus &&
                              matchedTutor.whatsappConsent !== false &&
                              matchedTutor.contactVisibility !== 'hidden')
                          : Boolean(app.tutorWhatsApp);
                        const tutorWa = canShowTutorWa
                          ? buildWhatsAppUrl(
                              app.tutorWhatsApp || matchedTutor?.whatsappNumber || matchedTutor?.phone,
                              `Hello ${app.tutorName}, regarding "${activeTuition.title}" on FeLoW WebStaR.`
                            )
                          : null;

                        return (
                          <div key={app.id} className="p-3.5 rounded-2xl bg-[#FFF3EF] space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <img
                                  src={app.tutorAvatar || DEFAULT_PLACEHOLDER_AVATAR}
                                  alt={app.tutorName}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-9 rounded-full object-cover border border-[#F1E1DC]"
                                />
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (matchedTutor) {
                                        viewTutorDetail(matchedTutor);
                                      }
                                    }}
                                    className="text-sm font-bold text-[#252525] hover:underline cursor-pointer text-left"
                                  >
                                    {app.tutorName}
                                  </button>
                                  <div className="text-xs text-[#858585]">
                                    {app.tutorUniversity} ·{' '}
                                    <span className="font-mono tabular-nums">
                                      ৳{app.proposedSalaryBDT.toLocaleString()}/mo
                                    </span>
                                  </div>
                                </div>
                              </div>
                              <span className="text-xs font-bold uppercase text-[#C94A35]">
                                {app.status}
                              </span>
                            </div>

                            <p className="text-xs text-[#252525] leading-relaxed">
                              {app.coverLetter}
                            </p>

                            <div className="flex flex-wrap items-center gap-2">
                              {tutorWa && (
                                <a
                                  href={tutorWa}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="h-8 px-3.5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold flex items-center gap-1"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WhatsApp</span>
                                </a>
                              )}
                              {app.status !== 'accepted' && app.status !== 'rejected' && (
                                <>
                                  {app.status === 'pending' && (
                                    <button
                                      type="button"
                                      onClick={() => updateApplicationStatus(app.id, 'shortlisted')}
                                      className="h-8 px-3.5 rounded-full bg-[#DCEBFA] hover:bg-[#CBE0F7] text-[#252525] text-xs font-semibold cursor-pointer"
                                    >
                                      Shortlist
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => updateApplicationStatus(app.id, 'accepted')}
                                    className="h-8 px-3.5 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs font-bold cursor-pointer"
                                  >
                                    Accept
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateApplicationStatus(app.id, 'rejected')}
                                    className="h-8 px-3.5 rounded-full bg-white hover:bg-rose-50 text-rose-600 text-xs font-semibold cursor-pointer"
                                  >
                                    Decline
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="ivory-card p-10 text-center space-y-3">
              <div className="text-base font-bold text-[#18181B]">No tuition post selected</div>
              <p className="text-sm text-[#6B6B6B]">
                {currentRole === 'tutor'
                  ? 'Publish a Post Tuition teaching offer so students and guardians can invite you directly.'
                  : 'Post your tuition requirement so qualified tutors can apply directly.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  openCreateTuitionModal();
                }}
                className="h-10 px-5 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs font-bold cursor-pointer"
              >
                {currentRole === 'tutor' ? 'Post Tuition' : 'Need for a Tuition'}
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Invite Modal for Invite-Gated Tutors */}
      {isInviteOpen && activeTutor && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsInviteOpen(false)}
        >
          <div
            className="bg-white rounded-[28px] border border-[#EFEAE7] max-w-md w-full p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-extrabold text-[#18181B]">
              Invite {activeTutor.name}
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

      {shareTarget && (
        <ShareModal
          isOpen={true}
          onClose={() => setShareTarget(null)}
          {...(shareTarget.kind === 'tutor'
            ? buildTutorSharePayload(shareTarget.tutor)
            : buildTuitionSharePayload(shareTarget.post))}
        />
      )}
    </div>
  );
};
