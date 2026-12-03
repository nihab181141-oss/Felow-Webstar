import React, { useState } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'motion/react';
import {
  Users,
  Briefcase,
  Search,
  PlusCircle,
  User,
  GraduationCap,
  Bookmark,
  BookOpen,
  Shield,
  Globe,
  LogOut,
  ChevronRight,
  Settings,
  X
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandWordmark } from './shared/BrandWordmark';
import { PWAInstallButton } from './shared/PWAInstallButton';

type DockTabId = 'tutors' | 'tuitions' | 'search' | 'post' | 'account';

export const MobileBottomNav: React.FC = () => {
  const {
    activeView,
    setActiveView,
    directoryTab,
    setDirectoryTab,
    setMobileDetailOpen,
    currentUser,
    currentRole,
    isAuthenticated,
    openLoginForPortal,
    setEditingTuition,
    isPostTuitionOpen,
    logoutUser,
    setIsAuthModalOpen,
    setAuthModalMode,
    savedTutorIds,
    savedTuitionIds,
    notifications,
    language,
    setLanguage
  } = useApp();

  const [isAccountOpen, setIsAccountOpen] = useState(false);

  const isBn = language === 'bn';
  const savedCount = savedTutorIds.length + savedTuitionIds.length;
  const unreadCount = notifications.filter(n => !n.read).length;

  const isDirectoryView =
    activeView === 'landing' ||
    activeView === 'tutors' ||
    activeView === 'tuitions';

  const activeDockTab: DockTabId = (() => {
    if (!isAccountOpen && (activeView === 'posts' || isPostTuitionOpen)) return 'post';
    if (
      isAccountOpen ||
      activeView === 'dashboard' ||
      activeView === 'admin' ||
      activeView === 'tutor-onboarding'
    ) {
      return 'account';
    }
    if (activeView === 'search') {
      return 'search';
    }
    if (activeView === 'tuition-detail' || (isDirectoryView && directoryTab === 'tuitions')) {
      return 'tuitions';
    }
    return 'tutors';
  })();

  const requireAuthOrRun = (action: () => void) => {
    setIsAccountOpen(false);
    if (!isAuthenticated) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      return;
    }
    action();
  };

  const handleDockSelect = (tab: DockTabId) => {
    if (tab === 'tutors') {
      setIsAccountOpen(false);
      setMobileDetailOpen(false);
      setDirectoryTab('tutors');
      setActiveView('tutors');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (tab === 'tuitions') {
      setIsAccountOpen(false);
      setMobileDetailOpen(false);
      setDirectoryTab('tuitions');
      setActiveView('tuitions');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (tab === 'search') {
      setIsAccountOpen(false);
      setMobileDetailOpen(false);
      setActiveView('search');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (tab === 'post') {
      setIsAccountOpen(false);
      setMobileDetailOpen(false);
      setEditingTuition(null);
      setActiveView('posts');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setIsAccountOpen(prev => !prev);
  };

  const dockItems: Array<{
    id: DockTabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: 'tutors',
      label: isBn ? 'টিউটর' : 'Tutors',
      icon: Users
    },
    {
      id: 'tuitions',
      label: isBn ? 'টিউশন' : 'Tuitions',
      icon: Briefcase
    },
    {
      id: 'search',
      label: isBn ? 'খুঁজুন' : 'Search',
      icon: Search
    },
    {
      id: 'post',
      label: isBn ? 'পোস্ট' : 'Posts',
      icon: PlusCircle
    },
    {
      id: 'account',
      label: isBn ? 'অ্যাকাউন্ট' : 'Account',
      icon: User,
      badge: isAuthenticated ? unreadCount : 0
    }
  ];

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isAccountOpen && (
          <motion.div
            key="mobile-account-drawer"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="md:hidden fixed inset-x-0 top-16 bottom-16 z-30 bg-[#FCFBFA] overflow-y-auto p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-[#18181B]">
                {isBn ? 'অ্যাকাউন্ট' : 'Account'}
              </h2>
              <button
                type="button"
                onClick={() => setIsAccountOpen(false)}
                aria-label="Close account sheet"
                className="w-9 h-9 rounded-full bg-[#F6F4F3] hover:bg-[#EAE4E1] text-[#18181B] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => {
                  setActiveView('dashboard');
                  setIsAccountOpen(false);
                }}
                className="w-full ivory-card p-4 flex items-center justify-between gap-3 text-left cursor-pointer bg-gradient-to-r from-[#FFF6F3] via-white to-[#EFEAFF]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.name}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-xs shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#18181B] truncate">{currentUser.name}</div>
                    <div className="text-xs font-medium text-[#52525B]">
                      {currentRole === 'tutor'
                        ? 'Tutor Page'
                        : currentRole === 'admin'
                          ? 'Admin'
                          : 'Student / Guardian'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#6B6B6B] shrink-0" />
              </button>
            ) : (
              <div className="ivory-card p-4 space-y-3 bg-[#FFF6F3] border-[#F5E4DF]">
                <div className="text-sm font-bold text-[#18181B]">
                  {isBn ? <><BrandWordmark />-এ যোগ দিন</> : 'Sign in with Google'}
                </div>
                <p className="text-xs text-[#52525B] leading-relaxed">
                  {isBn
                    ? 'টিউশন পোস্ট করতে বা টিউটরদের WhatsApp করতে সাইন ইন করুন।'
                    : 'Sign in to message tutors on WhatsApp, save favorites, or post tuitions.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsAccountOpen(false);
                    setAuthModalMode('login');
                    setIsAuthModalOpen(true);
                  }}
                  className="w-full h-11 bg-[#EB624B] hover:bg-[#DC533D] text-white text-sm font-bold rounded-full cursor-pointer transition-all"
                >
                  {isBn ? 'Google দিয়ে সাইন ইন' : 'Continue with Google'}
                </button>
              </div>
            )}

            {/* Quick Pastel Bento Action Tiles */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => requireAuthOrRun(() => setActiveView('dashboard'))}
                className="p-3.5 rounded-[22px] bg-[#EFEAFF] border border-[#E1D8FF] text-left space-y-1.5 cursor-pointer active:scale-[0.98] transition-transform"
              >
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-2xs">
                  <Bookmark className="w-4 h-4 text-[#EB624B]" />
                </div>
                <div className="text-xs font-bold text-[#18181B] flex items-center justify-between gap-1">
                  <span>{isBn ? 'সেভ ও প্রোফাইল' : 'Profile & Saved'}</span>
                  {isAuthenticated && savedCount > 0 && (
                    <span className="font-mono text-[#EB624B] tabular-nums">{savedCount}</span>
                  )}
                </div>
              </button>

              {(!isAuthenticated || currentRole === 'tutor') && (
                <button
                  type="button"
                  onClick={() => {
                    setIsAccountOpen(false);
                    if (!isAuthenticated) {
                      void openLoginForPortal('tutor', 'register');
                    } else {
                      setActiveView('tutor-onboarding');
                    }
                  }}
                  className="p-3.5 rounded-[22px] bg-[#DCEBFA]/75 border border-[#C6DDF5] text-left space-y-1.5 cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-2xs">
                    <GraduationCap className="w-4 h-4 text-[#18181B]" />
                  </div>
                  <div className="text-xs font-bold text-[#18181B]">
                    {currentRole === 'tutor'
                      ? (isBn ? 'টিউটর পেজ এডিট' : 'Edit Tutor Page')
                      : (isBn ? 'টিউটর লগইন / পেজ' : 'Tutor Login Portal')}
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsAccountOpen(false);
                  setActiveView('user-manual');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="p-3.5 rounded-[22px] bg-[#FFF4D6] border border-[#F8E4AE] text-left space-y-1.5 cursor-pointer active:scale-[0.98] transition-transform"
              >
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-2xs">
                  <BookOpen className="w-4 h-4 text-[#C94A35]" />
                </div>
                <div className="text-xs font-bold text-[#18181B]">
                  {isBn ? 'ইউজার ম্যানুয়াল' : 'User Manual'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
                className={`p-3.5 rounded-[22px] bg-[#FFF6F3] border border-[#F5E4DF] text-left space-y-1.5 cursor-pointer active:scale-[0.98] transition-transform ${
                  isAuthenticated && currentRole !== 'tutor' ? 'col-span-2 sm:col-span-1' : ''
                }`}
              >
                <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center shadow-2xs">
                  <Globe className="w-4 h-4 text-[#18181B]" />
                </div>
                <div className="text-xs font-bold text-[#18181B] flex items-center justify-between">
                  <span>{isBn ? 'ভাষা পরিবর্তন' : 'Language'}</span>
                  <span className="text-[#EB624B]">{language === 'en' ? 'English' : 'বাংলা'}</span>
                </div>
              </button>
            </div>

            {(isAuthenticated) && (
              <div className="ivory-card divide-y divide-[#EFEAE7] overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    setActiveView('dashboard');
                    setIsAccountOpen(false);
                  }}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-sm font-medium text-[#18181B] hover:bg-[#F6F4F3] cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[#6B6B6B] shrink-0" />
                  <span>{isBn ? 'অ্যাকাউন্ট সেটিংস ও ডিলিট' : 'Account Settings & Delete'}</span>
                </button>

                {currentRole === 'admin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('admin');
                      setIsAccountOpen(false);
                    }}
                    className="w-full px-4 py-3.5 flex items-center gap-3 text-sm font-medium text-[#18181B] hover:bg-[#F6F4F3] cursor-pointer"
                  >
                    <Shield className="w-4 h-4 text-[#EB624B] shrink-0" />
                    <span>Admin Moderation</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    logoutUser();
                    setIsAccountOpen(false);
                  }}
                  className="w-full px-4 py-3.5 flex items-center gap-3 text-sm font-medium text-[#18181B] hover:bg-[#FFF6F3] cursor-pointer"
                >
                  <LogOut className="w-4 h-4 text-[#6B6B6B] shrink-0" />
                  <span>{isBn ? 'লগ আউট' : 'Log Out'}</span>
                </button>
              </div>
            )}

            <PWAInstallButton
              variant="tile"
              onAction={() => setIsAccountOpen(false)}
            />

            <div className="pt-6 pb-8 flex justify-center">
              <img
                src="/assets/aistudio/felow-webstar-color_11ef6d13.svg"
                alt="FeLoW WebStaR"
                className="w-[min(86vw,360px)] max-w-full h-auto block select-none"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Standard Docked 5-Option Bottom Navigation Bar with Sliding Icon-to-Icon Transition */}
      <nav
        aria-label="Mobile docked navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/92 backdrop-blur-md border-t border-[#EFEAE7] shadow-[0_-4px_24px_rgba(24,24,27,0.05)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
          {dockItems.map(item => {
            const Icon = item.icon;
            const isActive = activeDockTab === item.id;
            const isPostTab = item.id === 'post';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleDockSelect(item.id)}
                aria-current={isActive ? 'page' : undefined}
                aria-expanded={item.id === 'account' ? isAccountOpen : undefined}
                className="relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#18181B] rounded-xl px-0.5"
              >
                {/* Smooth Sliding Top Bar */}
                {isActive && (
                  <motion.span
                    layoutId="docked-nav-top-bar"
                    transition={{ type: 'spring', stiffness: 580, damping: 38, mass: 0.5 }}
                    className="absolute top-0 w-8 h-[3px] rounded-b-full bg-[#18181B]"
                  />
                )}

                {/* Smooth Sliding Pill Highlight Behind Icon */}
                <div className="relative flex items-center justify-center w-10 h-7">
                  {isActive && (
                    <motion.span
                      layoutId="docked-nav-pill"
                      transition={{ type: 'spring', stiffness: 580, damping: 38, mass: 0.5 }}
                      className={`absolute inset-0 rounded-full ${
                        isPostTab ? 'bg-[#EB624B]/15' : 'bg-[#EFEAFF]'
                      }`}
                    />
                  )}
                  <motion.span
                    animate={{
                      y: isActive ? -1 : 0,
                      scale: isActive ? 1.08 : 1
                    }}
                    transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                    className={`relative z-10 flex items-center justify-center ${
                      isActive
                        ? 'text-[#18181B]'
                        : isPostTab
                        ? 'text-[#EB624B]'
                        : 'text-[#6B6B6B]'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px] shrink-0" />
                  </motion.span>

                  {item.badge ? (
                    <span className="absolute -top-0.5 right-0.5 z-20 min-w-[15px] h-[15px] px-1 rounded-full bg-[#EB624B] text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {item.badge > 9 ? '9+' : item.badge}
                    </span>
                  ) : null}
                </div>

                <span
                  className={`text-[10px] sm:text-[11px] leading-none truncate max-w-full transition-colors duration-150 ${
                    isActive
                      ? 'font-bold text-[#18181B]'
                      : isPostTab
                      ? 'font-semibold text-[#18181B]'
                      : 'font-medium text-[#6B6B6B]'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </MotionConfig>
  );
};
