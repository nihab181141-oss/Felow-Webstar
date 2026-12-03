import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  Search,
  ShieldCheck,
  Users
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

type ManualRole = 'learner' | 'tutor';
type ManualLang = 'en' | 'bn';

interface GuideAction {
  labelEn: string;
  labelBn: string;
  onClick: () => void;
}

interface GuideStep {
  number: string;
  titleEn: string;
  titleBn: string;
  bodyEn: string;
  bodyBn: string;
  action?: GuideAction;
}

export const UserManualPage: React.FC = () => {
  const {
    currentRole,
    isAuthenticated,
    setActiveView,
    setDirectoryTab,
    openCreateTuitionModal,
    openLoginForPortal
  } = useApp();

  // Default to English; visitors can switch to Bangla at the top anytime.
  const [manualLang, setManualLang] = useState<ManualLang>('en');
  const [manualRole, setManualRole] = useState<ManualRole>(
    currentRole === 'tutor' ? 'tutor' : 'learner'
  );

  const isBn = manualLang === 'bn';

  const guardianSteps: GuideStep[] = [
    {
      number: '01',
      titleEn: 'Sign In Strictly as a Student / Guardian',
      titleBn: 'স্টুডেন্ট / গার্জিয়ান পোর্টালে আলাদা লগইন',
      bodyEn:
        'Always use the Student / Guardian Login portal with Google. Even if you use the same Gmail as a tutor profile elsewhere, your Guardian workspace remains completely separate with zero accidental role switching.',
      bodyBn:
        'সবসময় Google দিয়ে "শিক্ষার্থী / অভিভাবক লগইন" পোর্টাল ব্যবহার করুন। একই জিমেইল থাকলেও আপনার গার্জিয়ান ও টিউটর অ্যাকাউন্ট সম্পূর্ণ আলাদা থাকবে।',
      action:
        isAuthenticated && currentRole === 'learner'
          ? {
              labelEn: 'Open My Student Dashboard',
              labelBn: 'আমার স্টুডেন্ট ড্যাশবোর্ডে যান',
              onClick: () => setActiveView('dashboard')
            }
          : {
              labelEn: 'Open Student / Guardian Login',
              labelBn: 'স্টুডেন্ট / গার্জিয়ান লগইন খুলুন',
              onClick: () => void openLoginForPortal('learner', 'login')
            }
    },
    {
      number: '02',
      titleEn: 'Filter Tutors by Subject, Rate & Location',
      titleBn: 'বিষয়, বেতন ও এলাকা দিয়ে টিউটর খুঁজুন',
      bodyEn:
        'Open the Tutors Directory and use the filtering sidebar to narrow tutors by district (Dhaka, Chattogram, Rajshahi, Sylhet, Khulna, etc.), teaching subject, and monthly/hourly rate range—or search any tutor directly by name.',
      bodyBn:
        'টিউটর ডিরেক্টরির ফিল্টার সাইডবার থেকে জেলা, পড়ানোর বিষয় এবং বাজেট অনুযায়ী টিউটর বাছাই করুন অথবা নাম লিখে যেকোনো টিউটরের প্রোফাইল সরাসরি খুঁজে দেখুন।',
      action: {
        labelEn: 'Browse Tutors Directory',
        labelBn: 'টিউটর ডিরেক্টরি দেখুন',
        onClick: () => {
          setDirectoryTab('tutors');
          setActiveView('tutors');
        }
      }
    },
    {
      number: '03',
      titleEn: 'Post a Tuition Requirement for Free',
      titleBn: 'বিনামূল্যে টিউশন সার্কুলার পোস্ট করুন',
      bodyEn:
        'Need qualified university tutors to apply to you? Post a tuition circular with class/grade, subjects, area, days per week, and your offered monthly budget in BDT.',
      bodyBn:
        'যোগ্য বিশ্ববিদ্যালয় টিউটরদের আবেদন পেতে শ্রেণি, বিষয়, এলাকা, সপ্তাহে কয়দিন এবং সম্মানী উল্লেখ করে একটি টিউশন বিজ্ঞপ্তি পোস্ট করুন।',
      action: {
        labelEn: 'Post Need for a Tuition',
        labelBn: 'টিউটর প্রয়োজন পোস্ট করুন',
        onClick: () => {
          if (!isAuthenticated) {
            void openLoginForPortal('learner', 'register');
          } else {
            openCreateTuitionModal();
          }
        }
      }
    },
    {
      number: '04',
      titleEn: 'Search Tutor Profiles by Name & Connect on WhatsApp',
      titleBn: 'নাম দিয়ে টিউটর খুঁজে সরাসরি WhatsApp-এ যোগাযোগ করুন',
      bodyEn:
        'Open the Search tab anytime to find any registered tutor by name, university, or subject, or click the WhatsApp button on any tutor card to start a pre-filled conversation right away.',
      bodyBn:
        'যেকোনো সময় Search ট্যাব থেকে নাম, বিশ্ববিদ্যালয় বা বিষয় লিখে টিউটর খুঁজুন এবং টিউটর কার্ডের WhatsApp বাটনে ক্লিক করে সরাসরি মেসেজ করুন।',
      action: {
        labelEn: 'Open Tutor Search Page',
        labelBn: 'টিউটর সার্চ পেজ খুলুন',
        onClick: () => setActiveView('search')
      }
    }
  ];

  const tutorSteps: GuideStep[] = [
    {
      number: '01',
      titleEn: 'Sign In via the Separate Tutor Login Portal',
      titleBn: 'আলাদা টিউটর লগইন পোর্টাল ব্যবহার করুন',
      bodyEn:
        'Use the Tutor Login portal to access your teaching dashboard and profile setup. Your Tutor account stays strictly isolated from Student / Guardian sessions—even when using the same Gmail.',
      bodyBn:
        'পড়ানোর ড্যাশবোর্ড এবং প্রোফাইল সেটআপের জন্য "টিউটর লগইন" পোর্টাল ব্যবহার করুন। আপনার টিউটর অ্যাকাউন্ট সবসময় আলাদা ও সুরক্ষিত থাকবে।',
      action:
        isAuthenticated && currentRole === 'tutor'
          ? {
              labelEn: 'Open My Tutor Dashboard',
              labelBn: 'আমার টিউটর ড্যাশবোর্ডে যান',
              onClick: () => setActiveView('dashboard')
            }
          : {
              labelEn: 'Open Tutor Login Portal',
              labelBn: 'টিউটর লগইন পোর্টালে যান',
              onClick: () => void openLoginForPortal('tutor', 'login')
            }
    },
    {
      number: '02',
      titleEn: 'Complete & Publish Your Tutor Profile',
      titleBn: 'টিউটর প্রোফাইল সম্পূর্ণ করে পাবলিশ করুন',
      bodyEn:
        'Add your profile photo, university, department, HSC/SSC results, subjects, preferred districts/areas, expected monthly honorarium, and valid WhatsApp contact so guardians can discover and message you.',
      bodyBn:
        'আপনার ছবি, বিশ্ববিদ্যালয়, বিভাগ, পড়ানোর বিষয়, পছন্দের এলাকা, প্রত্যাশিত সম্মানী এবং সঠিক WhatsApp নম্বর দিয়ে প্রোফাইল পাবলিশ করুন।',
      action: {
        labelEn: 'Edit / Set Up Tutor Profile',
        labelBn: 'টিউটর প্রোফাইল সেটআপ / এডিট করুন',
        onClick: () => {
          if (isAuthenticated && currentRole === 'tutor') {
            setActiveView('tutor-onboarding');
          } else {
            void openLoginForPortal('tutor', 'register');
          }
        }
      }
    },
    {
      number: '03',
      titleEn: 'Request Verification & Earn Gold Badge & Milestones',
      titleBn: 'ভেরিফিকেশন রিকোয়েস্ট পাঠিয়ে গোল্ড ব্যাজ অর্জন করুন',
      bodyEn:
        'In Tutor Dashboard → Profile Verification & Gold Badge, submit your University Student ID card and NID. Once approved by admin, your profile displays the Gold Verified Checkmark and trust achievements (Verified, Top Rated, Super Tutor).',
      bodyBn:
        'টিউটর ড্যাশবোর্ডের ভেরিফিকেশন সেকশনে গিয়ে বিশ্ববিদ্যালয় আইডি ও এনআইডি জমা দিন। অ্যাডমিন যাচাইয়ের পর আপনার প্রোফাইলে গোল্ড ভেরিফাইড টিক চিহ্ন ও অ্যাচিভমেন্ট ব্যাজ যুক্ত হবে।',
      action: {
        labelEn: 'Go to Dashboard & Verification',
        labelBn: 'ড্যাশবোর্ড ও ভেরিফিকেশনে যান',
        onClick: () => {
          if (isAuthenticated && currentRole === 'tutor') {
            setActiveView('dashboard');
          } else {
            void openLoginForPortal('tutor', 'login');
          }
        }
      }
    },
    {
      number: '04',
      titleEn: 'Apply to Open Tuitions & Track Monthly Views',
      titleBn: 'খোলা টিউশনে আবেদন ও মাসিক অ্যানালিটিক্স দেখুন',
      bodyEn:
        'Explore the live Tuition Board, filter by district and subject, send tailored applications with your expected fee, respond to guardian invitations, and track profile views & inquiries in your monthly analytics chart.',
      bodyBn:
        'টিউশন বোর্ডে আপনার এলাকার খোলা টিউশন দেখুন, সরাসরি আবেদন পাঠান, অভিভাবকদের আমন্ত্রণ গ্রহণ করুন এবং মাসিক অ্যানালিটিক্সে প্রোফাইল ভিউ দেখুন।',
      action: {
        labelEn: 'Browse Open Tuitions',
        labelBn: 'খোলা টিউশন বোর্ড দেখুন',
        onClick: () => {
          setDirectoryTab('tuitions');
          setActiveView('tuitions');
        }
      }
    }
  ];

  const steps = manualRole === 'tutor' ? tutorSteps : guardianSteps;

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#FCFBFA] pb-14 text-left animate-fade-up">
      {/* Branded Top Header Banner */}
      <section className="bg-gradient-to-br from-[#FFF6F3] via-white to-[#EFEAFF]/70 border-b border-[#EFEAE7]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setActiveView('landing')}
              className="h-10 px-4 rounded-full bg-white hover:bg-[#F6F4F3] border border-[#EFEAE7] text-[#18181B] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>{isBn ? 'মার্কেটপ্লেসে ফিরুন' : 'Back to Marketplace'}</span>
            </button>

            {/* Top Language Switcher: Default English, Switchable to Bangla */}
            <div
              className="inline-flex items-center p-1 rounded-full bg-white border border-[#EAE4E1] shadow-2xs"
              role="group"
              aria-label="Manual language"
            >
              <button
                type="button"
                onClick={() => setManualLang('en')}
                className={`h-8 px-3.5 rounded-full text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  manualLang === 'en'
                    ? 'bg-[#18181B] text-white shadow-2xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setManualLang('bn')}
                className={`h-8 px-3.5 rounded-full text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  manualLang === 'bn'
                    ? 'bg-[#EB624B] text-white shadow-2xs'
                    : 'text-[#52525B] hover:text-[#18181B]'
                }`}
              >
                বাংলা
              </button>
            </div>
          </div>

          {/* Official Brand Logo + Title */}
          <div className="ivory-card p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5 bg-white">
            <div className="space-y-2.5 max-w-xl">
              <img
                src="/assets/aistudio/felow-webstar-color_11ef6d13.svg"
                alt="FeLoW WebStaR Official Logo"
                className="w-40 sm:w-48 h-auto block select-none"
              />
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF6F3] border border-[#F5E4DF] text-[11px] font-bold text-[#C94A35]">
                <BookOpen className="w-3.5 h-3.5" />
                <span>{isBn ? 'অফিশিয়াল ব্যবহার নির্দেশিকা' : 'Official Platform Guide'}</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#18181B] leading-tight tracking-tight">
                {isBn ? 'FeLoW WebStaR ব্যবহার নির্দেশিকা' : 'FeLoW WebStaR User Manual'}
              </h1>
              <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                {isBn
                  ? 'টিউটর ও অভিভাবক উভয়ের জন্য ধাপে ধাপে ব্যবহারের নিয়ম এবং সরাসরি ফিচার শর্টকাট।'
                  : 'Complete step-by-step instructions for Students, Guardians, and Tutors with direct shortcuts to every feature.'}
              </p>
            </div>

            <div className="flex flex-col gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveView('search')}
                className="h-10 px-5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{isBn ? 'টিউটর খুঁজুন' : 'Search Tutors'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDirectoryTab('tuitions');
                  setActiveView('tuitions');
                }}
                className="h-10 px-5 rounded-full bg-[#FFF6F3] hover:bg-[#FFEBE6] border border-[#F5E4DF] text-[#C94A35] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>{isBn ? 'টিউশন বোর্ড' : 'Tuition Board'}</span>
              </button>
            </div>
          </div>

          {/* Segmented Audience Selector */}
          <div className="grid grid-cols-2 gap-2.5 p-1.5 rounded-2xl bg-white border border-[#EFEAE7]">
            <button
              type="button"
              onClick={() => setManualRole('learner')}
              className={`h-11 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
                manualRole === 'learner'
                  ? 'bg-[#18181B] text-white shadow-xs'
                  : 'text-[#52525B] hover:bg-[#F6F4F3] hover:text-[#18181B]'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {isBn ? 'শিক্ষার্থী / অভিভাবক' : 'Students & Guardians'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setManualRole('tutor')}
              className={`h-11 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
                manualRole === 'tutor'
                  ? 'bg-[#EB624B] text-white shadow-xs'
                  : 'text-[#52525B] hover:bg-[#FFF6F3] hover:text-[#18181B]'
              }`}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span className="truncate">
                {isBn ? 'টিউটর গাইড' : 'Tutors'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Steps & Trust Body */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {steps.map(step => (
            <article
              key={step.number}
              className="ivory-card p-5 sm:p-6 flex flex-col justify-between gap-4"
            >
              <div className="flex items-start gap-3.5">
                <span className="font-mono text-xs font-extrabold px-2.5 py-1 rounded-lg bg-[#FFF6F3] border border-[#F5E4DF] text-[#C94A35] tabular-nums shrink-0 mt-0.5">
                  {step.number}
                </span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <h2 className="font-display text-base font-extrabold text-[#18181B] leading-snug">
                    {isBn ? step.titleBn : step.titleEn}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed">
                    {isBn ? step.bodyBn : step.bodyEn}
                  </p>
                </div>
              </div>

              {step.action && (
                <div className="pt-2 border-t border-[#F6F4F3]">
                  <button
                    type="button"
                    onClick={step.action.onClick}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C94A35] hover:text-[#EB624B] hover:underline cursor-pointer"
                  >
                    <span>{isBn ? step.action.labelBn : step.action.labelEn}</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>

        {/* Strict Account Separation & Trust Highlight */}
        <div className="rounded-[24px] bg-[#EFEAFF]/75 border border-[#E1D8FF] p-5 sm:p-6 flex items-start gap-3.5 text-xs sm:text-sm text-[#18181B]">
          <ShieldCheck className="w-5 h-5 text-[#7C5DFA] shrink-0 mt-0.5" />
          <div className="space-y-1.5">
            <div className="font-display font-extrabold flex items-center gap-1.5">
              <BadgeCheck className="w-4 h-4 text-[#D97706] shrink-0" />
              <span>
                {isBn
                  ? 'আলাদা অ্যাকাউন্ট নিরাপত্তা ও যাচাইকৃত টিউটর'
                  : 'Strict Account Separation & Verification Trust'}
              </span>
            </div>
            <p className="text-[#52525B] leading-relaxed">
              {isBn
                ? 'স্টুডেন্ট/গার্জিয়ান অ্যাকাউন্ট এবং টিউটর অ্যাকাউন্টের জন্য আলাদা লগইন পোর্টাল থাকায় কখনো ভুলবশত রোল পরিবর্তন হয়ে যাওয়ার ঝুঁকি নেই। ভেরিফিকেশন ডকুমেন্ট কেবল অ্যাডমিন রিভিউয়ের জন্য সুরক্ষিত থাকে।'
                : 'Student/Guardian and Tutor accounts use dedicated login portals so a student session never switches unexpectedly into tutor mode. Verification IDs remain strictly private while approved profiles show the Gold Verified checkmark.'}
            </p>
          </div>
        </div>

        {/* Bottom Action Row */}
        <div className="ivory-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDirectoryTab('tutors');
                setActiveView('tutors');
              }}
              className="h-10 px-4 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{isBn ? 'টিউটর ডিরেক্টরি' : 'Browse Tutors'}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('search')}
              className="h-10 px-4 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-xs font-bold text-[#18181B] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{isBn ? 'টিউটর সার্চ' : 'Find Tutor by Name'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveView('landing')}
            className="h-10 px-5 rounded-full bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{isBn ? 'মার্কেটপ্লেসে ফিরুন' : 'Done · Return Home'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
