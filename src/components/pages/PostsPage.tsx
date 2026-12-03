import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Edit3,
  Eye,
  GraduationCap,
  Lock,
  PauseCircle,
  PlayCircle,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  BD_DISTRICTS_BY_DIVISION,
  BD_DIVISIONS,
  CLASS_GRADES,
  EDUCATION_MEDIUMS,
  POPULAR_SUBJECTS,
  TUITION_TYPES,
  getAreasOrUpazilas,
  getDivisionByDistrict
} from '../../data/bangladeshData';
import {
  CurriculumMedium,
  TuitionPost,
  TuitionType,
  TutorOfferPost
} from '../../types';
import { isValidBdWhatsAppNumber } from '../../utils/contactLinks';

export const PostsPage: React.FC = () => {
  const {
    editingTuition,
    setEditingTuition,
    postNewTuition,
    updateTuitionPost,
    updateTuitionPostStatus,
    deleteTuitionPost,
    tuitionPosts,
    editingTutorOffer,
    setEditingTutorOffer,
    postNewTutorOffer,
    updateTutorOfferPost,
    updateTutorOfferPostStatus,
    deleteTutorOfferPost,
    tutorOfferPosts,
    applications,
    viewTuitionDetail,
    viewTutorDetail,
    myTutorProfile,
    currentUser,
    currentRole,
    isAuthenticated,
    openLoginForPortal,
    setActiveView,
    setDirectoryTab,
    showToast,
    language
  } = useApp();

  const isBn = language === 'bn';
  const formTopRef = useRef<HTMLDivElement>(null);

  // Admin can toggle between both workflows for moderation/testing; all other authenticated users are strictly locked to their role.
  const [adminMode, setAdminMode] = useState<'need' | 'offer'>(() =>
    editingTutorOffer ? 'offer' : 'need'
  );

  useEffect(() => {
    if (currentRole === 'admin') {
      if (editingTutorOffer) setAdminMode('offer');
      else if (editingTuition) setAdminMode('need');
    }
  }, [currentRole, editingTutorOffer, editingTuition]);

  const activePostingMode: 'guest' | 'need' | 'offer' = !isAuthenticated
    ? 'guest'
    : currentRole === 'tutor'
      ? 'offer'
      : currentRole === 'admin'
        ? adminMode
        : 'need';

  // ============================================================================
  // STUDENT / GUARDIAN STATE ("Need for a Tuition" -> tuitionPosts)
  // ============================================================================
  const [title, setTitle] = useState('');
  const [classGrade, setClassGrade] = useState('Class 11 - 12 (HSC)');
  const [medium, setMedium] = useState<CurriculumMedium>('Bangla Medium');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([
    'Higher Mathematics',
    'Physics'
  ]);
  const [customSubject, setCustomSubject] = useState('');
  const [tuitionType, setTuitionType] = useState<TuitionType>('Home Tuition');
  const [division, setDivision] = useState('Dhaka');
  const [district, setDistrict] = useState('Dhaka');
  const [area, setArea] = useState('Dhanmondi');
  const [daysPerWeek, setDaysPerWeek] = useState(3);
  const [salaryOfferBDT, setSalaryOfferBDT] = useState(8000);
  const [isNegotiable, setIsNegotiable] = useState(true);
  const [preferredTutorGender, setPreferredTutorGender] = useState<'Any' | 'Male' | 'Female'>('Any');
  const [whatsappNumber, setWhatsappNumber] = useState(
    currentUser.whatsappNumber || currentUser.phone || ''
  );
  const [requirementsDescription, setRequirementsDescription] = useState('');
  const [isSubmittingNeed, setIsSubmittingNeed] = useState(false);
  const [confirmDeleteNeedId, setConfirmDeleteNeedId] = useState<string | null>(null);

  const initializedNeedKeyRef = useRef<string | null>(null);
  const waTouchedRef = useRef(false);

  const resetNeedFormToDefaults = () => {
    const userDist = currentUser.district || 'Dhaka';
    const userDiv = currentUser.division || getDivisionByDistrict(userDist);
    const areas = getAreasOrUpazilas(userDist);
    setTitle('');
    setClassGrade('Class 11 - 12 (HSC)');
    setMedium('Bangla Medium');
    setSelectedSubjects(['Higher Mathematics', 'Physics']);
    setCustomSubject('');
    setTuitionType('Home Tuition');
    setDivision(userDiv);
    setDistrict(userDist);
    setArea(areas.includes(currentUser.area) ? currentUser.area : areas[0]);
    setDaysPerWeek(3);
    setSalaryOfferBDT(8000);
    setIsNegotiable(true);
    setPreferredTutorGender('Any');
    setWhatsappNumber(currentUser.whatsappNumber || currentUser.phone || '');
    setRequirementsDescription('');
    waTouchedRef.current = false;
  };

  useEffect(() => {
    if (activePostingMode !== 'need') return;
    const targetKey = editingTuition
      ? `edit:${editingTuition.id}`
      : `create:${currentUser.id || 'guest'}`;
    if (initializedNeedKeyRef.current === targetKey) {
      if (editingTuition && !waTouchedRef.current && editingTuition.whatsappNumber) {
        setWhatsappNumber(editingTuition.whatsappNumber);
      }
      return;
    }
    initializedNeedKeyRef.current = targetKey;
    waTouchedRef.current = false;

    if (editingTuition) {
      setTitle(editingTuition.title);
      setClassGrade(editingTuition.classGrade);
      setMedium(editingTuition.medium);
      setSelectedSubjects(editingTuition.subjects);
      setTuitionType(editingTuition.tuitionType);
      const div = editingTuition.division || getDivisionByDistrict(editingTuition.district);
      setDivision(div);
      setDistrict(editingTuition.district);
      setArea(editingTuition.area);
      setDaysPerWeek(editingTuition.daysPerWeek);
      setSalaryOfferBDT(editingTuition.salaryOfferBDT);
      setIsNegotiable(editingTuition.isNegotiable);
      setPreferredTutorGender(editingTuition.preferredTutorGender);
      setWhatsappNumber(
        editingTuition.whatsappNumber || currentUser.whatsappNumber || currentUser.phone || ''
      );
      setRequirementsDescription(editingTuition.requirementsDescription);
    } else {
      resetNeedFormToDefaults();
    }
  }, [activePostingMode, editingTuition, currentUser]);

  // ============================================================================
  // TUTOR STATE ("Post Tuition" Teaching Offer -> tutorOfferPosts)
  // ============================================================================
  const [offerTitle, setOfferTitle] = useState('');
  const [offerHeadline, setOfferHeadline] = useState('');
  const [offerSubjects, setOfferSubjects] = useState<string[]>([
    'Higher Mathematics',
    'Physics'
  ]);
  const [offerCustomSubject, setOfferCustomSubject] = useState('');
  const [offerClasses, setOfferClasses] = useState<string[]>([
    'Class 9 - 10 (SSC)',
    'Class 11 - 12 (HSC)'
  ]);
  const [offerMediums, setOfferMediums] = useState<CurriculumMedium[]>(['Bangla Medium']);
  const [offerModes, setOfferModes] = useState<TuitionType[]>(['Home Tuition', 'Online 1-on-1']);
  const [offerDivision, setOfferDivision] = useState('Dhaka');
  const [offerDistrict, setOfferDistrict] = useState('Dhaka');
  const [offerAreas, setOfferAreas] = useState<string[]>(['Dhanmondi']);
  const [offerDaysPerWeek, setOfferDaysPerWeek] = useState(3);
  const [offerPreferredTime, setOfferPreferredTime] = useState('Evening (4 PM – 8 PM)');
  const [offerSalaryMin, setOfferSalaryMin] = useState(6000);
  const [offerSalaryMax, setOfferSalaryMax] = useState(10000);
  const [offerNegotiable, setOfferNegotiable] = useState(true);
  const [offerPreferredStudentGender, setOfferPreferredStudentGender] = useState<'Any' | 'Male' | 'Female'>('Any');
  const [offerAvailability, setOfferAvailability] = useState<
    'Available Now' | 'Busy' | 'Available from Next Month'
  >('Available Now');
  const [offerExperience, setOfferExperience] = useState('');
  const [offerMethod, setOfferMethod] = useState('');
  const [isSubmittingOffer, setIsSubmittingOffer] = useState(false);
  const [confirmDeleteOfferId, setConfirmDeleteOfferId] = useState<string | null>(null);

  const initializedOfferKeyRef = useRef<string | null>(null);

  const resetOfferFormToDefaults = () => {
    const baseDist = myTutorProfile?.district || currentUser.district || 'Dhaka';
    const baseDiv = myTutorProfile?.division || currentUser.division || getDivisionByDistrict(baseDist);
    const districtAreas = getAreasOrUpazilas(baseDist);
    const defaultAreas =
      myTutorProfile?.preferredAreas && myTutorProfile.preferredAreas.length > 0
        ? myTutorProfile.preferredAreas
        : [currentUser.area && districtAreas.includes(currentUser.area) ? currentUser.area : districtAreas[0]];

    setOfferTitle('');
    setOfferHeadline(
      myTutorProfile?.headline ||
        (myTutorProfile?.university
          ? `${myTutorProfile.department ? `${myTutorProfile.department}, ` : ''}${myTutorProfile.university}`
          : '')
    );
    setOfferSubjects(
      myTutorProfile?.subjects && myTutorProfile.subjects.length > 0
        ? myTutorProfile.subjects
        : ['Higher Mathematics', 'Physics']
    );
    setOfferCustomSubject('');
    setOfferClasses(
      myTutorProfile?.classes && myTutorProfile.classes.length > 0
        ? myTutorProfile.classes
        : ['Class 9 - 10 (SSC)', 'Class 11 - 12 (HSC)']
    );
    setOfferMediums(
      myTutorProfile?.mediums && myTutorProfile.mediums.length > 0
        ? myTutorProfile.mediums
        : ['Bangla Medium']
    );
    setOfferModes(
      myTutorProfile?.tuitionTypes && myTutorProfile.tuitionTypes.length > 0
        ? myTutorProfile.tuitionTypes
        : ['Home Tuition']
    );
    setOfferDivision(baseDiv);
    setOfferDistrict(baseDist);
    setOfferAreas(defaultAreas);
    setOfferDaysPerWeek(myTutorProfile?.daysPerWeek?.[0] || 3);
    setOfferPreferredTime('Evening (4 PM – 8 PM)');
    setOfferSalaryMin(myTutorProfile?.expectedSalaryMin || 6000);
    setOfferSalaryMax(myTutorProfile?.expectedSalaryMax || 10000);
    setOfferNegotiable(true);
    setOfferPreferredStudentGender('Any');
    setOfferAvailability(myTutorProfile?.availability || 'Available Now');
    setOfferExperience(myTutorProfile?.experienceSummary || myTutorProfile?.bio || '');
    setOfferMethod(myTutorProfile?.teachingStyleSummary || '');
  };

  useEffect(() => {
    if (activePostingMode !== 'offer') return;
    const targetKey = editingTutorOffer
      ? `edit-offer:${editingTutorOffer.id}`
      : `create-offer:${currentUser.id || 'guest'}:${myTutorProfile?.id || 'none'}`;
    if (initializedOfferKeyRef.current === targetKey) return;
    initializedOfferKeyRef.current = targetKey;

    if (editingTutorOffer) {
      setOfferTitle(editingTutorOffer.title);
      setOfferHeadline(editingTutorOffer.headline || '');
      setOfferSubjects(editingTutorOffer.subjects.length ? editingTutorOffer.subjects : ['Mathematics']);
      setOfferClasses(editingTutorOffer.classes.length ? editingTutorOffer.classes : ['Class 9 - 10 (SSC)']);
      setOfferMediums(editingTutorOffer.mediums.length ? editingTutorOffer.mediums : ['Bangla Medium']);
      setOfferModes(editingTutorOffer.tuitionTypes.length ? editingTutorOffer.tuitionTypes : ['Home Tuition']);
      const div = editingTutorOffer.division || getDivisionByDistrict(editingTutorOffer.district);
      setOfferDivision(div);
      setOfferDistrict(editingTutorOffer.district);
      setOfferAreas(
        editingTutorOffer.preferredAreas.length
          ? editingTutorOffer.preferredAreas
          : [getAreasOrUpazilas(editingTutorOffer.district)[0]]
      );
      setOfferDaysPerWeek(editingTutorOffer.daysPerWeek || 3);
      setOfferPreferredTime(editingTutorOffer.preferredTime || '');
      setOfferSalaryMin(editingTutorOffer.expectedSalaryMin || 6000);
      setOfferSalaryMax(editingTutorOffer.expectedSalaryMax || 10000);
      setOfferNegotiable(editingTutorOffer.isNegotiable);
      setOfferPreferredStudentGender(editingTutorOffer.preferredStudentGender || 'Any');
      setOfferAvailability(editingTutorOffer.availability || 'Available Now');
      setOfferExperience(editingTutorOffer.experienceSummary || '');
      setOfferMethod(editingTutorOffer.teachingMethod || '');
    } else {
      resetOfferFormToDefaults();
    }
  }, [activePostingMode, editingTutorOffer, currentUser.id, myTutorProfile]);

  // ============================================================================
  // MEMOIZED LISTS & HELPERS
  // ============================================================================
  const myNeedPosts = useMemo(() => {
    if (!isAuthenticated || !currentUser.id) return [];
    return tuitionPosts.filter(p => p.learnerId === currentUser.id);
  }, [tuitionPosts, isAuthenticated, currentUser.id]);

  const myTutorOffers = useMemo(() => {
    if (!isAuthenticated || !currentUser.id) return [];
    return tutorOfferPosts.filter(
      o => o.tutorId === currentUser.id || o.tutorId === currentUser.tutorProfileId
    );
  }, [tutorOfferPosts, isAuthenticated, currentUser.id, currentUser.tutorProfileId]);

  const openPostsCount = useMemo(
    () => tuitionPosts.filter(p => p.status === 'open').length,
    [tuitionPosts]
  );

  const openOffersCount = useMemo(
    () => tutorOfferPosts.filter(o => o.status === 'open').length,
    [tutorOfferPosts]
  );

  const toggleItem = <T,>(
    list: T[],
    value: T,
    setter: React.Dispatch<React.SetStateAction<T[]>>,
    keepAtLeastOne = false
  ) => {
    if (list.includes(value)) {
      if (keepAtLeastOne && list.length <= 1) return;
      setter(list.filter(item => item !== value));
    } else {
      setter([...list, value]);
    }
  };

  const addCustomNeedSubject = () => {
    const trimmed = customSubject.trim();
    if (!trimmed) return;
    if (!selectedSubjects.includes(trimmed)) {
      setSelectedSubjects(prev => [...prev, trimmed]);
    }
    setCustomSubject('');
  };

  const addCustomOfferSubject = () => {
    const trimmed = offerCustomSubject.trim();
    if (!trimmed) return;
    if (!offerSubjects.includes(trimmed)) {
      setOfferSubjects(prev => [...prev, trimmed]);
    }
    setOfferCustomSubject('');
  };

  const districtsForDivision = BD_DISTRICTS_BY_DIVISION[division] || ['Dhaka'];
  const areasForDistrict = getAreasOrUpazilas(district);

  const offerDistrictsForDivision = BD_DISTRICTS_BY_DIVISION[offerDivision] || ['Dhaka'];
  const offerAreasForDistrict = getAreasOrUpazilas(offerDistrict);

  const startEditingNeed = (post: TuitionPost) => {
    setEditingTuition(post);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cancelEditingNeed = () => {
    setEditingTuition(null);
    initializedNeedKeyRef.current = null;
    resetNeedFormToDefaults();
  };

  const startEditingOffer = (offer: TutorOfferPost) => {
    setEditingTutorOffer(offer);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cancelEditingOffer = () => {
    setEditingTutorOffer(null);
    initializedOfferKeyRef.current = null;
    resetOfferFormToDefaults();
  };

  // ============================================================================
  // SUBMIT HANDLERS
  // ============================================================================
  const handleSubmitNeed = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAuthenticated) {
      await openLoginForPortal('learner', 'login');
      return;
    }

    if (currentRole === 'tutor') {
      showToast(
        isBn
          ? 'টিউটর অ্যাকাউন্ট থেকে "Need for a Tuition" পোস্ট করা যায় না। আপনি কেবল "Post Tuition" প্রকাশ করতে পারবেন।'
          : 'Tutor accounts cannot post "Need for a Tuition". Please use "Post Tuition" to publish your teaching offer.',
        'error'
      );
      return;
    }

    const cleanSalary = Math.round(Number(salaryOfferBDT));
    if (!Number.isFinite(cleanSalary) || cleanSalary < 1000 || cleanSalary > 500000) {
      showToast(
        isBn
          ? 'মাসিক সম্মানী ৳১,০০০ থেকে ৳৫,০০,০০০ এর মধ্যে হতে হবে।'
          : 'Monthly salary must be between ৳1,000 and ৳500,000.',
        'error'
      );
      return;
    }

    const cleanWa = whatsappNumber.trim();
    if (cleanWa && !isValidBdWhatsAppNumber(cleanWa)) {
      showToast(
        isBn
          ? 'সঠিক বাংলাদেশি WhatsApp নম্বর দিন (যেমন 01712345678) অথবা ফাঁকা রাখুন।'
          : 'Enter a valid Bangladeshi WhatsApp number (e.g. 01712345678) or leave blank.',
        'error'
      );
      return;
    }

    setIsSubmittingNeed(true);
    try {
      const subjectsToSave =
        selectedSubjects.length > 0 ? selectedSubjects : ['Higher Mathematics'];
      const finalTitle =
        title.trim() ||
        `${classGrade} ${subjectsToSave.slice(0, 2).join(' & ')} Tutor Needed in ${area}`;

      const payload = {
        title: finalTitle,
        learnerType: editingTuition?.learnerType || currentUser.learnerSubtype || 'guardian',
        studentGender: editingTuition?.studentGender || ('Male' as const),
        classGrade,
        curriculum: editingTuition?.curriculum || ('National Curriculum (NCTB)' as const),
        subjects: subjectsToSave,
        medium,
        tuitionType,
        division,
        district,
        upazila: area,
        area,
        preferredTutorGender,
        daysPerWeek: Number(daysPerWeek),
        salaryOfferBDT: cleanSalary,
        isNegotiable,
        preferredContactMethod: editingTuition?.preferredContactMethod || ('WhatsApp' as const),
        whatsappNumber: editingTuition ? cleanWa : cleanWa || undefined,
        requirementsDescription:
          requirementsDescription.trim() ||
          `Need a qualified tutor for ${classGrade} (${subjectsToSave.join(', ')}) in ${area}, ${district}.`
      };

      if (editingTuition) {
        await updateTuitionPost(editingTuition.id, payload);
        setEditingTuition(null);
        initializedNeedKeyRef.current = null;
        resetNeedFormToDefaults();
      } else {
        await postNewTuition(payload);
        initializedNeedKeyRef.current = null;
        resetNeedFormToDefaults();
      }
    } catch {
      // Error toast already shown by AppContext
    } finally {
      setIsSubmittingNeed(false);
    }
  };

  const handleSubmitOffer = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAuthenticated) {
      await openLoginForPortal('tutor', 'login');
      return;
    }

    if (currentRole !== 'tutor' && currentRole !== 'admin') {
      showToast(
        isBn
          ? 'শুধুমাত্র টিউটর অ্যাকাউন্ট থেকে "Post Tuition" প্রকাশ করা যায়।'
          : 'Only Tutor accounts can publish "Post Tuition" teaching offers.',
        'error'
      );
      return;
    }

    const cleanMin = Math.round(Number(offerSalaryMin));
    const cleanMax = Math.round(Number(offerSalaryMax));
    if (!Number.isFinite(cleanMin) || cleanMin < 1000 || cleanMin > 500000) {
      showToast(
        isBn
          ? 'সর্বনিম্ন মাসিক সম্মানী ৳১,০০০ থেকে ৳৫,০০,০০০ এর মধ্যে হতে হবে।'
          : 'Minimum monthly honorarium must be between ৳1,000 and ৳500,000.',
        'error'
      );
      return;
    }
    const boundedMax = Math.max(cleanMin, Math.min(500000, Number.isFinite(cleanMax) ? cleanMax : cleanMin));

    setIsSubmittingOffer(true);
    try {
      const subjectsToSave = offerSubjects.length > 0 ? offerSubjects : ['Mathematics'];
      const classesToSave = offerClasses.length > 0 ? offerClasses : ['Class 9 - 10 (SSC)'];
      const areasToSave =
        offerAreas.length > 0 ? offerAreas : [getAreasOrUpazilas(offerDistrict)[0]];

      const autoTitle = `Available to Teach ${subjectsToSave.slice(0, 2).join(' & ')} (${classesToSave[0]}) in ${areasToSave[0]}, ${offerDistrict}`;
      const finalTitle = offerTitle.trim() || autoTitle;

      const payload = {
        title: finalTitle,
        tutorAvatar: myTutorProfile?.profilePhotoURL || myTutorProfile?.avatar || currentUser.avatar,
        tutorUniversity: myTutorProfile?.university || currentUser.university || '',
        tutorDepartment: myTutorProfile?.department || currentUser.department || '',
        headline:
          offerHeadline.trim() ||
          myTutorProfile?.headline ||
          (myTutorProfile?.university
            ? `${myTutorProfile.department ? `${myTutorProfile.department}, ` : ''}${myTutorProfile.university}`
            : ''),
        subjects: subjectsToSave,
        classes: classesToSave,
        mediums: offerMediums.length > 0 ? offerMediums : (['Bangla Medium'] as CurriculumMedium[]),
        tuitionTypes: offerModes.length > 0 ? offerModes : (['Home Tuition'] as TuitionType[]),
        division: offerDivision,
        district: offerDistrict,
        upazila: areasToSave[0],
        preferredAreas: areasToSave,
        daysPerWeek: Number(offerDaysPerWeek) || 3,
        preferredTime: offerPreferredTime.trim() || undefined,
        expectedSalaryMin: cleanMin,
        expectedSalaryMax: boundedMax,
        isNegotiable: offerNegotiable,
        preferredStudentGender: offerPreferredStudentGender,
        availability: offerAvailability,
        experienceSummary:
          offerExperience.trim() ||
          `Experienced in teaching ${subjectsToSave.slice(0, 3).join(', ')} with clear concept building and regular assessments.`,
        teachingMethod: offerMethod.trim() || undefined
      };

      if (editingTutorOffer) {
        await updateTutorOfferPost(editingTutorOffer.id, payload);
        setEditingTutorOffer(null);
        initializedOfferKeyRef.current = null;
        resetOfferFormToDefaults();
      } else {
        await postNewTutorOffer(payload);
        initializedOfferKeyRef.current = null;
        resetOfferFormToDefaults();
      }
    } catch {
      // Error toast already surfaced by AppContext
    } finally {
      setIsSubmittingOffer(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#FCFBFA] pb-14 text-left animate-fade-up">
      {/* Dedicated Top Header Section */}
      <section className="bg-gradient-to-br from-[#FFF6F3] via-[#FCFBFA] to-[#EFEAFF]/70 border-b border-[#EFEAE7]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setDirectoryTab(activePostingMode === 'offer' ? 'tutors' : 'tuitions');
                setActiveView(activePostingMode === 'offer' ? 'tutors' : 'tuitions');
              }}
              className="min-h-[44px] px-4 rounded-full bg-white hover:bg-[#F6F4F3] border border-[#EFEAE7] text-[#18181B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>
                {activePostingMode === 'offer'
                  ? isBn
                    ? 'টিউটর ডিরেক্টরিতে ফিরুন'
                    : 'Back to Tutors Page'
                  : isBn
                    ? 'টিউশন বোর্ডে ফিরুন'
                    : 'Back to Tuition Board'}
              </span>
            </button>

            <div className="flex items-center gap-2 text-xs text-[#52525B] font-medium">
              <span>{isBn ? '০% কমিশন' : '0% Commission'}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {activePostingMode === 'offer'
                  ? isBn
                    ? `${openOffersCount.toLocaleString()}টি টিউটর অফার`
                    : `${openOffersCount.toLocaleString()} Tutor Offers`
                  : isBn
                    ? `${openPostsCount.toLocaleString()}টি খোলা টিউশন চাহিদা`
                    : `${openPostsCount.toLocaleString()} Open Tuition Needs`}
              </span>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <img
                src="/assets/aistudio/felow-webstar-color_11ef6d13.svg"
                alt="FeLoW WebStaR"
                className="w-32 sm:w-40 h-auto block select-none"
              />

              {activePostingMode === 'guest' && (
                <>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#18181B] leading-tight tracking-tight text-balance">
                    {isBn
                      ? 'সঠিক পোর্টাল বেছে নিয়ে পোস্ট করুন'
                      : 'Choose Your Posting Portal'}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                    {isBn
                      ? 'শিক্ষার্থী ও অভিভাবকরা টিউটর খুঁজতে "Need for a Tuition" পোস্ট করেন, আর টিউটররা কী পড়াতে চান তা জানাতে "Post Tuition" প্রকাশ করেন।'
                      : 'Students and guardians publish "Need for a Tuition" to hire a tutor, while tutors publish "Post Tuition" to showcase what they are available to teach.'}
                  </p>
                </>
              )}

              {activePostingMode === 'need' && (
                <>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFEAFF] border border-[#E1D8FF] text-[11px] font-bold text-[#18181B]">
                    <Users className="w-3.5 h-3.5 text-[#7C5DFA]" />
                    <span>
                      {isBn
                        ? 'শিক্ষার্থী ও অভিভাবক পোর্টাল · Need for a Tuition'
                        : 'Student & Guardian Portal · Need for a Tuition'}
                    </span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#18181B] leading-tight tracking-tight text-balance">
                    {editingTuition
                      ? isBn
                        ? 'টিউশন চাহিদা সম্পাদনা করুন'
                        : 'Edit Need for a Tuition'
                      : isBn
                        ? 'টিউটরের জন্য আবেদন / Need for a Tuition'
                        : 'Need for a Tuition — Request a Verified Tutor'}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                    {isBn
                      ? 'বিনামূল্যে আপনার টিউশন চাহিদা প্রকাশ করুন। যাচাইকৃত বিশ্ববিদ্যালয় টিউটররা সরাসরি আবেদন করবেন এবং আপনার WhatsApp নম্বর অনুমোদনের আগ পর্যন্ত সুরক্ষিত থাকবে।'
                      : 'Publish what tutor you need with preferred subjects, district, and monthly salary. Verified university tutors apply directly while your WhatsApp stays privacy-protected.'}
                  </p>
                </>
              )}

              {activePostingMode === 'offer' && (
                <>
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF4D6] border border-[#F8E4AE] text-[11px] font-bold text-[#18181B]">
                    <GraduationCap className="w-3.5 h-3.5 text-[#EB624B]" />
                    <span>
                      {isBn
                        ? 'টিউটর পোর্টাল · Post Tuition (পড়াতে চাই)'
                        : 'Tutor Portal · Post Tuition (Teaching Offer)'}
                    </span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#18181B] leading-tight tracking-tight text-balance">
                    {editingTutorOffer
                      ? isBn
                        ? 'আপনার টিউশন অফার আপডেট করুন'
                        : 'Edit Your Post Tuition Offer'
                      : isBn
                        ? 'টিউশন পোস্ট করুন — আপনি কী পড়াতে চান জানান'
                        : 'Post Tuition — Share What You Are Available to Teach'}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                    {isBn
                      ? 'আপনার পড়ানোর বিষয়, শ্রেণি, পছন্দের এলাকা, সময়সূচি এবং প্রত্যাশিত সম্মানী পোস্ট করুন। শিক্ষার্থী ও অভিভাবকরা টিউটর পেজে আপনার অফার দেখতে পাবেন এবং সরাসরি যোগাযোগ করবেন।'
                      : 'Advertise the subjects, class levels, locations, and schedule you want to teach. Students and guardians discover your teaching offer on the Tutors page and connect with you directly.'}
                  </p>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {activePostingMode === 'offer' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDirectoryTab('tuitions');
                      setActiveView('tuitions');
                    }}
                    className="min-h-[44px] px-5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Briefcase className="w-4 h-4 shrink-0" />
                    <span>{isBn ? 'টিউশন চাহিদা দেখুন' : 'Browse Tuition Needs'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('dashboard')}
                    className="min-h-[44px] px-5 rounded-full bg-white hover:bg-[#EFEAFF] border border-[#EFEAE7] text-[#18181B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <span>{isBn ? 'টিউটর ড্যাশবোর্ড' : 'Tutor Dashboard'}</span>
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setDirectoryTab('tuitions');
                      setActiveView('tuitions');
                    }}
                    className="min-h-[44px] px-5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <Briefcase className="w-4 h-4 shrink-0" />
                    <span>{isBn ? 'সব টিউশন দেখুন' : 'Browse Tuition Board'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('search')}
                    className="min-h-[44px] px-5 rounded-full bg-white hover:bg-[#EFEAFF] border border-[#EFEAE7] text-[#18181B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    <span>{isBn ? 'টিউটর খুঁজুন' : 'Search Tutors'}</span>
                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Admin Dual-Mode Switcher (Hidden Admin Only) */}
          {currentRole === 'admin' && isAuthenticated && (
            <div className="pt-1 flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-[#EAE4E1]">
                <button
                  type="button"
                  onClick={() => setAdminMode('need')}
                  className={`h-9 px-4 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                    adminMode === 'need'
                      ? 'bg-[#18181B] text-white'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  Need for a Tuition (Learner)
                </button>
                <button
                  type="button"
                  onClick={() => setAdminMode('offer')}
                  className={`h-9 px-4 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                    adminMode === 'offer'
                      ? 'bg-[#EB624B] text-white'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  Post Tuition (Tutor Offer)
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* MODE 0: GUEST ROLE SELECTOR GATE                                      */}
      {/* ===================================================================== */}
      {activePostingMode === 'guest' && (
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Card 1: Student / Guardian -> Need for a Tuition */}
            <div className="ivory-card p-6 sm:p-7 bg-white border border-[#E1D8FF] flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#EFEAFF] border border-[#E1D8FF] flex items-center justify-center">
                  <Users className="w-6 h-6 text-[#18181B]" />
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#7C5DFA]">
                  {isBn ? 'শিক্ষার্থী ও অভিভাবকদের জন্য' : 'For Students & Guardians'}
                </div>
                <h2 className="font-display text-xl font-extrabold text-[#18181B]">
                  {isBn ? 'Need for a Tuition (টিউটর প্রয়োজন)' : 'Need for a Tuition'}
                </h2>
                <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                  {isBn
                    ? 'আপনার শ্রেণি, বিষয়, এলাকা এবং মাসিক বাজেট উল্লেখ করে বিনামূল্যে টিউশন সার্কুলার দিন। যাচাইকৃত বিশ্ববিদ্যালয় টিউটররা সরাসরি আবেদন করবেন।'
                    : 'Looking for a home or online tutor? Sign in with your Student or Guardian account to publish a tuition request and receive proposals from university tutors.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void openLoginForPortal('learner', 'login')}
                className="min-h-[48px] px-6 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <span>
                  {isBn
                    ? 'শিক্ষার্থী / অভিভাবক হিসেবে লগইন করুন'
                    : 'Continue as Student / Guardian'}
                </span>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
            </div>

            {/* Card 2: Tutor -> Post Tuition */}
            <div className="ivory-card p-6 sm:p-7 bg-[#FFF6F3] border border-[#F5E4DF] flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-white border border-[#F5E4DF] flex items-center justify-center">
                  <GraduationCap className="w-6 h-6 text-[#EB624B]" />
                </div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#C94A35]">
                  {isBn ? 'টিউটরদের জন্য' : 'For University Tutors'}
                </div>
                <h2 className="font-display text-xl font-extrabold text-[#18181B]">
                  {isBn ? 'Post Tuition (পড়াতে চাই)' : 'Post Tuition'}
                </h2>
                <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                  {isBn
                    ? 'আপনি কোন বিষয়, কোন শ্রেণি এবং কোন এলাকায় পড়াতে আগ্রহী তা পোস্ট করুন। অভিভাবকরা আপনার টিউশন অফার ও প্রোফাইল দেখে সরাসরি যোগাযোগ করবেন।'
                    : 'Want to teach students? Sign in with your Tutor account to publish teaching offers showing your subjects, preferred areas, schedule, and expected honorarium.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => void openLoginForPortal('tutor', 'login')}
                className="min-h-[48px] px-6 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
              >
                <span>
                  {isBn ? 'টিউটর হিসেবে লগইন করুন' : 'Continue as Tutor'}
                </span>
                <ArrowUpRight className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>

          <div className="rounded-[24px] bg-[#DCEBFA]/60 border border-[#C6DDF5] p-5 flex items-start gap-3 text-xs text-[#52525B]">
            <ShieldCheck className="w-5 h-5 text-[#18181B] shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong className="text-[#18181B]">
                {isBn ? 'রোল-ভিত্তিক সুরক্ষিত পোস্টিং:' : 'Strict Role Separation:'}
              </strong>{' '}
              {isBn
                ? 'শিক্ষার্থী ও অভিভাবকরা কেবল টিউটর খুঁজতে "Need for a Tuition" পোস্ট করতে পারেন, এবং টিউটররা কেবল পড়ানোর জন্য "Post Tuition" প্রকাশ করতে পারেন।'
                : 'Students & Guardians can only publish "Need for a Tuition" requests, while Tutors can only publish "Post Tuition" teaching offers—ensuring a clear, spam-free marketplace.'}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE 1: STUDENT / GUARDIAN — "NEED FOR A TUITION"                     */}
      {/* ===================================================================== */}
      {activePostingMode === 'need' && (
        <div
          ref={formTopRef}
          className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <section className="lg:col-span-7 space-y-4">
            <div className="ivory-card p-5 sm:p-7 bg-white space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFEAE7]">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#18181B]">
                    {editingTuition
                      ? isBn
                        ? 'টিউশন চাহিদা আপডেট করুন'
                        : 'Update Need for a Tuition'
                      : isBn
                        ? 'নতুন "Need for a Tuition" সার্কুলার'
                        : 'New Need for a Tuition Circular'}
                  </h2>
                  <p className="text-xs text-[#6B6B6B] mt-0.5">
                    {isBn
                      ? 'সঠিক শ্রেণি, বিষয়, এলাকা এবং সম্মানী উল্লেখ করুন'
                      : 'Specify class, subjects, location, and offered monthly honorarium'}
                  </p>
                </div>

                {editingTuition && (
                  <button
                    type="button"
                    onClick={cancelEditingNeed}
                    className="min-h-[40px] px-3.5 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{isBn ? 'এডিট বাতিল' : 'Cancel Edit'}</span>
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmitNeed} className="space-y-4 text-xs sm:text-sm">
                <div>
                  <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                    {isBn
                      ? 'শিরোনাম (ঐচ্ছিক — ফাঁকা রাখলে স্বয়ংক্রিয়ভাবে তৈরি হবে)'
                      : 'Post Title (Optional — auto-created if blank)'}
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      isBn
                        ? 'যেমন: ধানমন্ডিতে HSC পদার্থবিজ্ঞান ও গণিতের জন্য টিউটর প্রয়োজন'
                        : 'e.g. Need HSC Physics & Math Tutor in Dhanmondi'
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-sm text-[#18181B] placeholder:text-[#858585] focus:bg-white focus:outline-none focus:border-[#18181B]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'শ্রেণি / লেভেল *' : 'Class / Level *'}
                    </label>
                    <select
                      value={classGrade}
                      onChange={(e) => setClassGrade(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      {CLASS_GRADES.map(c => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'মাধ্যম *' : 'Medium *'}
                    </label>
                    <select
                      value={medium}
                      onChange={(e) => setMedium(e.target.value as CurriculumMedium)}
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      {EDUCATION_MEDIUMS.map(m => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#18181B] mb-2">
                    {isBn ? 'প্রয়োজনীয় বিষয়সমূহ *' : 'Subjects Needed *'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from(
                      new Set([...POPULAR_SUBJECTS.slice(0, 12), ...selectedSubjects])
                    ).map(sub => {
                      const active = selectedSubjects.includes(sub);
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => toggleItem(selectedSubjects, sub, setSelectedSubjects, true)}
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#18181B] text-white'
                              : 'bg-[#F6F4F3] text-[#52525B] hover:bg-[#EFEAFF] hover:text-[#18181B]'
                          }`}
                        >
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2 mt-2.5">
                    <input
                      type="text"
                      value={customSubject}
                      onChange={(e) => setCustomSubject(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomNeedSubject();
                        }
                      }}
                      placeholder={isBn ? 'অন্য বিষয় লিখুন...' : 'Add another subject...'}
                      className="flex-1 h-11 px-4 rounded-full bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] placeholder:text-[#858585] outline-none focus:bg-white focus:border-[#18181B]"
                    />
                    <button
                      type="button"
                      onClick={addCustomNeedSubject}
                      className="min-h-[44px] px-4 rounded-full bg-[#EFEAFF] hover:bg-[#E1D8FF] text-[#18181B] text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isBn ? 'যোগ করুন' : 'Add'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'বিভাগ' : 'Division'}
                    </label>
                    <select
                      value={division}
                      onChange={(e) => {
                        const nextDiv = e.target.value;
                        setDivision(nextDiv);
                        const nextDist = BD_DISTRICTS_BY_DIVISION[nextDiv]?.[0] || 'Dhaka';
                        setDistrict(nextDist);
                        setArea(getAreasOrUpazilas(nextDist)[0]);
                      }}
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      {BD_DIVISIONS.map(d => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'জেলা' : 'District'}
                    </label>
                    <select
                      value={district}
                      onChange={(e) => {
                        const nextDist = e.target.value;
                        setDistrict(nextDist);
                        setArea(getAreasOrUpazilas(nextDist)[0]);
                      }}
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      {districtsForDivision.map(d => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'এলাকা / উপজেলা' : 'Area / Upazila'}
                    </label>
                    <select
                      value={area}
                      onChange={(e) => setArea(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      {areasForDistrict.map(a => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'মাসিক সম্মানী (৳) *' : 'Monthly Salary (৳) *'}
                    </label>
                    <input
                      type="number"
                      required
                      min={1000}
                      max={500000}
                      step={500}
                      value={salaryOfferBDT}
                      onChange={(e) => setSalaryOfferBDT(Number(e.target.value))}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-sm text-[#18181B] font-mono font-bold tabular-nums outline-none focus:bg-white focus:border-[#18181B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'সপ্তাহে দিন' : 'Days / Week'}
                    </label>
                    <select
                      value={daysPerWeek}
                      onChange={(e) => setDaysPerWeek(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      {[1, 2, 3, 4, 5, 6].map(d => (
                        <option key={d} value={d}>
                          {d} {isBn ? 'দিন / সপ্তাহ' : 'days / week'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'টিউশন ধরন' : 'Tuition Mode'}
                    </label>
                    <select
                      value={tuitionType}
                      onChange={(e) => setTuitionType(e.target.value as TuitionType)}
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      {TUITION_TYPES.map(t => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'পছন্দের টিউটর' : 'Preferred Tutor'}
                    </label>
                    <select
                      value={preferredTutorGender}
                      onChange={(e) =>
                        setPreferredTutorGender(e.target.value as 'Any' | 'Male' | 'Female')
                      }
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      <option value="Any">{isBn ? 'যেকোনো টিউটর' : 'Any Tutor'}</option>
                      <option value="Male">{isBn ? 'পুরুষ টিউটর' : 'Male Tutor'}</option>
                      <option value="Female">{isBn ? 'মহিলা টিউটর' : 'Female Tutor'}</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn
                        ? 'WhatsApp নম্বর (আবেদন গ্রহণের পর দেখানো হবে)'
                        : 'WhatsApp Number (Shared after accept)'}
                    </label>
                    <input
                      type="tel"
                      value={whatsappNumber}
                      onChange={(e) => {
                        waTouchedRef.current = true;
                        setWhatsappNumber(e.target.value);
                      }}
                      placeholder="017XXXXXXXX"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-sm text-[#18181B] placeholder:text-[#858585] outline-none focus:bg-white focus:border-[#18181B]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                    {isBn ? 'বিস্তারিত বিবরণ / নোট' : 'Details / Requirements Note'}
                  </label>
                  <textarea
                    rows={3}
                    value={requirementsDescription}
                    onChange={(e) => setRequirementsDescription(e.target.value)}
                    placeholder={
                      isBn
                        ? 'সময়সূচি, পছন্দের বিশ্ববিদ্যালয় বা শিক্ষার্থীর চাহিদা লিখুন...'
                        : 'Write preferred class timing, university preference, or student learning goals...'
                    }
                    className="w-full p-3.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] placeholder:text-[#858585] outline-none focus:bg-white focus:border-[#18181B]"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-xs sm:text-sm text-[#52525B] cursor-pointer min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={isNegotiable}
                    onChange={(e) => setIsNegotiable(e.target.checked)}
                    className="w-4 h-4 accent-[#EB624B]"
                  />
                  <span>{isBn ? 'সম্মানী আলোচনা সাপেক্ষ' : 'Salary is negotiable'}</span>
                </label>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={isSubmittingNeed}
                    className="flex-1 min-w-[200px] min-h-[48px] px-6 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all active:scale-[0.98] shadow-xs"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {isSubmittingNeed
                        ? isBn
                          ? 'প্রকাশ করা হচ্ছে...'
                          : 'Saving...'
                        : editingTuition
                          ? isBn
                            ? 'পরিবর্তন সেভ করুন'
                            : 'Save Changes'
                          : isBn
                            ? 'Need for a Tuition পোস্ট করুন'
                            : 'Publish Need for a Tuition'}
                    </span>
                  </button>

                  {!editingTuition && (
                    <button
                      type="button"
                      onClick={resetNeedFormToDefaults}
                      className="min-h-[48px] px-4 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-[#18181B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isBn ? 'রিসেট' : 'Reset'}</span>
                    </button>
                  )}
                </div>
              </form>
            </div>
          </section>

          {/* Right Column: Your Need for a Tuition Posts */}
          <aside className="lg:col-span-5 space-y-4">
            <div className="ivory-card p-5 sm:p-6 bg-white space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFEAE7]">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-[#18181B]">
                    {isBn ? 'আপনার টিউশন চাহিদাসমূহ' : 'Your Tuition Needs'}
                  </h2>
                  <p className="text-xs text-[#6B6B6B] tabular-nums">
                    {isBn
                      ? `মোট ${myNeedPosts.length}টি পোস্ট`
                      : `${myNeedPosts.length} ${myNeedPosts.length === 1 ? 'request' : 'requests'} published`}
                  </p>
                </div>
                {myNeedPosts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveView('dashboard')}
                    className="min-h-[40px] px-3.5 rounded-full bg-[#F6F4F3] hover:bg-[#EFEAFF] text-xs font-bold text-[#18181B] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    {isBn ? 'আবেদন দেখুন' : 'View Applicants'}
                  </button>
                )}
              </div>

              {myNeedPosts.length === 0 ? (
                <div className="rounded-2xl bg-[#FFF6F3] border border-[#F5E4DF] p-5 text-center space-y-2">
                  <div className="font-display text-sm font-extrabold text-[#18181B]">
                    {isBn ? 'এখনো কোনো পোস্ট নেই' : 'No tuition requests yet'}
                  </div>
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    {isBn
                      ? 'বাম দিকের ফর্ম পূরণ করে আপনার প্রথম টিউটর চাহিদা প্রকাশ করুন।'
                      : 'Fill out the form on this page to publish your first Need for a Tuition post.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {myNeedPosts.map(post => {
                    const applicantCount = applications.filter(
                      a => a.tuitionPostId === post.id && a.status !== 'withdrawn'
                    ).length;
                    const isEditingThis = editingTuition?.id === post.id;
                    const nextStatus = post.status === 'open' ? 'closed' : 'open';

                    return (
                      <article
                        key={post.id}
                        className={`p-4 rounded-2xl border transition-colors space-y-3 ${
                          isEditingThis
                            ? 'bg-[#FFF6F3] border-[#EB624B]/60'
                            : 'bg-[#F8F6F5] border-[#EFEAE7]'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#C94A35] uppercase font-mono tabular-nums">
                            <span>{post.status}</span>
                            <span aria-hidden="true">·</span>
                            <span>৳{post.salaryOfferBDT.toLocaleString()}/mo</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#52525B]">
                              {applicantCount}{' '}
                              {isBn ? 'আবেদন' : applicantCount === 1 ? 'applicant' : 'applicants'}
                            </span>
                          </div>

                          <h3 className="font-display text-sm sm:text-base font-extrabold text-[#18181B] leading-snug break-words">
                            {post.title}
                          </h3>

                          <div className="text-xs text-[#52525B] break-words">
                            {post.classGrade} · {post.subjects.slice(0, 3).join(', ')} · {post.area},{' '}
                            {post.district}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => viewTuitionDetail(post)}
                            className="min-h-[40px] px-3.5 rounded-full bg-white hover:bg-[#EFEAFF] border border-[#EFEAE7] text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{isBn ? 'দেখুন' : 'View'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => startEditingNeed(post)}
                            className="min-h-[40px] px-3.5 rounded-full bg-white hover:bg-[#FFF6F3] border border-[#EFEAE7] text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isBn ? 'এডিট' : 'Edit'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void updateTuitionPostStatus(post.id, nextStatus)}
                            className="min-h-[40px] px-3.5 rounded-full bg-white hover:bg-[#F6F4F3] border border-[#EFEAE7] text-xs font-semibold text-[#52525B] cursor-pointer transition-colors"
                          >
                            {post.status === 'open'
                              ? isBn
                                ? 'বন্ধ করুন'
                                : 'Close Post'
                              : isBn
                                ? 'পুনরায় খুলুন'
                                : 'Reopen'}
                          </button>

                          {confirmDeleteNeedId === post.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  void deleteTuitionPost(post.id);
                                  setConfirmDeleteNeedId(null);
                                  if (isEditingThis) cancelEditingNeed();
                                }}
                                className="min-h-[40px] px-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition-colors"
                              >
                                {isBn ? 'নিশ্চিত ডিলিট' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteNeedId(null)}
                                className="min-h-[40px] px-3 rounded-full bg-white border border-[#EFEAE7] text-xs font-semibold text-[#52525B] cursor-pointer"
                              >
                                {isBn ? 'না' : 'Cancel'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteNeedId(post.id)}
                              aria-label="Delete post"
                              className="min-h-[40px] min-w-[40px] px-3 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Privacy & Workflow Summary */}
            <div className="rounded-[24px] bg-[#DCEBFA]/60 border border-[#C6DDF5] p-5 space-y-3 text-xs text-[#18181B]">
              <div className="font-display text-sm font-extrabold flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#18181B] shrink-0" />
                <span>
                  {isBn ? 'গোপনীয়তা ও টিউশন প্রক্রিয়া' : 'Privacy-First Tuition Workflow'}
                </span>
              </div>
              <div className="space-y-2 text-[#52525B] leading-relaxed">
                <div>
                  <span className="font-bold text-[#18181B]">01.</span>{' '}
                  {isBn
                    ? 'পোস্ট সম্পূর্ণ বিনামূল্যে এবং সাথে সাথে টিউশন বোর্ডে প্রকাশিত হয়।'
                    : 'Your tuition request goes live immediately on the Tuition Board at 0% commission.'}
                </div>
                <div>
                  <span className="font-bold text-[#18181B]">02.</span>{' '}
                  {isBn
                    ? 'যোগ্য টিউটররা তাঁদের প্রোফাইল ও প্রত্যাশিত সম্মানীসহ আবেদন পাঠান।'
                    : 'University tutors apply with their credentials, department, and expected fee.'}
                </div>
                <div>
                  <span className="font-bold text-[#18181B]">03.</span>{' '}
                  {isBn
                    ? 'আপনার WhatsApp নম্বর শুধুমাত্র শর্টলিস্ট বা অনুমোদিত টিউটরদের সাথেই শেয়ার হয়।'
                    : 'Your WhatsApp number stays hidden until you shortlist or accept an applicant.'}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE 2: TUTOR — "POST TUITION" (TEACHING OFFER -> tutorOfferPosts)     */}
      {/* ===================================================================== */}
      {activePostingMode === 'offer' && (
        <div
          ref={formTopRef}
          className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          <section className="lg:col-span-7 space-y-4">
            <div className="ivory-card p-5 sm:p-7 bg-white space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFEAE7]">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#18181B]">
                    {editingTutorOffer
                      ? isBn
                        ? 'টিউশন অফার সম্পাদনা করুন'
                        : 'Update Your Post Tuition Offer'
                      : isBn
                        ? 'নতুন "Post Tuition" অফার তৈরি করুন'
                        : 'Create a Post Tuition Offer'}
                  </h2>
                  <p className="text-xs text-[#6B6B6B] mt-0.5">
                    {isBn
                      ? 'আপনি যে বিষয়, শ্রেণি এবং এলাকায় পড়াতে চান তা প্রকাশ করুন'
                      : 'Specify the subjects, grades, areas, and schedule you want to teach'}
                  </p>
                </div>

                {editingTutorOffer && (
                  <button
                    type="button"
                    onClick={cancelEditingOffer}
                    className="min-h-[40px] px-3.5 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{isBn ? 'এডিট বাতিল' : 'Cancel Edit'}</span>
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmitOffer} className="space-y-4 text-xs sm:text-sm">
                <div>
                  <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                    {isBn
                      ? 'অফার শিরোনাম (ঐচ্ছিক — ফাঁকা রাখলে স্বয়ংক্রিয়ভাবে তৈরি হবে)'
                      : 'Offer Title (Optional — auto-created if blank)'}
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={offerTitle}
                    onChange={(e) => setOfferTitle(e.target.value)}
                    placeholder={
                      isBn
                        ? 'যেমন: HSC পদার্থবিজ্ঞান ও উচ্চতর গণিত পড়াতে চাই (ধানমন্ডি / অনলাইন)'
                        : 'e.g. Available to Teach HSC Physics & Higher Math in Dhanmondi / Online'
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-sm text-[#18181B] placeholder:text-[#858585] focus:bg-white focus:outline-none focus:border-[#18181B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                    {isBn ? 'টিউটর পরিচিতি / হেডলাইন' : 'Credential Highlight / Headline'}
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={offerHeadline}
                    onChange={(e) => setOfferHeadline(e.target.value)}
                    placeholder={
                      isBn
                        ? 'যেমন: BUET CSE · ৩+ বছরের অভিজ্ঞতা · সহজবোধ্য পাঠদান'
                        : 'e.g. BUET CSE · 3+ yrs experience · Concept-first & exam prep'
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-sm text-[#18181B] placeholder:text-[#858585] focus:bg-white focus:outline-none focus:border-[#18181B]"
                  />
                </div>

                {/* Subjects I Teach */}
                <div>
                  <label className="block text-xs font-semibold text-[#18181B] mb-2">
                    {isBn ? 'যে বিষয়গুলো পড়াতে চান *' : 'Subjects You Teach *'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {Array.from(
                      new Set([...POPULAR_SUBJECTS.slice(0, 14), ...offerSubjects])
                    ).map(sub => {
                      const active = offerSubjects.includes(sub);
                      return (
                        <button
                          key={sub}
                          type="button"
                          onClick={() => toggleItem(offerSubjects, sub, setOfferSubjects, true)}
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#18181B] text-white'
                              : 'bg-[#F6F4F3] text-[#52525B] hover:bg-[#EFEAFF] hover:text-[#18181B]'
                          }`}
                        >
                          {sub}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex gap-2 mt-2.5">
                    <input
                      type="text"
                      value={offerCustomSubject}
                      onChange={(e) => setOfferCustomSubject(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomOfferSubject();
                        }
                      }}
                      placeholder={isBn ? 'অন্য বিষয় যোগ করুন...' : 'Add another subject...'}
                      className="flex-1 h-11 px-4 rounded-full bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] placeholder:text-[#858585] outline-none focus:bg-white focus:border-[#18181B]"
                    />
                    <button
                      type="button"
                      onClick={addCustomOfferSubject}
                      className="min-h-[44px] px-4 rounded-full bg-[#EFEAFF] hover:bg-[#E1D8FF] text-[#18181B] text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isBn ? 'যোগ করুন' : 'Add'}</span>
                    </button>
                  </div>
                </div>

                {/* Classes I Teach */}
                <div>
                  <label className="block text-xs font-semibold text-[#18181B] mb-2">
                    {isBn ? 'যে শ্রেণিগুলো পড়াতে চান *' : 'Classes / Levels You Teach *'}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CLASS_GRADES.map(cls => {
                      const active = offerClasses.includes(cls);
                      return (
                        <button
                          key={cls}
                          type="button"
                          onClick={() => toggleItem(offerClasses, cls, setOfferClasses, true)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#EB624B] text-white'
                              : 'bg-[#F6F4F3] text-[#52525B] hover:bg-[#FFF6F3] hover:text-[#18181B]'
                          }`}
                        >
                          {cls}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Mediums & Tuition Modes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-2">
                      {isBn ? 'শিক্ষার মাধ্যম *' : 'Mediums *'}
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {EDUCATION_MEDIUMS.map(med => {
                        const active = offerMediums.includes(med);
                        return (
                          <button
                            key={med}
                            type="button"
                            onClick={() => toggleItem(offerMediums, med, setOfferMediums, true)}
                            className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#18181B] text-white'
                                : 'bg-[#F6F4F3] text-[#52525B] hover:bg-[#EFEAFF]'
                            }`}
                          >
                            {med}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-2">
                      {isBn ? 'পড়ানোর ধরন *' : 'Tuition Modes *'}
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {TUITION_TYPES.map(mode => {
                        const active = offerModes.includes(mode);
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => toggleItem(offerModes, mode, setOfferModes, true)}
                            className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                              active
                                ? 'bg-[#18181B] text-white'
                                : 'bg-[#F6F4F3] text-[#52525B] hover:bg-[#EFEAFF]'
                            }`}
                          >
                            {mode}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Location & Preferred Areas */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'বিভাগ' : 'Division'}
                    </label>
                    <select
                      value={offerDivision}
                      onChange={(e) => {
                        const nextDiv = e.target.value;
                        setOfferDivision(nextDiv);
                        const nextDist = BD_DISTRICTS_BY_DIVISION[nextDiv]?.[0] || 'Dhaka';
                        setOfferDistrict(nextDist);
                        setOfferAreas([getAreasOrUpazilas(nextDist)[0]]);
                      }}
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      {BD_DIVISIONS.map(d => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'জেলা *' : 'District *'}
                    </label>
                    <select
                      value={offerDistrict}
                      onChange={(e) => {
                        const nextDist = e.target.value;
                        setOfferDistrict(nextDist);
                        setOfferAreas([getAreasOrUpazilas(nextDist)[0]]);
                      }}
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      {offerDistrictsForDivision.map(d => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#18181B] mb-2">
                    {isBn
                      ? `${offerDistrict}-এ পড়ানোর এলাকা নির্বাচন করুন`
                      : `Preferred Teaching Areas in ${offerDistrict}`}
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {offerAreasForDistrict.map(a => {
                      const active = offerAreas.includes(a);
                      return (
                        <button
                          key={a}
                          type="button"
                          onClick={() => toggleItem(offerAreas, a, setOfferAreas, true)}
                          className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#18181B] text-white'
                              : 'bg-[#F6F4F3] text-[#52525B] hover:bg-[#EFEAFF]'
                          }`}
                        >
                          {a}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Expected Salary, Days/Week & Time */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'সর্বনিম্ন সম্মানী (৳/মাস) *' : 'Min Expected Fee (৳/mo) *'}
                    </label>
                    <input
                      type="number"
                      required
                      min={1000}
                      max={500000}
                      step={500}
                      value={offerSalaryMin}
                      onChange={(e) => setOfferSalaryMin(Number(e.target.value))}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-sm text-[#18181B] font-mono font-bold tabular-nums outline-none focus:bg-white focus:border-[#18181B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'সর্বোচ্চ সম্মানী (৳/মাস)' : 'Max Expected Fee (৳/mo)'}
                    </label>
                    <input
                      type="number"
                      min={1000}
                      max={500000}
                      step={500}
                      value={offerSalaryMax}
                      onChange={(e) => setOfferSalaryMax(Number(e.target.value))}
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-sm text-[#18181B] font-mono font-bold tabular-nums outline-none focus:bg-white focus:border-[#18181B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'সপ্তাহে দিন' : 'Days / Week'}
                    </label>
                    <select
                      value={offerDaysPerWeek}
                      onChange={(e) => setOfferDaysPerWeek(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      {[1, 2, 3, 4, 5, 6, 7].map(d => (
                        <option key={d} value={d}>
                          {d} {isBn ? 'দিন / সপ্তাহ' : 'days / week'}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'প্রাপ্যতা' : 'Availability'}
                    </label>
                    <select
                      value={offerAvailability}
                      onChange={(e) =>
                        setOfferAvailability(
                          e.target.value as 'Available Now' | 'Busy' | 'Available from Next Month'
                        )
                      }
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      <option value="Available Now">Available Now</option>
                      <option value="Available from Next Month">Available from Next Month</option>
                      <option value="Busy">Busy</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'পছন্দের সময়' : 'Preferred Schedule'}
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={offerPreferredTime}
                      onChange={(e) => setOfferPreferredTime(e.target.value)}
                      placeholder="e.g. Evening (4 PM – 8 PM)"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] placeholder:text-[#858585] outline-none focus:bg-white focus:border-[#18181B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                      {isBn ? 'শিক্ষার্থী পছন্দ' : 'Preferred Student'}
                    </label>
                    <select
                      value={offerPreferredStudentGender}
                      onChange={(e) =>
                        setOfferPreferredStudentGender(e.target.value as 'Any' | 'Male' | 'Female')
                      }
                      className="w-full h-11 px-3 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] outline-none focus:bg-white focus:border-[#18181B]"
                    >
                      <option value="Any">{isBn ? 'যেকোনো শিক্ষার্থী' : 'Any Student'}</option>
                      <option value="Male">{isBn ? 'ছাত্র' : 'Male Student'}</option>
                      <option value="Female">{isBn ? 'ছাত্রী' : 'Female Student'}</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                    {isBn ? 'অভিজ্ঞতা ও পাঠদানের ধরন' : 'Experience & Teaching Approach'}
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1500}
                    value={offerExperience}
                    onChange={(e) => setOfferExperience(e.target.value)}
                    placeholder={
                      isBn
                        ? 'পূর্ববর্তী টিউশন অভিজ্ঞতা, পরীক্ষার প্রস্তুতি ও লেকচার শীট সম্পর্কে লিখুন...'
                        : 'Describe your teaching experience, exam prep style, mock tests, or demo class availability...'
                    }
                    className="w-full p-3.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] placeholder:text-[#858585] outline-none focus:bg-white focus:border-[#18181B]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                    {isBn ? 'পাঠদানের বিশেষ নোট (ঐচ্ছিক)' : 'Teaching Method Note (Optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={800}
                    value={offerMethod}
                    onChange={(e) => setOfferMethod(e.target.value)}
                    placeholder={
                      isBn
                        ? 'যেমন: প্রথম ২টি ডেমো ক্লাস ফ্রি + সাপ্তাহিক ক্লাস টেস্ট'
                        : 'e.g. 2 trial classes available · Weekly progress feedback for parents'
                    }
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] placeholder:text-[#858585] outline-none focus:bg-white focus:border-[#18181B]"
                  />
                </div>

                <label className="flex items-center gap-2.5 text-xs sm:text-sm text-[#52525B] cursor-pointer min-h-[36px]">
                  <input
                    type="checkbox"
                    checked={offerNegotiable}
                    onChange={(e) => setOfferNegotiable(e.target.checked)}
                    className="w-4 h-4 accent-[#EB624B]"
                  />
                  <span>{isBn ? 'সম্মানী আলোচনা সাপেক্ষ' : 'Fee is negotiable'}</span>
                </label>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={isSubmittingOffer}
                    className="flex-1 min-w-[200px] min-h-[48px] px-6 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all active:scale-[0.98] shadow-xs"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {isSubmittingOffer
                        ? isBn
                          ? 'প্রকাশ করা হচ্ছে...'
                          : 'Publishing...'
                        : editingTutorOffer
                          ? isBn
                            ? 'অফার আপডেট করুন'
                            : 'Save Offer Changes'
                          : isBn
                            ? 'Post Tuition প্রকাশ করুন'
                            : 'Publish Post Tuition'}
                    </span>
                  </button>

                  {!editingTutorOffer && (
                    <button
                      type="button"
                      onClick={resetOfferFormToDefaults}
                      className="min-h-[48px] px-4 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-[#18181B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{isBn ? 'রিসেট' : 'Reset'}</span>
                    </button>
                  )}
                </div>
              </form>
            </div>
          </section>

          {/* Right Column: Your Tutor Teaching Offers */}
          <aside className="lg:col-span-5 space-y-4">
            <div className="ivory-card p-5 sm:p-6 bg-white space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFEAE7]">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-extrabold text-[#18181B]">
                    {isBn ? 'আপনার Post Tuition অফারসমূহ' : 'Your Post Tuition Offers'}
                  </h2>
                  <p className="text-xs text-[#6B6B6B] tabular-nums">
                    {isBn
                      ? `মোট ${myTutorOffers.length}টি অফার`
                      : `${myTutorOffers.length} ${myTutorOffers.length === 1 ? 'offer' : 'offers'} published`}
                  </p>
                </div>
                {myTutorProfile && (
                  <button
                    type="button"
                    onClick={() => viewTutorDetail(myTutorProfile)}
                    className="min-h-[40px] px-3.5 rounded-full bg-[#F6F4F3] hover:bg-[#EFEAFF] text-xs font-bold text-[#18181B] cursor-pointer transition-colors whitespace-nowrap"
                  >
                    {isBn ? 'আমার প্রোফাইল' : 'View Profile'}
                  </button>
                )}
              </div>

              {myTutorOffers.length === 0 ? (
                <div className="rounded-2xl bg-[#FFF6F3] border border-[#F5E4DF] p-5 text-center space-y-2">
                  <div className="font-display text-sm font-extrabold text-[#18181B]">
                    {isBn ? 'এখনো কোনো টিউশন অফার নেই' : 'No teaching offers published yet'}
                  </div>
                  <p className="text-xs text-[#52525B] leading-relaxed">
                    {isBn
                      ? 'বাম দিকের ফর্ম পূরণ করে জানান আপনি কোন বিষয় ও শ্রেণি পড়াতে চান।'
                      : 'Publish your first Post Tuition offer so parents and students can discover what you teach.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {myTutorOffers.map(offer => {
                    const isEditingThis = editingTutorOffer?.id === offer.id;
                    const nextStatus = offer.status === 'open' ? 'paused' : 'open';

                    return (
                      <article
                        key={offer.id}
                        className={`p-4 rounded-2xl border transition-colors space-y-3 ${
                          isEditingThis
                            ? 'bg-[#FFF6F3] border-[#EB624B]/60'
                            : 'bg-[#F8F6F5] border-[#EFEAE7]'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-[#C94A35] uppercase font-mono tabular-nums">
                            <span>{offer.status}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              ৳{offer.expectedSalaryMin.toLocaleString()}–
                              {offer.expectedSalaryMax.toLocaleString()}/mo
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#15803D]">{offer.availability}</span>
                          </div>

                          <h3 className="font-display text-sm sm:text-base font-extrabold text-[#18181B] leading-snug break-words">
                            {offer.title}
                          </h3>

                          <div className="text-xs text-[#52525B] break-words">
                            {offer.subjects.slice(0, 3).join(', ')} ·{' '}
                            {offer.preferredAreas.slice(0, 2).join(', ') || offer.district}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {myTutorProfile && (
                            <button
                              type="button"
                              onClick={() => viewTutorDetail(myTutorProfile)}
                              className="min-h-[40px] px-3.5 rounded-full bg-white hover:bg-[#EFEAFF] border border-[#EFEAE7] text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>{isBn ? 'দেখুন' : 'Profile'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => startEditingOffer(offer)}
                            className="min-h-[40px] px-3.5 rounded-full bg-white hover:bg-[#FFF6F3] border border-[#EFEAE7] text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isBn ? 'এডিট' : 'Edit'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void updateTutorOfferPostStatus(offer.id, nextStatus)}
                            className="min-h-[40px] px-3.5 rounded-full bg-white hover:bg-[#F6F4F3] border border-[#EFEAE7] text-xs font-semibold text-[#52525B] inline-flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            {offer.status === 'open' ? (
                              <>
                                <PauseCircle className="w-3.5 h-3.5" />
                                <span>{isBn ? 'বিরতি' : 'Pause'}</span>
                              </>
                            ) : (
                              <>
                                <PlayCircle className="w-3.5 h-3.5" />
                                <span>{isBn ? 'চালু করুন' : 'Reopen'}</span>
                              </>
                            )}
                          </button>

                          {confirmDeleteOfferId === offer.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  void deleteTutorOfferPost(offer.id);
                                  setConfirmDeleteOfferId(null);
                                  if (isEditingThis) cancelEditingOffer();
                                }}
                                className="min-h-[40px] px-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition-colors"
                              >
                                {isBn ? 'নিশ্চিত ডিলিট' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteOfferId(null)}
                                className="min-h-[40px] px-3 rounded-full bg-white border border-[#EFEAE7] text-xs font-semibold text-[#52525B] cursor-pointer"
                              >
                                {isBn ? 'না' : 'Cancel'}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOfferId(offer.id)}
                              aria-label="Delete teaching offer"
                              className="min-h-[40px] min-w-[40px] px-3 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Tutor Offer Guide */}
            <div className="rounded-[24px] bg-[#EFEAFF]/70 border border-[#E1D8FF] p-5 space-y-3 text-xs text-[#18181B]">
              <div className="font-display text-sm font-extrabold flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[#18181B] shrink-0" />
                <span>
                  {isBn ? 'কিভাবে Post Tuition কাজ করে' : 'How Post Tuition Works'}
                </span>
              </div>
              <div className="space-y-2 text-[#52525B] leading-relaxed">
                <div>
                  <span className="font-bold text-[#18181B]">01.</span>{' '}
                  {isBn
                    ? 'আপনি যেসব বিষয়, শ্রেণি ও এলাকায় পড়াতে আগ্রহী তা প্রকাশ করুন।'
                    : 'Publish your teaching availability by subject, grade, area, and expected honorarium.'}
                </div>
                <div>
                  <span className="font-bold text-[#18181B]">02.</span>{' '}
                  {isBn
                    ? 'টিউটর পেজে অভিভাবক ও শিক্ষার্থীরা আপনার টিউশন অফার দেখতে পাবেন।'
                    : 'Your offer appears in the Tutors showcase where students and guardians browse.'}
                </div>
                <div>
                  <span className="font-bold text-[#18181B]">03.</span>{' '}
                  {isBn
                    ? 'আগ্রহী অভিভাবকরা আপনার টিউটর প্রোফাইল দেখে সরাসরি আমন্ত্রণ বা WhatsApp করবেন।'
                    : 'Interested guardians open your Tutor Profile to send a direct invite or WhatsApp message.'}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
