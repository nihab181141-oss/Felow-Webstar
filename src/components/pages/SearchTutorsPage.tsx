import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Clock,
  Filter,
  GraduationCap,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { BD_DISTRICTS_BY_DIVISION, POPULAR_SUBJECTS } from '../../data/bangladeshData';
import { fetchTutorProfileById, fetchTutorProfilesPage } from '../../services/firebase';
import { DEFAULT_PLACEHOLDER_AVATAR, TutorProfile, isTutorVerified } from '../../types';
import { isHiddenAdminAccount } from '../../utils/adminVisibility';
import { computeMarketplaceAudienceCounts } from '../../utils/marketplaceCounts';
import {
  RecentTutorViewEntry,
  clearRecentTutorViews,
  loadRecentTutorViews,
  removeRecentTutorView
} from '../../utils/recentTutorViews';
import { filterAndRankTutors } from '../../utils/tutorSearch';

const ALL_DISTRICTS = Array.from(new Set(Object.values(BD_DISTRICTS_BY_DIVISION).flat())).sort();

type GenderFilter = 'All' | 'Male' | 'Female';
type StatusFilter = 'all' | 'published' | 'verified';

export const SearchTutorsPage: React.FC = () => {
  const {
    tutors,
    adminUsers,
    adminTutorProfiles,
    adminLearnerProfiles,
    currentUser,
    currentRole,
    searchQuery,
    setSearchQuery,
    marketplaceStats,
    isMarketplaceStatsLoaded,
    hasMarketplaceStatsDoc,
    isMarketplaceLoading,
    setActiveView,
    setDirectoryTab,
    viewTutorDetail,
    showToast,
    language
  } = useApp();

  const isBn = language === 'bn';
  const inputRef = useRef<HTMLInputElement>(null);

  const [localQuery, setLocalQuery] = useState(searchQuery);
  const [districtFilter, setDistrictFilter] = useState('All');
  const [subjectFilter, setSubjectFilter] = useState('All');
  const [genderFilter, setGenderFilter] = useState<GenderFilter>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [recentViews, setRecentViews] = useState<RecentTutorViewEntry[]>(() =>
    loadRecentTutorViews().filter(entry => !isHiddenAdminAccount({ name: entry.name }))
  );
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [fallbackTutors, setFallbackTutors] = useState<TutorProfile[]>([]);

  useEffect(() => {
    setRecentViews(
      loadRecentTutorViews().filter(entry => !isHiddenAdminAccount({ name: entry.name }))
    );
    const timer = window.setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (tutors.length > 0 || isMarketplaceLoading) return;
    let active = true;
    fetchTutorProfilesPage(120)
      .then(({ items }) => {
        if (active && items.length > 0) {
          setFallbackTutors(items.filter(t => !isHiddenAdminAccount(t)));
        }
      })
      .catch(() => {
        // Ignore transient fallback read error
      });
    return () => {
      active = false;
    };
  }, [tutors.length, isMarketplaceLoading]);

  // All registered non-hidden tutors (published + draft setups), strictly tutor-only
  const allRegisteredTutors = useMemo(() => {
    const map = new Map<string, TutorProfile>();
    fallbackTutors.forEach(t => {
      if (t.profileVisibility !== 'hidden' && !isHiddenAdminAccount(t)) {
        map.set(t.id, t);
      }
    });
    tutors.forEach(t => {
      if (t.profileVisibility !== 'hidden' && !isHiddenAdminAccount(t)) {
        map.set(t.id, t);
      }
    });
    if (currentRole === 'admin') {
      adminTutorProfiles.forEach(t => {
        if (t.profileVisibility !== 'hidden' && !isHiddenAdminAccount(t)) {
          map.set(t.id, t);
        }
      });
    }
    return Array.from(map.values()).sort((a, b) => {
      const aPub = a.isPublished !== false ? 1 : 0;
      const bPub = b.isPublished !== false ? 1 : 0;
      if (aPub !== bPub) return bPub - aPub;
      const aVer = isTutorVerified(a) ? 1 : 0;
      const bVer = isTutorVerified(b) ? 1 : 0;
      if (aVer !== bVer) return bVer - aVer;
      const ratingDiff = (Number(b.rating) || 0) - (Number(a.rating) || 0);
      if (ratingDiff !== 0) return ratingDiff;
      return a.id.localeCompare(b.id);
    });
  }, [fallbackTutors, tutors, adminTutorProfiles, currentRole]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>(POPULAR_SUBJECTS);
    allRegisteredTutors.forEach(t => {
      (t.subjects || []).forEach(sub => {
        if (sub && sub.trim()) set.add(sub.trim());
      });
    });
    return Array.from(set).sort();
  }, [allRegisteredTutors]);

  const filteredPool = useMemo(() => {
    return allRegisteredTutors.filter(t => {
      if (districtFilter !== 'All' && t.district !== districtFilter) return false;
      if (genderFilter !== 'All' && t.gender !== genderFilter) return false;
      if (statusFilter === 'published' && t.isPublished === false) return false;
      if (statusFilter === 'verified' && !isTutorVerified(t)) return false;
      if (subjectFilter !== 'All') {
        const subLower = subjectFilter.toLowerCase();
        const hasSubject = (t.subjects || []).some(s => s.toLowerCase() === subLower);
        if (!hasSubject) return false;
      }
      return true;
    });
  }, [allRegisteredTutors, districtFilter, genderFilter, statusFilter, subjectFilter]);

  const matchingTutors = useMemo(() => {
    const trimmed = localQuery.trim();
    if (!trimmed) return filteredPool;
    return filterAndRankTutors(filteredPool, trimmed, {
      includeHiddenAndDrafts: true
    });
  }, [filteredPool, localQuery]);

  const hasActiveFilters =
    localQuery.trim().length > 0 ||
    districtFilter !== 'All' ||
    subjectFilter !== 'All' ||
    genderFilter !== 'All' ||
    statusFilter !== 'all';

  const resetFilters = () => {
    setLocalQuery('');
    setSearchQuery('');
    setDistrictFilter('All');
    setSubjectFilter('All');
    setGenderFilter('All');
    setStatusFilter('all');
    inputRef.current?.focus();
  };

  const openTutorAccount = (tutor: TutorProfile) => {
    viewTutorDetail(tutor);
  };

  const openRecentEntry = async (entry: RecentTutorViewEntry) => {
    const existing = allRegisteredTutors.find(t => t.id === entry.id || t.uid === entry.id);
    if (existing) {
      openTutorAccount(existing);
      return;
    }
    setOpeningId(entry.id);
    try {
      const remote = await fetchTutorProfileById(entry.id);
      if (remote && remote.profileVisibility !== 'hidden') {
        openTutorAccount(remote);
      } else {
        setRecentViews(removeRecentTutorView(entry.id));
        showToast(
          isBn ? 'এই টিউটর প্রোফাইলটি বর্তমানে অনুপলব্ধ।' : 'This tutor profile is currently unavailable.',
          'info'
        );
      }
    } finally {
      setOpeningId(null);
    }
  };

  const adminLiveCounts = useMemo(() => {
    if (
      currentRole !== 'admin' ||
      (adminUsers.length === 0 && adminTutorProfiles.length === 0 && adminLearnerProfiles.length === 0)
    ) {
      return null;
    }
    return computeMarketplaceAudienceCounts(adminUsers, adminTutorProfiles, adminLearnerProfiles);
  }, [currentRole, adminUsers, adminTutorProfiles, adminLearnerProfiles]);

  const statsReady = Boolean(adminLiveCounts || isMarketplaceStatsLoaded);

  const liveTutorCount = adminLiveCounts
    ? adminLiveCounts.tutorCount
    : hasMarketplaceStatsDoc
      ? marketplaceStats.tutorCount
      : allRegisteredTutors.length;
  const liveGuardianCount = adminLiveCounts
    ? adminLiveCounts.guardianCount
    : hasMarketplaceStatsDoc
      ? marketplaceStats.guardianCount
      : 0;
  const liveStudentCount = adminLiveCounts
    ? adminLiveCounts.studentCount
    : hasMarketplaceStatsDoc
      ? marketplaceStats.studentCount
      : 0;

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#FCFBFA] pb-14 text-left">
      {/* Top Hero & Search Header */}
      <section className="bg-gradient-to-br from-[#FFF6F3] via-[#FCFBFA] to-[#EFEAFF]/70 border-b border-[#EFEAE7]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setDirectoryTab('tutors');
                setActiveView('tutors');
              }}
              className="h-9 px-4 rounded-full bg-white hover:bg-[#F6F4F3] border border-[#EFEAE7] text-[#18181B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>{isBn ? 'টিউটর ডিরেক্টরি' : 'Back to Tutors'}</span>
            </button>

            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B] bg-white px-3.5 py-1.5 rounded-full border border-[#EFEAE7]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#EB624B]" />
              <span>{isBn ? 'শুধুমাত্র নিবন্ধিত টিউটর অ্যাকাউন্ট সার্চ' : 'Tutor-Only Account Directory'}</span>
            </span>
          </div>

          <div className="space-y-2 max-w-3xl">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#18181B] tracking-tight leading-tight">
              {isBn
                ? 'নাম, বিশ্ববিদ্যালয় বা বিষয় দিয়ে টিউটর খুঁজুন'
                : 'Find Any Tutor by Name, University & Subject'}
            </h1>
            <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
              {isBn
                ? 'ফেসবুক সার্চের মতোই যেকোনো নিবন্ধিত টিউটরের নাম লিখে প্রোফাইল ও বিস্তারিত তথ্য দেখুন। শুধুমাত্র টিউটর অ্যাকাউন্ট এখানে প্রদর্শিত হয়।'
                : 'Search across all registered tutor accounts on FeLoW WebStaR—including newly joined tutors completing setup. Open any tutor profile directly with zero guardian or student data exposed.'}
            </p>
          </div>

          {/* Live Community Snapshot (Real-Time Firebase Audience Counters) */}
          <div aria-label="Live community snapshot" className="grid grid-cols-3 gap-2.5 sm:gap-4">
            <div className="rounded-[20px] bg-[#EFEAFF] border border-[#E1D8FF] p-3.5 sm:p-4 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs font-bold text-[#52525B] truncate">
                  {isBn ? 'বর্তমান টিউটর' : 'Current Tutors'}
                </span>
                <GraduationCap className="w-4 h-4 text-[#7C5DFA] shrink-0 hidden sm:block" />
              </div>
              {statsReady ? (
                <div className="font-display text-xl sm:text-2xl font-extrabold text-[#18181B] tabular-nums">
                  {liveTutorCount.toLocaleString()}
                </div>
              ) : (
                <div className="h-7 w-14 rounded-lg bg-white/70 animate-pulse mt-0.5" />
              )}
            </div>

            <div className="rounded-[20px] bg-[#FFF4D6] border border-[#F8E4AE] p-3.5 sm:p-4 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs font-bold text-[#52525B] truncate">
                  {isBn ? 'বর্তমান অভিভাবক' : 'Current Guardians'}
                </span>
                <UserCheck className="w-4 h-4 text-[#D97706] shrink-0 hidden sm:block" />
              </div>
              {statsReady ? (
                <div className="font-display text-xl sm:text-2xl font-extrabold text-[#18181B] tabular-nums">
                  {liveGuardianCount.toLocaleString()}
                </div>
              ) : (
                <div className="h-7 w-14 rounded-lg bg-white/70 animate-pulse mt-0.5" />
              )}
            </div>

            <div className="rounded-[20px] bg-[#DCEBFA] border border-[#C6DDF5] p-3.5 sm:p-4 flex flex-col justify-between gap-1">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs font-bold text-[#52525B] truncate">
                  {isBn ? 'বর্তমান শিক্ষার্থী' : 'Current Students'}
                </span>
                <Users className="w-4 h-4 text-[#2563EB] shrink-0 hidden sm:block" />
              </div>
              {statsReady ? (
                <div className="font-display text-xl sm:text-2xl font-extrabold text-[#18181B] tabular-nums">
                  {liveStudentCount.toLocaleString()}
                </div>
              ) : (
                <div className="h-7 w-14 rounded-lg bg-white/70 animate-pulse mt-0.5" />
              )}
            </div>
          </div>

          {/* Search Input + Filter Controls */}
          <div className="ivory-card p-3.5 sm:p-4 space-y-3 bg-white">
            <div className="flex items-center h-12 px-4 rounded-full bg-[#F6F4F3] border border-[#EAE4E1] focus-within:bg-white focus-within:border-[#18181B] transition-colors">
              <Search className="w-4 h-4 text-[#6B6B6B] shrink-0 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={localQuery}
                onChange={(e) => {
                  setLocalQuery(e.target.value);
                  setSearchQuery(e.target.value);
                }}
                placeholder={
                  isBn
                    ? 'টিউটরের নাম, বিশ্ববিদ্যালয় (DU, BUET, NSU), বিভাগ বা বিষয় লিখুন...'
                    : 'Search tutor name, university (DU, BUET, NSU...), department, or subject...'
                }
                aria-label={isBn ? 'টিউটর খুঁজুন' : 'Search tutors by name or keyword'}
                className="flex-1 min-w-0 bg-transparent px-3 text-sm text-[#18181B] placeholder:text-[#858585] focus:outline-none"
              />
              {localQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setLocalQuery('');
                    setSearchQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search query"
                  className="w-8 h-8 rounded-full hover:bg-[#EAE4E1] flex items-center justify-center text-[#52525B] cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6B6B6B] mr-1">
                <Filter className="w-3.5 h-3.5 text-[#EB624B]" />
                <span>{isBn ? 'ফিল্টার:' : 'Filters:'}</span>
              </span>

              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                aria-label="Filter by district"
                className="h-9 px-3 rounded-full bg-[#F6F4F3] border border-[#EAE4E1] text-xs font-semibold text-[#18181B] focus:outline-none focus:border-[#18181B] cursor-pointer max-w-[165px]"
              >
                <option value="All">{isBn ? 'সকল জেলা' : 'All Districts'}</option>
                {ALL_DISTRICTS.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <select
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                aria-label="Filter by subject"
                className="h-9 px-3 rounded-full bg-[#F6F4F3] border border-[#EAE4E1] text-xs font-semibold text-[#18181B] focus:outline-none focus:border-[#18181B] cursor-pointer max-w-[185px]"
              >
                <option value="All">{isBn ? 'সকল বিষয়' : 'All Subjects'}</option>
                {subjectOptions.map(sub => (
                  <option key={sub} value={sub}>{sub}</option>
                ))}
              </select>

              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value as GenderFilter)}
                aria-label="Filter by gender"
                className="h-9 px-3 rounded-full bg-[#F6F4F3] border border-[#EAE4E1] text-xs font-semibold text-[#18181B] focus:outline-none focus:border-[#18181B] cursor-pointer"
              >
                <option value="All">{isBn ? 'সকল জেন্ডার' : 'Any Gender'}</option>
                <option value="Male">{isBn ? 'পুরুষ টিউটর' : 'Male Tutor'}</option>
                <option value="Female">{isBn ? 'মহিলা টিউটর' : 'Female Tutor'}</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                aria-label="Filter by profile status"
                className="h-9 px-3 rounded-full bg-[#F6F4F3] border border-[#EAE4E1] text-xs font-semibold text-[#18181B] focus:outline-none focus:border-[#18181B] cursor-pointer"
              >
                <option value="all">{isBn ? 'সকল নিবন্ধিত টিউটর' : 'All Registered Tutors'}</option>
                <option value="published">{isBn ? 'পাবলিশড প্রোফাইল' : 'Published Profiles'}</option>
                <option value="verified">{isBn ? 'ভেরিফায়েড টিউটর' : 'Verified Tutors'}</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-9 px-3.5 rounded-full bg-[#FFF6F3] hover:bg-[#FFEBE6] border border-[#F5E4DF] text-xs font-bold text-[#C94A35] inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isBn ? 'রিসেট' : 'Reset'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Area */}
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Recent Profile Searches when query is empty */}
        {localQuery.trim().length === 0 && recentViews.length > 0 && (
          <section className="ivory-card overflow-hidden">
            <div className="px-4 sm:px-5 py-3 bg-[#F8F6F5] border-b border-[#EFEAE7] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#18181B]">
                <Clock className="w-4 h-4 text-[#EB624B]" />
                <span>{isBn ? 'সাম্প্রতিক দেখা টিউটর প্রোফাইল' : 'Recent Tutor Searches'}</span>
              </div>
              <button
                type="button"
                onClick={() => setRecentViews(clearRecentTutorViews())}
                className="text-xs font-semibold text-[#C94A35] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isBn ? 'সব মুছুন' : 'Clear All'}</span>
              </button>
            </div>
            <div className="divide-y divide-[#F6F4F3]">
              {recentViews.slice(0, 6).map(entry => (
                <div
                  key={entry.id}
                  className="px-4 sm:px-5 py-2.5 flex items-center justify-between gap-2 hover:bg-[#FFF6F3] transition-colors"
                >
                  <button
                    type="button"
                    disabled={openingId === entry.id}
                    onClick={() => void openRecentEntry(entry)}
                    className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer py-1"
                  >
                    <img
                      src={entry.avatar || DEFAULT_PLACEHOLDER_AVATAR}
                      alt={entry.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-[#EFEAE7] shrink-0 bg-[#F6F4F3]"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#18181B] flex items-center gap-1 truncate">
                        <span className="truncate">{entry.name}</span>
                        {entry.verified && <BadgeCheck className="w-4 h-4 text-[#D97706] shrink-0" />}
                      </div>
                      <div className="text-xs text-[#6B6B6B] truncate">
                        {[entry.university, entry.department, entry.district]
                          .filter(Boolean)
                          .join(' · ') || (isBn ? 'টিউটর প্রোফাইল' : 'Tutor Profile')}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRecentViews(removeRecentTutorView(entry.id))}
                    aria-label={`Remove ${entry.name}`}
                    className="w-9 h-9 rounded-full hover:bg-[#EAE4E1] flex items-center justify-center text-[#858585] hover:text-[#18181B] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Tutor Results Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#EB624B] shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[#18181B]">
              {localQuery.trim()
                ? isBn
                  ? `"${localQuery.trim()}" — ${matchingTutors.length} জন টিউটর পাওয়া গেছে`
                  : `${matchingTutors.length} Tutor ${matchingTutors.length === 1 ? 'Account' : 'Accounts'} Matched`
                : isBn
                  ? `সকল নিবন্ধিত টিউটর (${matchingTutors.length})`
                  : `All Registered Tutors (${matchingTutors.length})`}
            </h2>
          </div>
          <span className="text-xs text-[#6B6B6B] font-medium">
            {isBn
              ? 'প্রোফাইলে ক্লিক করে সম্পূর্ণ তথ্য দেখুন'
              : 'Click any tutor card to open their full profile'}
          </span>
        </div>

        {/* Results Grid */}
        {isMarketplaceLoading && allRegisteredTutors.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 [overflow-anchor:none]">
            {[1, 2, 3, 4].map(item => (
              <div
                key={item}
                className="min-h-[132px] rounded-[24px] bg-white border border-[#EFEAE7] animate-pulse p-5"
              />
            ))}
          </div>
        ) : matchingTutors.length === 0 ? (
          <div className="ivory-card p-8 sm:p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#FFF6F3] border border-[#F5E4DF] text-[#EB624B] flex items-center justify-center mx-auto">
              <GraduationCap className="w-6 h-6" />
            </div>
            <h3 className="font-display text-base sm:text-lg font-extrabold text-[#18181B]">
              {localQuery.trim()
                ? isBn
                  ? `"${localQuery.trim()}" নামে কোনো টিউটর অ্যাকাউন্ট পাওয়া যায়নি`
                  : `No tutor accounts matched "${localQuery.trim()}"`
                : isBn
                  ? 'নির্বাচিত ফিল্টারে কোনো টিউটর পাওয়া যায়নি'
                  : 'No tutors matched the selected filters'}
            </h3>
            <p className="text-xs sm:text-sm text-[#6B6B6B] max-w-md mx-auto leading-relaxed">
              {isBn
                ? 'টিউটরের নামের অন্য অংশ, বিশ্ববিদ্যালয়ের সংক্ষিপ্ত নাম (DU, BUET, NSU), অথবা জেলা ফিল্টার পরিবর্তন করে চেষ্টা করুন।'
                : 'Try searching part of a tutor’s name, university acronym (DU, BUET, NSU), or resetting your district and subject filters.'}
            </p>
            {hasActiveFilters && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-10 px-5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {isBn ? 'সব ফিল্টার রিসেট করুন' : 'Reset Search & Filters'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch [overflow-anchor:none]">
            {matchingTutors.map((tutor, idx) => {
              const verified = isTutorVerified(tutor);
              const isDraft = tutor.isPublished === false;
              const isSelf = tutor.id === currentUser.id || tutor.uid === currentUser.id;
              const subLine = [tutor.university, tutor.department, tutor.academicYear]
                .filter(Boolean)
                .join(' · ');

              return (
                <button
                  key={tutor.id}
                  type="button"
                  onClick={() => openTutorAccount(tutor)}
                  className="ivory-card w-full min-h-[132px] p-4 sm:p-5 text-left hover:border-[#EB624B]/60 hover:shadow-[0_10px_30px_rgba(24,24,27,0.06)] transition-[border-color,box-shadow] duration-150 cursor-pointer flex items-start justify-between gap-3.5 group"
                >
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <img
                      src={tutor.profilePhotoURL || tutor.avatar || DEFAULT_PLACEHOLDER_AVATAR}
                      alt={tutor.name}
                      width={80}
                      height={60}
                      loading={idx < 6 ? 'eager' : 'lazy'}
                      referrerPolicy="no-referrer"
                      decoding="async"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (img.src !== DEFAULT_PLACEHOLDER_AVATAR && !img.dataset.fallbackApplied) {
                          img.dataset.fallbackApplied = '1';
                          img.src = DEFAULT_PLACEHOLDER_AVATAR;
                        }
                      }}
                      className="w-20 h-[60px] min-w-[80px] min-h-[60px] aspect-[4/3] rounded-2xl object-cover object-top border border-[#EFEAE7] shrink-0 bg-[#FFF3EF]"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-sm sm:text-base font-extrabold text-[#18181B] truncate group-hover:text-[#EB624B] transition-colors">
                          {tutor.name}
                        </span>
                        {verified && (
                          <BadgeCheck
                            className="w-4 h-4 text-[#D97706] fill-[#FDE68A] shrink-0"
                            aria-label="Verified Tutor"
                          />
                        )}
                        {isSelf && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#EFEAFF] text-[#18181B] shrink-0">
                            {isBn ? 'আপনি' : 'You'}
                          </span>
                        )}
                        {isDraft && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFF4D6] border border-[#F8E4AE] text-[#92400E] shrink-0">
                            {isBn ? 'সেটআপ চলমান' : 'Profile Setup Pending'}
                          </span>
                        )}
                      </div>

                      <div className="text-xs font-semibold text-[#52525B] truncate">
                        {subLine || (isBn ? 'নতুন নিবন্ধিত টিউটর (সেটআপ বাকি)' : 'Registered Tutor · Setup Pending')}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#6B6B6B]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#EB624B] shrink-0" />
                          <span>{tutor.district || 'Bangladesh'}</span>
                        </span>

                        {tutor.rating > 0 && (
                          <span className="inline-flex items-center gap-0.5 font-bold text-[#18181B] tabular-nums">
                            <Star className="w-3 h-3 text-[#F5A04E] fill-[#F5A04E]" />
                            <span>{tutor.rating.toFixed(1)}</span>
                          </span>
                        )}

                        {!isDraft && tutor.expectedSalaryMin > 0 && (
                          <span className="font-semibold text-[#18181B] tabular-nums">
                            ৳{tutor.expectedSalaryMin.toLocaleString()}/mo+
                          </span>
                        )}
                      </div>

                      {tutor.subjects.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {tutor.subjects.slice(0, 3).map(sub => (
                            <span
                              key={sub}
                              className="px-2 py-0.5 rounded-md bg-[#F6F4F3] text-[10px] font-semibold text-[#52525B]"
                            >
                              {sub}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <span className="h-9 px-3.5 rounded-full bg-[#18181B] group-hover:bg-[#EB624B] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 transition-colors whitespace-nowrap self-center">
                    <span className="hidden sm:inline">{isBn ? 'প্রোফাইল' : 'View'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
