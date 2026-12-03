import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  Edit3,
  Eye,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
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
import { CurriculumMedium, TuitionPost, TuitionType } from '../../types';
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
    applications,
    viewTuitionDetail,
    currentUser,
    isAuthenticated,
    setAuthModalMode,
    setIsAuthModalOpen,
    setActiveView,
    setDirectoryTab,
    showToast,
    language
  } = useApp();

  const isBn = language === 'bn';
  const formTopRef = useRef<HTMLDivElement>(null);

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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const initializedKeyRef = useRef<string | null>(null);
  const waTouchedRef = useRef(false);

  const resetFormToDefaults = () => {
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
    const targetKey = editingTuition
      ? `edit:${editingTuition.id}`
      : `create:${currentUser.id || 'guest'}`;
    if (initializedKeyRef.current === targetKey) {
      if (editingTuition && !waTouchedRef.current && editingTuition.whatsappNumber) {
        setWhatsappNumber(editingTuition.whatsappNumber);
      }
      return;
    }
    initializedKeyRef.current = targetKey;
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
      resetFormToDefaults();
    }
  }, [editingTuition, currentUser]);

  const myPosts = useMemo(() => {
    if (!isAuthenticated || !currentUser.id) return [];
    return tuitionPosts.filter(p => p.learnerId === currentUser.id);
  }, [tuitionPosts, isAuthenticated, currentUser.id]);

  const openPostsCount = useMemo(
    () => tuitionPosts.filter(p => p.status === 'open').length,
    [tuitionPosts]
  );

  const toggleSubject = (sub: string) => {
    setSelectedSubjects(prev =>
      prev.includes(sub) ? prev.filter(s => s !== sub) : [...prev, sub]
    );
  };

  const addCustomSubject = () => {
    const trimmed = customSubject.trim();
    if (!trimmed) return;
    if (!selectedSubjects.includes(trimmed)) {
      setSelectedSubjects(prev => [...prev, trimmed]);
    }
    setCustomSubject('');
  };

  const districtsForDivision = BD_DISTRICTS_BY_DIVISION[division] || ['Dhaka'];
  const areasForDistrict = getAreasOrUpazilas(district);

  const startEditingPost = (post: TuitionPost) => {
    setEditingTuition(post);
    formTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const cancelEditing = () => {
    setEditingTuition(null);
    initializedKeyRef.current = null;
    resetFormToDefaults();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isAuthenticated) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast(
        isBn
          ? 'টিউশন পোস্ট প্রকাশ করতে অনুগ্রহ করে Google দিয়ে সাইন ইন করুন।'
          : 'Please sign in with Google to publish your tuition post.',
        'info'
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

    setIsSubmitting(true);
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
          `Looking for an experienced tutor for ${classGrade} (${subjectsToSave.join(', ')}) in ${area}, ${district}.`
      };

      if (editingTuition) {
        await updateTuitionPost(editingTuition.id, payload);
        setEditingTuition(null);
        initializedKeyRef.current = null;
        resetFormToDefaults();
      } else {
        await postNewTuition(payload);
        initializedKeyRef.current = null;
        resetFormToDefaults();
      }
    } catch {
      // Error toast is already surfaced by AppContext
    } finally {
      setIsSubmitting(false);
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
                setDirectoryTab('tuitions');
                setActiveView('tuitions');
              }}
              className="min-h-[44px] px-4 rounded-full bg-white hover:bg-[#F6F4F3] border border-[#EFEAE7] text-[#18181B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'টিউশন বোর্ডে ফিরুন' : 'Back to Tuition Board'}</span>
            </button>

            <div className="flex items-center gap-2 text-xs text-[#52525B] font-medium">
              <span>{isBn ? '০% কমিশন' : '0% Commission'}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {isBn
                  ? `${openPostsCount.toLocaleString()}টি খোলা টিউশন`
                  : `${openPostsCount.toLocaleString()} Open Tuitions`}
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
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#18181B] leading-tight tracking-tight text-balance">
                {editingTuition
                  ? isBn
                    ? 'টিউশন পোস্ট সম্পাদনা করুন'
                    : 'Edit Tuition Post'
                  : isBn
                    ? 'নতুন টিউশন পোস্ট তৈরি ও পরিচালনা করুন'
                    : 'Create & Manage Tuition Posts'}
              </h1>
              <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                {isBn
                  ? 'বিনামূল্যে আপনার টিউশন চাহিদা প্রকাশ করুন। যাচাইকৃত বিশ্ববিদ্যালয় টিউটররা সরাসরি আবেদন করবেন এবং আপনার WhatsApp নম্বর অনুমোদনের আগ পর্যন্ত সুরক্ষিত থাকবে।'
                  : 'Publish a free tuition circular with your preferred subjects, district, and monthly salary. Verified university tutors apply directly while your WhatsApp stays privacy-protected.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
            </div>
          </div>
        </div>
      </section>

      {/* Main Dedicated Page Body */}
      <div
        ref={formTopRef}
        className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Left Column: Full-Page Post Editor */}
        <section className="lg:col-span-7 space-y-4">
          {!isAuthenticated && (
            <div className="rounded-[24px] bg-[#EFEAFF] border border-[#E1D8FF] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-display text-base font-extrabold text-[#18181B]">
                  {isBn
                    ? 'পোস্ট প্রকাশ করতে Google দিয়ে সাইন ইন করুন'
                    : 'Sign in with Google to publish your post'}
                </h2>
                <p className="text-xs text-[#52525B] leading-relaxed">
                  {isBn
                    ? 'আপনি এখনই ফর্মটি পূরণ করতে পারেন—সাবমিট করার সময় সাইন ইন করলে আপনার টিউশন সার্কুলার সরাসরি লাইভ হবে।'
                    : 'You can fill out the requirements below and sign in with Google when ready to publish.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuthModalMode('login');
                  setIsAuthModalOpen(true);
                }}
                className="min-h-[44px] px-5 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-xs font-bold inline-flex items-center justify-center cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                {isBn ? 'Google দিয়ে সাইন ইন' : 'Continue with Google'}
              </button>
            </div>
          )}

          <div className="ivory-card p-5 sm:p-7 bg-white space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#EFEAE7]">
              <div>
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#18181B]">
                  {editingTuition
                    ? isBn
                      ? 'টিউশন তথ্য আপডেট করুন'
                      : 'Update Tuition Details'
                    : isBn
                      ? 'নতুন টিউশন সার্কুলার'
                      : 'New Tuition Circular'}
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
                  onClick={cancelEditing}
                  className="min-h-[40px] px-3.5 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{isBn ? 'এডিট বাতিল' : 'Cancel Edit'}</span>
                </button>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs sm:text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#18181B] mb-1.5">
                  {isBn
                    ? 'পোস্ট শিরোনাম (ঐচ্ছিক — ফাঁকা রাখলে স্বয়ংক্রিয়ভাবে তৈরি হবে)'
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
                        onClick={() => toggleSubject(sub)}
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
                        addCustomSubject();
                      }
                    }}
                    placeholder={isBn ? 'অন্য বিষয় লিখুন...' : 'Add another subject...'}
                    className="flex-1 h-11 px-4 rounded-full bg-[#F6F4F3] border border-[#EAE4E1] text-xs sm:text-sm text-[#18181B] placeholder:text-[#858585] outline-none focus:bg-white focus:border-[#18181B]"
                  />
                  <button
                    type="button"
                    onClick={addCustomSubject}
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
                  disabled={isSubmitting}
                  className="flex-1 min-w-[200px] min-h-[48px] px-6 rounded-full bg-[#EB624B] hover:bg-[#DC533D] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition-all active:scale-[0.98] shadow-xs"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {isSubmitting
                      ? isBn
                        ? 'প্রকাশ করা হচ্ছে...'
                        : 'Saving...'
                      : editingTuition
                        ? isBn
                          ? 'পরিবর্তন সেভ করুন'
                          : 'Save Changes'
                        : isBn
                          ? 'টিউশন পোস্ট করুন'
                          : 'Publish Tuition Post'}
                  </span>
                </button>

                {!editingTuition && (
                  <button
                    type="button"
                    onClick={resetFormToDefaults}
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

        {/* Right Column: Your Tuition Posts + Privacy & Steps Guide */}
        <aside className="lg:col-span-5 space-y-4">
          <div className="ivory-card p-5 sm:p-6 bg-white space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EFEAE7]">
              <div>
                <h2 className="font-display text-base sm:text-lg font-extrabold text-[#18181B]">
                  {isBn ? 'আপনার টিউশন পোস্টসমূহ' : 'Your Tuition Posts'}
                </h2>
                <p className="text-xs text-[#6B6B6B] tabular-nums">
                  {isAuthenticated
                    ? isBn
                      ? `মোট ${myPosts.length}টি পোস্ট`
                      : `${myPosts.length} ${myPosts.length === 1 ? 'post' : 'posts'} published`
                    : isBn
                      ? 'আপনার পোস্ট দেখতে সাইন ইন করুন'
                      : 'Sign in to manage your published posts'}
                </p>
              </div>
              {isAuthenticated && myPosts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveView('dashboard')}
                  className="min-h-[40px] px-3.5 rounded-full bg-[#F6F4F3] hover:bg-[#EFEAFF] text-xs font-bold text-[#18181B] cursor-pointer transition-colors whitespace-nowrap"
                >
                  {isBn ? 'আবেদন দেখুন' : 'View Applicants'}
                </button>
              )}
            </div>

            {!isAuthenticated ? (
              <div className="rounded-2xl bg-[#F8F6F5] border border-[#EFEAE7] p-4 space-y-2 text-xs text-[#52525B] leading-relaxed">
                <p>
                  {isBn
                    ? 'সাইন ইন করার পর আপনার সব টিউশন পোস্ট এখান থেকে সরাসরি এডিট, ওপেন/ক্লোজ বা ডিলিট করতে পারবেন।'
                    : 'Once signed in with Google, all of your tuition circulars appear here with instant edit, open/close, and applicant controls.'}
                </p>
              </div>
            ) : myPosts.length === 0 ? (
              <div className="rounded-2xl bg-[#FFF6F3] border border-[#F5E4DF] p-5 text-center space-y-2">
                <div className="font-display text-sm font-extrabold text-[#18181B]">
                  {isBn ? 'এখনো কোনো পোস্ট নেই' : 'No tuition posts yet'}
                </div>
                <p className="text-xs text-[#52525B] leading-relaxed">
                  {isBn
                    ? 'বাম দিকের ফর্ম পূরণ করে আপনার প্রথম টিউশন সার্কুলার প্রকাশ করুন।'
                    : 'Fill out the form on this page to publish your first free tuition post.'}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {myPosts.map(post => {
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
                            {applicantCount} {isBn ? 'আবেদন' : applicantCount === 1 ? 'applicant' : 'applicants'}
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
                          onClick={() => startEditingPost(post)}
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

                        {confirmDeleteId === post.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                void deleteTuitionPost(post.id);
                                setConfirmDeleteId(null);
                                if (isEditingThis) cancelEditing();
                              }}
                              className="min-h-[40px] px-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition-colors"
                            >
                              {isBn ? 'নিশ্চিত ডিলিট' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[40px] px-3 rounded-full bg-white border border-[#EFEAE7] text-xs font-semibold text-[#52525B] cursor-pointer"
                            >
                              {isBn ? 'না' : 'Cancel'}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(post.id)}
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
                  : 'Your circular goes live immediately on the Tuition Board at 0% commission.'}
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
    </div>
  );
};
