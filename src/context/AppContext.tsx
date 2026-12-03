import React, { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  TutorProfile,
  TutorPrivateContact,
  Review,
  LearnerProfile,
  TuitionPost,
  TuitionPostStatus,
  TutorOfferPost,
  TutorOfferPostStatus,
  Application,
  Invitation,
  TutorProfileView,
  VerificationQueueItem,
  NotificationItem,
  ReportItem,
  UserAccount,
  UserRole,
  ApplicationStatus,
  MarketplaceStats,
  calculateTutorCompleteness,
  isTutorProfileMandatoryComplete,
  isTutorVerified,
  DEFAULT_PLACEHOLDER_AVATAR
} from '../types';
import { TRANSLATIONS, getDivisionByDistrict } from '../data/bangladeshData';
import {
  auth,
  db,
  testConnection,
  loginWithGooglePopup,
  logout,
  deleteUserAccountFromFirebase,
  adminDeleteUserAccountInFirestore,
  isAdminUserInFirestore,
  extractFriendlyErrorMessage,
  fetchUserAccountFromFirestore,
  mapUserAccountDoc,
  saveLearnerProfileInFirestore,
  fetchLearnerProfileFromFirestore,
  mapLearnerProfileDoc,
  ensureTutorProfileRegisteredInFirestore,
  saveTutorProfileInFirestore,
  fetchTutorProfileById,
  fetchTutorContactDetails,
  fetchTutorProfilesPage,
  mapTutorProfileDoc,
  fetchTutorReviewsFromFirestore,
  submitTutorReviewInFirestore,
  deleteTutorReviewInFirestore,
  createTuitionPostInFirestore,
  updateTuitionPostInFirestore,
  updateTuitionPostStatusInFirestore,
  fetchTuitionPrivateContact,
  deleteTuitionPostInFirestore,
  fetchPublicTuitionPostsPage,
  fetchTuitionPostById,
  mapTuitionPostDoc,
  createTutorOfferPostInFirestore,
  updateTutorOfferPostInFirestore,
  updateTutorOfferPostStatusInFirestore,
  deleteTutorOfferPostInFirestore,
  transferTuitionPostToTutorOfferInFirestore,
  fetchPublicTutorOfferPostsPage,
  mapTutorOfferPostDoc,
  submitApplicationInFirestore,
  updateApplicationStatusInFirestore,
  sendInvitationInFirestore,
  respondToInvitationInFirestore,
  toggleTutorFavouriteInFirestore,
  toggleSavedTuitionInFirestore,
  submitVerificationInFirestore,
  updateVerificationInFirestore,
  submitReportInFirestore,
  resolveReportInFirestore,
  markNotificationAsReadInFirestore,
  markAllNotificationsAsReadInFirestore,
  uploadDocumentToStorage,
  uploadAvatarToStorage,
  UploadProgressInfo,
  persistUserAvatarInFirestore,
  syncMarketplaceUserRoleInFirestore,
  reconcileMarketplaceDirectoryAndStatsInFirestore,
  toIsoDateString
} from '../services/firebase';
import {
  BrowserNotifPermission,
  formatRelativeTime,
  getBrowserNotificationPermission,
  showBrowserNotification
} from '../utils/notifications';
import {
  getWebPushStatus,
  subscribeToWebPush,
  unsubscribeFromWebPush
} from '../utils/webPush';
import {
  collectHiddenAdminUids,
  isHiddenAdminAccount,
  isHiddenAdminName
} from '../utils/adminVisibility';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { collection, doc, onSnapshot, query, where, orderBy, limit } from 'firebase/firestore';
import {
  RouteView,
  parseAppRoute,
  buildPathForView,
  normalizePathname
} from '../utils/routing';
import { trackAnalyticsEvent } from '../utils/analytics';
import { recordRecentTutorView } from '../utils/recentTutorViews';

export type AppView = RouteView;

interface ToastState {
  id: string;
  text: string;
  type: 'success' | 'info' | 'error';
}

interface AppContextType {
  language: 'en' | 'bn';
  setLanguage: (lang: 'en' | 'bn') => void;
  t: typeof TRANSLATIONS.en;

  currentUser: UserAccount;
  currentRole: UserRole;
  learnerProfile: LearnerProfile | null;
  authPortalChoice: 'learner' | 'tutor';
  setAuthPortalChoice: (portal: 'learner' | 'tutor') => void;
  openLoginForPortal: (portal: 'learner' | 'tutor', mode?: 'login' | 'register') => Promise<void>;

  activeView: AppView;
  setActiveView: (view: AppView) => void;
  directoryTab: 'tutors' | 'tuitions';
  setDirectoryTab: (tab: 'tutors' | 'tuitions') => void;
  districtFilter: string;
  setDistrictFilter: (district: string) => void;
  mobileDetailOpen: boolean;
  setMobileDetailOpen: (open: boolean) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;

  tutors: TutorProfile[];
  tuitionPosts: TuitionPost[];
  tutorOfferPosts: TutorOfferPost[];
  applications: Application[];
  invitations: Invitation[];
  tutorProfileViews: TutorProfileView[];
  verificationQueue: VerificationQueueItem[];
  notifications: NotificationItem[];
  reports: ReportItem[];
  adminUsers: UserAccount[];
  adminLearnerProfiles: LearnerProfile[];
  adminTutorProfiles: TutorProfile[];
  adminTuitionPosts: TuitionPost[];
  adminTutorOfferPosts: TutorOfferPost[];
  inspectedAdminUserId: string | null;
  setInspectedAdminUserId: (uid: string | null) => void;
  openAdminUserProfile: (uid: string) => void;
  marketplaceStats: MarketplaceStats;
  isMarketplaceStatsLoaded: boolean;
  hasMarketplaceStatsDoc: boolean;
  isMarketplaceLoading: boolean;
  browserNotifPermission: BrowserNotifPermission;
  isPushEnabled: boolean;
  isPushBusy: boolean;
  refreshPushStatus: () => Promise<void>;
  requestBrowserNotifications: () => Promise<BrowserNotifPermission>;
  disableBrowserNotifications: () => Promise<void>;

  savedTutorIds: string[];
  toggleSaveTutor: (tutorId: string) => Promise<void>;

  savedTuitionIds: string[];
  toggleSaveTuition: (tuitionId: string) => Promise<void>;

  comparisonTutorIds: string[];
  toggleComparisonTutor: (tutorId: string) => void;
  clearComparison: () => void;

  selectedTutor: TutorProfile | null;
  setSelectedTutor: (tutor: TutorProfile | null) => void;
  viewTutorDetail: (tutor: TutorProfile) => void;

  selectedTuition: TuitionPost | null;
  setSelectedTuition: (tuition: TuitionPost | null) => void;
  viewTuitionDetail: (tuition: TuitionPost) => void;

  editingTuition: TuitionPost | null;
  setEditingTuition: (tuition: TuitionPost | null) => void;
  editingTutorOffer: TutorOfferPost | null;
  setEditingTutorOffer: (offer: TutorOfferPost | null) => void;
  openCreateTuitionModal: () => void;
  openEditTuitionModal: (tuition: TuitionPost) => void;
  openEditTutorOfferModal: (offer: TutorOfferPost) => void;

  isPostTuitionOpen: boolean;
  setIsPostTuitionOpen: (open: boolean) => void;

  isApplyModalOpen: boolean;
  setIsApplyModalOpen: (open: boolean) => void;

  isComparisonModalOpen: boolean;
  setIsComparisonModalOpen: (open: boolean) => void;

  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  authModalMode: 'login' | 'register';
  setAuthModalMode: (mode: 'login' | 'register') => void;
  isTutorSearchOpen: boolean;
  setIsTutorSearchOpen: (open: boolean) => void;
  isUserManualOpen: boolean;
  setIsUserManualOpen: (open: boolean) => void;

  postNewTuition: (post: Omit<TuitionPost, 'id' | 'learnerId' | 'learnerName' | 'postedDate' | 'status' | 'totalApplicants'>) => Promise<void>;
  updateTuitionPost: (postId: string, updates: Partial<TuitionPost>) => Promise<void>;
  updateTuitionPostStatus: (postId: string, status: TuitionPostStatus) => Promise<void>;
  deleteTuitionPost: (postId: string) => Promise<void>;

  postNewTutorOffer: (offer: Omit<TutorOfferPost, 'id' | 'tutorId' | 'tutorName' | 'postedDate' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateTutorOfferPost: (offerId: string, updates: Partial<TutorOfferPost>) => Promise<void>;
  updateTutorOfferPostStatus: (offerId: string, status: TutorOfferPostStatus) => Promise<void>;
  deleteTutorOfferPost: (offerId: string) => Promise<void>;
  transferTuitionPostToTutorOffer: (post: TuitionPost) => Promise<TutorOfferPost | null>;

  submitApplication: (application: Omit<Application, 'id' | 'appliedAt' | 'status'>) => Promise<void>;
  withdrawApplication: (appId: string) => Promise<void>;
  updateApplicationStatus: (appId: string, status: ApplicationStatus, note?: string, closePostOnAccept?: boolean) => Promise<void>;

  sendInvitation: (
    tutor: TutorProfile,
    message: string,
    offerBDT: number,
    classGrade: string,
    subjects: string[],
    tuitionPostId?: string,
    preferredSchedule?: string
  ) => Promise<void>;
  respondToInvitation: (invitationId: string, status: 'accepted' | 'declined') => Promise<void>;

  updateTutorProfile: (tutorId: string, updated: Partial<TutorProfile>) => Promise<void>;
  loadTutorReviews: (tutorId: string) => Promise<Review[]>;
  submitTutorReview: (
    tutorId: string,
    input: { rating: number; comment: string; classGrade: string; subjects: string[]; learnerRole: string }
  ) => Promise<void>;
  deleteTutorReview: (tutorId: string) => Promise<void>;
  saveLearnerProfile: (profile: Partial<LearnerProfile>) => Promise<void>;

  hasAppliedToPost: (postId: string) => boolean;
  getUserApplicationForPost: (postId: string) => Application | undefined;
  canViewTutorWhatsApp: (tutor: TutorProfile) => boolean;
  canViewLearnerWhatsApp: (learnerId: string) => boolean;
  getTutorContactInfo: (tutorId: string) => Promise<TutorPrivateContact | null>;
  getTuitionPrivateContact: (postId: string) => Promise<{ whatsappNumber: string; detailedAddress: string } | null>;

  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  handleNotificationClick: (notif: NotificationItem) => void;

  submitReport: (report: Omit<ReportItem, 'id' | 'submittedAt' | 'status'>) => Promise<void>;
  resolveReport: (id: string) => Promise<void>;

  approveVerification: (id: string) => Promise<void>;
  rejectVerification: (id: string, reason: string) => Promise<void>;
  submitNewVerificationDoc: (tutorId: string, type: 'identity' | 'institution' | 'qualification', docName: string, docUrl?: string) => Promise<void>;

  isFirebaseConnected: boolean;
  isAuthReady: boolean;
  isAuthenticated: boolean;
  firebaseUser: FirebaseUser | null;
  needsTutorProfileSetup: boolean;
  myTutorProfile: TutorProfile | null;
  loginWithGoogleUser: (intendedRole?: 'learner' | 'tutor', learnerSubtype?: 'student' | 'guardian') => Promise<void>;
  logoutUser: () => Promise<void>;
  deleteMyAccount: () => Promise<void>;
  adminDeleteUser: (targetUid: string, displayName?: string) => Promise<void>;
  uploadTutorDoc: (file: File, onProgress?: (info: UploadProgressInfo) => void) => Promise<string>;
  uploadTutorAvatar: (file: File, onProgress?: (info: UploadProgressInfo) => void) => Promise<string>;
  uploadProfileAvatar: (file: File, onProgress?: (info: UploadProgressInfo) => void) => Promise<string>;

  toast: ToastState | null;
  showToast: (text: string, type?: 'success' | 'info' | 'error') => void;
}

const GUEST_USER: UserAccount = {
  id: '',
  name: 'Guest',
  email: '',
  phone: '',
  whatsappNumber: '',
  facebookUrl: '',
  role: 'learner',
  availableRoles: [],
  learnerSubtype: 'guardian',
  avatar: DEFAULT_PLACEHOLDER_AVATAR,
  division: 'Dhaka',
  district: 'Dhaka',
  upazila: '',
  area: '',
  phoneVisibility: false
};

const createBlankTutorProfile = (uid: string, user: UserAccount): TutorProfile => ({
  id: uid,
  uid,
  name: user.name || 'Tutor',
  gender: 'Male',
  avatar: user.avatar || DEFAULT_PLACEHOLDER_AVATAR,
  profilePhotoURL: user.avatar || DEFAULT_PLACEHOLDER_AVATAR,
  headline: '',
  bio: '',
  university: user.university || '',
  degree: '',
  department: user.department || '',
  academicYear: user.academicYear || '',
  semester: '',
  passingYear: '',
  gpa: '',
  schoolName: '',
  collegeName: '',
  sscGpa: '',
  hscGpa: '',
  achievements: [],
  experienceSummary: '',
  division: user.division || 'Dhaka',
  district: user.district || 'Dhaka',
  upazila: user.upazila || '',
  preferredAreas: user.area ? [user.area] : [],
  mediums: ['Bangla Medium'],
  classes: [],
  subjects: [],
  tuitionTypes: ['Home Tuition'],
  expectedSalaryMin: 5000,
  expectedSalaryMax: 10000,
  daysPerWeek: [3],
  experienceYears: 0,
  verification: {
    identity: { status: 'unverified' },
    institution: { status: 'unverified' },
    qualification: { status: 'unverified' }
  },
  badges: [],
  rating: 0,
  reviewCount: 0,
  completedTuitionsCount: 0,
  isFeatured: false,
  phone: user.phone || '',
  whatsappNumber: user.whatsappNumber || user.phone || '',
  normalizedWhatsappNumber: '',
  whatsappConsent: true,
  whatsappPublic: true,
  facebookUrl: user.facebookUrl || '',
  profileVisibility: 'public',
  contactVisibility: 'authenticated',
  isPublished: false,
  email: user.email || '',
  availability: 'Available Now',
  teachingStyleSummary: '',
  profileCompletion: 20,
  reviews: []
});

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguage] = useState<'en' | 'bn'>('en');
  const [currentUser, setCurrentUser] = useState<UserAccount>(GUEST_USER);
  const [currentRole, setCurrentRole] = useState<UserRole>('learner');
  const [learnerProfile, setLearnerProfile] = useState<LearnerProfile | null>(null);
  const initialParsedRoute = useMemo(
    () =>
      typeof window !== 'undefined'
        ? parseAppRoute(window.location.pathname)
        : { view: 'landing' as AppView, directoryTab: 'tutors' as const },
    []
  );
  const [activeView, setActiveViewState] = useState<AppView>(initialParsedRoute.view);
  const [pendingRouteTutorId, setPendingRouteTutorId] = useState<string | null>(
    initialParsedRoute.tutorId || null
  );
  const [pendingRouteTuitionId, setPendingRouteTuitionId] = useState<string | null>(
    initialParsedRoute.tuitionId || null
  );
  const isPoppingHistoryRef = useRef(false);
  const preAuthViewRef = useRef<AppView>('landing');
  const setActiveView = useCallback((viewOrUpdater: React.SetStateAction<AppView>) => {
    setActiveViewState(prev => {
      const next = typeof viewOrUpdater === 'function' ? viewOrUpdater(prev) : viewOrUpdater;
      if (
        next === 'login' &&
        prev !== 'login' &&
        prev !== 'dashboard' &&
        prev !== 'admin' &&
        prev !== 'tutor-onboarding' &&
        prev !== 'not-found'
      ) {
        preAuthViewRef.current = prev;
      }
      if (next === 'tutors') setDirectoryTab('tutors');
      if (next === 'tuitions') setDirectoryTab('tuitions');
      if (next !== 'tutor-detail') setPendingRouteTutorId(null);
      if (next !== 'tuition-detail') setPendingRouteTuitionId(null);
      return next;
    });
  }, []);

  const [tutors, setTutors] = useState<TutorProfile[]>([]);
  const [tuitionPosts, setTuitionPosts] = useState<TuitionPost[]>([]);
  const [tutorOfferPosts, setTutorOfferPosts] = useState<TutorOfferPost[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [tutorProfileViews, setTutorProfileViews] = useState<TutorProfileView[]>([]);
  const [verificationQueue, setVerificationQueue] = useState<VerificationQueueItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserAccount[]>([]);
  const [adminLearnerProfiles, setAdminLearnerProfiles] = useState<LearnerProfile[]>([]);
  const [adminTutorProfiles, setAdminTutorProfiles] = useState<TutorProfile[]>([]);
  const [adminTuitionPosts, setAdminTuitionPosts] = useState<TuitionPost[]>([]);
  const [adminTutorOfferPosts, setAdminTutorOfferPosts] = useState<TutorOfferPost[]>([]);
  const [inspectedAdminUserId, setInspectedAdminUserId] = useState<string | null>(null);
  const [isMarketplaceLoading, setIsMarketplaceLoading] = useState(true);
  const [browserNotifPermission, setBrowserNotifPermission] = useState<BrowserNotifPermission>(() =>
    getBrowserNotificationPermission()
  );
  const [isPushEnabled, setIsPushEnabled] = useState(false);
  const [isPushBusy, setIsPushBusy] = useState(false);

  const [savedTutorIds, setSavedTutorIds] = useState<string[]>([]);
  const [savedTuitionIds, setSavedTuitionIds] = useState<string[]>([]);
  const [comparisonTutorIds, setComparisonTutorIds] = useState<string[]>([]);

  const [selectedTutor, setSelectedTutor] = useState<TutorProfile | null>(null);
  const [selectedTuition, setSelectedTuition] = useState<TuitionPost | null>(null);
  const [editingTuition, setEditingTuition] = useState<TuitionPost | null>(null);
  const [editingTutorOffer, setEditingTutorOffer] = useState<TutorOfferPost | null>(null);

  const [isPostTuitionOpen, setIsPostTuitionOpen] = useState(false);
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [isComparisonModalOpen, setIsComparisonModalOpen] = useState(false);
  const [isAuthModalOpen] = useState(false);
  const setIsAuthModalOpen = useCallback((open: boolean) => {
    if (open) {
      setActiveView('login');
    } else {
      setActiveViewState(prev => (prev === 'login' ? preAuthViewRef.current : prev));
    }
  }, [setActiveView]);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('register');
  const [authPortalChoice, setAuthPortalChoice] = useState<'learner' | 'tutor'>('learner');
  const [directoryTab, setDirectoryTab] = useState<'tutors' | 'tuitions'>(
    initialParsedRoute.directoryTab
  );
  const [districtFilter, setDistrictFilter] = useState(
    initialParsedRoute.locationDistrict || 'All'
  );
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [marketplaceStats, setMarketplaceStats] = useState<MarketplaceStats>({
    tutorCount: 0,
    guardianCount: 0,
    studentCount: 0
  });
  const [isMarketplaceStatsLoaded, setIsMarketplaceStatsLoaded] = useState(false);
  const [hasMarketplaceStatsDoc, setHasMarketplaceStatsDoc] = useState(false);
  const isTutorSearchOpen = activeView === 'search';
  const setIsTutorSearchOpen = useCallback((open: boolean) => {
    if (open) {
      setActiveView('search');
    } else {
      setActiveViewState(prev => (prev === 'search' ? 'tutors' : prev));
    }
  }, [setActiveView]);
  const isUserManualOpen = activeView === 'user-manual';
  const setIsUserManualOpen = useCallback((open: boolean) => {
    if (open) {
      setActiveView('user-manual');
    } else {
      setActiveViewState(prev => (prev === 'user-manual' ? 'landing' : prev));
    }
  }, [setActiveView]);

  const [toast, setToast] = useState<ToastState | null>(null);
  const [isFirebaseConnected, setIsFirebaseConnected] = useState(false);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const myPrivateContactRef = useRef<TutorPrivateContact | null>(null);
  const reviewsCacheRef = useRef<Record<string, Review[]>>({});
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const notifInitializedRef = useRef<boolean>(false);

  const t = TRANSLATIONS[language];
  const isAuthenticated = Boolean(firebaseUser);

  const showToast = useCallback((text: string, type: 'success' | 'info' | 'error' = 'info') => {
    const id = Math.random().toString(36).substring(7);
    setToast({ id, text, type });
    setTimeout(() => {
      setToast(current => (current?.id === id ? null : current));
    }, 4500);
  }, []);

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const handleNotificationClickRef = useRef<(notif: NotificationItem) => void>(() => {});
  const isPushEnabledRef = useRef(false);
  isPushEnabledRef.current = isPushEnabled;
  const firebaseUserRef = useRef<FirebaseUser | null>(null);
  firebaseUserRef.current = firebaseUser;

  const refreshPushStatus = useCallback(async () => {
    try {
      const status = await getWebPushStatus(firebaseUserRef.current?.uid);
      setBrowserNotifPermission(status.permission);
      setIsPushEnabled(status.isSubscribed);
    } catch {
      setBrowserNotifPermission(getBrowserNotificationPermission());
    }
  }, []);

  useEffect(() => {
    void refreshPushStatus();
  }, [firebaseUser?.uid, refreshPushStatus]);

  const requestBrowserNotifications = useCallback(async (): Promise<BrowserNotifPermission> => {
    const uid = firebaseUserRef.current?.uid;
    if (!uid) {
      showToastRef.current('Please sign in with Google to turn on notifications.', 'info');
      return getBrowserNotificationPermission();
    }
    setIsPushBusy(true);
    try {
      const res = await subscribeToWebPush(uid);
      const nextPerm = res.permission ?? getBrowserNotificationPermission();
      setBrowserNotifPermission(nextPerm);
      setIsPushEnabled(res.ok);
      showToastRef.current(res.message, res.ok ? 'success' : nextPerm === 'denied' ? 'error' : 'info');
      return nextPerm;
    } finally {
      setIsPushBusy(false);
    }
  }, []);

  const disableBrowserNotifications = useCallback(async (): Promise<void> => {
    const uid = firebaseUserRef.current?.uid || '';
    setIsPushBusy(true);
    try {
      const res = await unsubscribeFromWebPush(uid);
      setIsPushEnabled(false);
      setBrowserNotifPermission(getBrowserNotificationPermission());
      showToastRef.current(res.message, 'info');
    } finally {
      setIsPushBusy(false);
    }
  }, []);

  // Boot connection & persistent Google Auth state sync
  useEffect(() => {
    testConnection().then(connected => {
      setIsFirebaseConnected(connected);
    });

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        const [isUserAdmin, remoteAccount, remoteLearner, remoteTutor, remotePrivateContact] = await Promise.all([
          isAdminUserInFirestore(user.uid, user.email, user.emailVerified),
          fetchUserAccountFromFirestore(user.uid),
          fetchLearnerProfileFromFirestore(user.uid),
          fetchTutorProfileById(user.uid),
          fetchTutorContactDetails(user.uid)
        ]);
        myPrivateContactRef.current = remotePrivateContact;
        if (remoteLearner) setLearnerProfile(remoteLearner);

        let storedPortalRole: 'learner' | 'tutor' | null = null;
        try {
          const raw = localStorage.getItem(`felow_portal_role_${user.uid}`);
          if (raw === 'learner' || raw === 'tutor') storedPortalRole = raw;
        } catch {
          // ignore storage access issues
        }

        const resolvedRole: UserRole = isUserAdmin
          ? 'admin'
          : storedPortalRole || (remoteAccount?.role === 'tutor' ? 'tutor' : 'learner');

        let ensuredTutor = isUserAdmin ? null : remoteTutor;
        const shouldHaveTutorDoc =
          !isUserAdmin &&
          (resolvedRole === 'tutor' ||
            remoteAccount?.role === 'tutor' ||
            Boolean(remoteAccount?.availableRoles?.includes('tutor')));

        if (
          shouldHaveTutorDoc &&
          (!ensuredTutor ||
            (ensuredTutor.profileVisibility !== 'public' &&
              ensuredTutor.profileVisibility !== 'hidden'))
        ) {
          try {
            ensuredTutor = await ensureTutorProfileRegisteredInFirestore(user.uid, {
              name: remoteAccount?.name || user.displayName || 'Tutor',
              photoURL: remoteAccount?.avatar || user.photoURL || undefined,
              division: remoteAccount?.division || 'Dhaka',
              district: remoteAccount?.district || 'Dhaka',
              area: remoteAccount?.area || 'Dhanmondi'
            });
          } catch (ensureErr) {
            console.warn('Could not auto-register tutor profile on auth restore:', ensureErr);
          }
        }

        if (ensuredTutor && !isHiddenAdminAccount(ensuredTutor)) {
          const enrichedTutor: TutorProfile = {
            ...ensuredTutor,
            whatsappNumber: remotePrivateContact?.whatsappNumber || ensuredTutor.whatsappNumber || '',
            normalizedWhatsappNumber:
              remotePrivateContact?.normalizedWhatsappNumber || ensuredTutor.normalizedWhatsappNumber || '',
            facebookUrl: remotePrivateContact?.facebookUrl || ensuredTutor.facebookUrl || '',
            whatsappConsent: remotePrivateContact?.whatsappConsent ?? ensuredTutor.whatsappConsent ?? false,
            contactVisibility: remotePrivateContact?.contactVisibility || ensuredTutor.contactVisibility || 'authenticated'
          };
          setTutors(prev => {
            const exists = prev.some(t => t.id === enrichedTutor.id || t.uid === user.uid);
            if (exists) {
              return prev.map(t => (t.id === enrichedTutor.id || t.uid === user.uid ? enrichedTutor : t));
            }
            return [enrichedTutor, ...prev];
          });
        }

        setCurrentUser(prev => ({
          ...prev,
          id: user.uid,
          name: remoteAccount?.name || user.displayName || 'FeLoW WebStaR User',
          email: user.email || remoteAccount?.email || '',
          phone: remotePrivateContact?.whatsappNumber || remoteAccount?.phone || user.phoneNumber || '',
          whatsappNumber:
            remotePrivateContact?.whatsappNumber || remoteAccount?.whatsappNumber || remoteAccount?.phone || user.phoneNumber || '',
          facebookUrl: remotePrivateContact?.facebookUrl || remoteAccount?.facebookUrl || '',
          avatar: remoteAccount?.avatar || user.photoURL || DEFAULT_PLACEHOLDER_AVATAR,
          division: remoteAccount?.division || 'Dhaka',
          district: remoteAccount?.district || 'Dhaka',
          upazila: remoteAccount?.upazila || '',
          area: remoteAccount?.area || 'Dhanmondi',
          learnerSubtype: remoteAccount?.learnerSubtype || 'guardian',
          phoneVisibility: remoteAccount?.phoneVisibility ?? false,
          availableRoles: isUserAdmin
            ? ['admin', 'learner', 'tutor']
            : remoteAccount?.availableRoles || [resolvedRole],
          tutorProfileId: user.uid,
          role: resolvedRole
        }));
        setCurrentRole(resolvedRole);

        if (user.emailVerified && !isUserAdmin) {
          const markTutor =
            resolvedRole === 'tutor' ||
            remoteAccount?.role === 'tutor' ||
            Boolean(ensuredTutor);
          const subtype: 'student' | 'guardian' | undefined = !markTutor
            ? (remoteLearner?.learnerType === 'student' || remoteLearner?.learnerType === 'guardian'
                ? remoteLearner.learnerType
                : remoteAccount?.learnerSubtype === 'student'
                  ? 'student'
                  : 'guardian')
            : undefined;
          void syncMarketplaceUserRoleInFirestore(
            user.uid,
            markTutor ? { markTutor: true } : { learnerSubtype: subtype }
          );
        }

        // Enforce mandatory Tutor Profile Setup Wizard before allowing Tutor Dashboard
        if (!isUserAdmin && resolvedRole === 'tutor' && (!ensuredTutor || !ensuredTutor.isPublished)) {
          setActiveView(prevView => (prevView === 'dashboard' || prevView === 'login' ? 'tutor-onboarding' : prevView));
        }
      } else {
        myPrivateContactRef.current = null;
        setLearnerProfile(null);
        setCurrentUser(GUEST_USER);
        setCurrentRole('learner');
        setApplications([]);
        setInvitations([]);
        setTutorProfileViews([]);
        setVerificationQueue([]);
        setNotifications([]);
        setReports([]);
        setSavedTutorIds([]);
        setSavedTuitionIds([]);
        setAdminUsers([]);
        setAdminLearnerProfiles([]);
        setAdminTutorProfiles([]);
        setAdminTuitionPosts([]);
        setAdminTutorOfferPosts([]);
        setInspectedAdminUserId(null);
      }
      setIsAuthReady(true);
    });

    return () => unsubscribeAuth();
  }, []);

  // Sync browser URL with activeView and handle Back/Forward navigation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (activeView === 'not-found') {
      isPoppingHistoryRef.current = false;
      return;
    }
    const targetPath = buildPathForView(activeView, {
      tutorId: selectedTutor?.id || pendingRouteTutorId,
      tuitionId: selectedTuition?.id || pendingRouteTuitionId,
      districtFilter
    });
    const currentPath = normalizePathname(window.location.pathname);
    if (isPoppingHistoryRef.current) {
      isPoppingHistoryRef.current = false;
    } else if (currentPath !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  }, [activeView, districtFilter, selectedTutor?.id, selectedTuition?.id, pendingRouteTutorId, pendingRouteTuitionId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      isPoppingHistoryRef.current = true;
      const parsed = parseAppRoute(window.location.pathname);
      setDirectoryTab(parsed.directoryTab);
      setDistrictFilter(parsed.locationDistrict || 'All');
      setPendingRouteTutorId(parsed.tutorId || null);
      setPendingRouteTuitionId(parsed.tuitionId || null);
      if (parsed.tutorId) {
        const match = tutors.find(t => t.id === parsed.tutorId || t.uid === parsed.tutorId) || null;
        setSelectedTutor(match);
      }
      if (parsed.tuitionId) {
        const match = tuitionPosts.find(p => p.id === parsed.tuitionId) || null;
        setSelectedTuition(match);
      }
      setActiveViewState(parsed.view);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [tutors, tuitionPosts]);

  // Resolve deep-linked /tutors/:id and /tuitions/:id from loaded state or Firestore
  useEffect(() => {
    if (activeView !== 'tutor-detail' || !pendingRouteTutorId) return;
    const existing =
      tutors.find(t => t.id === pendingRouteTutorId || t.uid === pendingRouteTutorId) ||
      adminTutorProfiles.find(t => t.id === pendingRouteTutorId || t.uid === pendingRouteTutorId);
    if (existing) {
      if (selectedTutor?.id !== existing.id) {
        setSelectedTutor(existing);
      }
      return;
    }
    let cancelled = false;
    fetchTutorProfileById(pendingRouteTutorId).then(remoteTutor => {
      if (cancelled || !remoteTutor) return;
      setTutors(prev =>
        prev.some(t => t.id === remoteTutor.id) ? prev : [remoteTutor, ...prev]
      );
      setSelectedTutor(remoteTutor);
    });
    return () => {
      cancelled = true;
    };
  }, [activeView, pendingRouteTutorId, tutors, adminTutorProfiles, selectedTutor?.id]);

  useEffect(() => {
    if (activeView !== 'tuition-detail' || !pendingRouteTuitionId) return;
    const existing = tuitionPosts.find(p => p.id === pendingRouteTuitionId);
    if (existing) {
      if (selectedTuition?.id !== existing.id) {
        setSelectedTuition(existing);
      }
      return;
    }
    let cancelled = false;
    fetchTuitionPostById(pendingRouteTuitionId).then(remotePost => {
      if (cancelled || !remotePost) return;
      setTuitionPosts(prev =>
        prev.some(p => p.id === remotePost.id) ? prev : [remotePost, ...prev]
      );
      setSelectedTuition(remotePost);
    });
    return () => {
      cancelled = true;
    };
  }, [activeView, pendingRouteTuitionId, tuitionPosts, selectedTuition?.id]);

  // Route guard for protected & admin-only views
  useEffect(() => {
    if (!isAuthReady) return;
    if (!isAuthenticated && (activeView === 'dashboard' || activeView === 'admin' || activeView === 'tutor-onboarding')) {
      setActiveView('login');
      showToast('Please sign in with Google to access your account dashboard.', 'info');
      return;
    }
    if (isAuthenticated && activeView === 'admin' && currentRole !== 'admin') {
      setActiveView('dashboard');
      showToast('Admin authorization required.', 'error');
    }
  }, [isAuthReady, isAuthenticated, activeView, currentRole, showToast]);

  // Initial public catalog fetch (runs once on mount so auth changes never blank/re-jump the list)
  useEffect(() => {
    let isMounted = true;
    setIsMarketplaceLoading(true);
    Promise.all([
      fetchTutorProfilesPage(1000),
      fetchPublicTuitionPostsPage(500),
      fetchPublicTutorOfferPostsPage(300)
    ])
      .then(([tutorPage, remotePosts, remoteOffers]) => {
        if (!isMounted) return;
        const activeUid = firebaseUserRef.current?.uid;
        setTutors(prev => {
          const existingMap = new Map(prev.map(t => [t.id, t]));
          const mergedMap = new Map<string, TutorProfile>();

          tutorPage.items
            .filter(rt => !isHiddenAdminAccount(rt))
            .forEach(rt => {
              const existingMine =
                activeUid && (rt.id === activeUid || rt.uid === activeUid)
                  ? existingMap.get(rt.id)
                  : undefined;
              if (existingMine) {
                mergedMap.set(rt.id, {
                  ...rt,
                  whatsappNumber:
                    existingMine.whatsappNumber || myPrivateContactRef.current?.whatsappNumber || '',
                  normalizedWhatsappNumber:
                    existingMine.normalizedWhatsappNumber ||
                    myPrivateContactRef.current?.normalizedWhatsappNumber ||
                    '',
                  facebookUrl:
                    existingMine.facebookUrl || myPrivateContactRef.current?.facebookUrl || ''
                });
              } else {
                mergedMap.set(rt.id, rt);
              }
            });

          // Preserve any tutors already streamed in by authenticated real-time listeners
          prev.forEach(t => {
            if (!isHiddenAdminAccount(t) && !mergedMap.has(t.id)) {
              mergedMap.set(t.id, t);
            }
          });

          return Array.from(mergedMap.values()).sort((a, b) => {
            const pubDiff = Number(b.isPublished !== false) - Number(a.isPublished !== false);
            if (pubDiff !== 0) return pubDiff;
            const verDiff = Number(isTutorVerified(b)) - Number(isTutorVerified(a));
            if (verDiff !== 0) return verDiff;
            const rDiff = (b.rating || 0) - (a.rating || 0);
            if (rDiff !== 0) return rDiff;
            const tb = Date.parse(b.updatedAt || b.createdAt || '') || 0;
            const ta = Date.parse(a.updatedAt || a.createdAt || '') || 0;
            if (tb !== ta) return tb - ta;
            return a.id.localeCompare(b.id);
          });
        });

        setTuitionPosts(prev => {
          const remoteIds = new Set(remotePosts.map(p => p.id));
          const myExtraPosts = activeUid
            ? prev.filter(p => p.learnerId === activeUid && !remoteIds.has(p.id))
            : [];
          return [...myExtraPosts, ...remotePosts];
        });

        setTutorOfferPosts(prev => {
          const remoteIds = new Set(remoteOffers.map(o => o.id));
          const myExtraOffers = activeUid
            ? prev.filter(o => o.tutorId === activeUid && !remoteIds.has(o.id))
            : [];
          return [...myExtraOffers, ...remoteOffers];
        });
      })
      .finally(() => {
        if (isMounted) setIsMarketplaceLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // Live public marketplace audience counters (Tutors, Guardians, Students)
  useEffect(() => {
    const statsRef = doc(db, 'publicStats', 'marketplace');
    const unsubStats = onSnapshot(
      statsRef,
      (snap) => {
        setIsMarketplaceStatsLoaded(true);
        if (!snap.exists()) {
          setHasMarketplaceStatsDoc(false);
          setMarketplaceStats({ tutorCount: 0, guardianCount: 0, studentCount: 0 });
          return;
        }
        const d = snap.data() || {};
        setHasMarketplaceStatsDoc(true);
        setMarketplaceStats({
          tutorCount: Math.max(0, Number(d.tutorCount) || 0),
          guardianCount: Math.max(0, Number(d.guardianCount) || 0),
          studentCount: Math.max(0, Number(d.studentCount) || 0),
          updatedAt: toIsoDateString(d.updatedAt)
        });
      },
      (err) => {
        setIsMarketplaceStatsLoaded(true);
        console.warn('publicStats listener fallback:', err);
      }
    );
    return () => unsubStats();
  }, []);

  // Real-time Listeners for Authenticated Firebase User
  useEffect(() => {
    if (!firebaseUser) {
      return;
    }

    const uid = firebaseUser.uid;
    let cancelled = false;
    const unsubs: Array<() => void> = [];

    const enrichTutorRecord = (mapped: TutorProfile): TutorProfile => {
      const cachedReviews = reviewsCacheRef.current[mapped.id];
      const withCachedReviews = cachedReviews ? { ...mapped, reviews: cachedReviews } : mapped;
      if (withCachedReviews.id === uid || withCachedReviews.uid === uid) {
        const priv = myPrivateContactRef.current;
        if (priv) {
          return {
            ...withCachedReviews,
            whatsappNumber: priv.whatsappNumber || '',
            normalizedWhatsappNumber: priv.normalizedWhatsappNumber || '',
            facebookUrl: priv.facebookUrl || '',
            whatsappConsent: priv.whatsappConsent,
            contactVisibility: priv.contactVisibility
          };
        }
      }
      return withCachedReviews;
    };

    const publicVisibilityMap = new Map<string, TutorProfile>();
    const publishedTutorsMap = new Map<string, TutorProfile>();
    let myOwnTutor: TutorProfile | null = null;
    let tutorSyncTimer: number | null = null;

    const getTutorFingerprint = (t: TutorProfile): string =>
      [
        t.id,
        t.name,
        t.avatar,
        t.profilePhotoURL,
        t.university,
        t.department,
        t.district,
        t.isPublished ? '1' : '0',
        t.profileVisibility,
        isTutorVerified(t) ? '1' : '0',
        t.rating,
        t.reviewCount,
        t.expectedSalaryMin,
        t.expectedSalaryMax,
        t.subjects.join(','),
        t.updatedAt || t.createdAt || '',
        t.whatsappNumber || '',
        t.facebookUrl || ''
      ].join('|');

    const flushTutorsState = () => {
      if (cancelled) return;
      const merged = new Map<string, TutorProfile>();
      publicVisibilityMap.forEach((v, k) => {
        if (!isHiddenAdminAccount(v)) merged.set(k, v);
      });
      publishedTutorsMap.forEach((v, k) => {
        if (!isHiddenAdminAccount(v)) merged.set(k, v);
      });
      if (myOwnTutor && !isHiddenAdminAccount(myOwnTutor)) {
        merged.set(myOwnTutor.id, myOwnTutor);
      }

      const sorted = Array.from(merged.values()).sort((a, b) => {
        const pubDiff = Number(b.isPublished !== false) - Number(a.isPublished !== false);
        if (pubDiff !== 0) return pubDiff;
        const verDiff = Number(isTutorVerified(b)) - Number(isTutorVerified(a));
        if (verDiff !== 0) return verDiff;
        const rDiff = (b.rating || 0) - (a.rating || 0);
        if (rDiff !== 0) return rDiff;
        const tb = Date.parse(b.updatedAt || b.createdAt || '') || 0;
        const ta = Date.parse(a.updatedAt || a.createdAt || '') || 0;
        if (tb !== ta) return tb - ta;
        return a.id.localeCompare(b.id);
      });

      setTutors(prev => {
        const prevMap = new Map(prev.map(item => [item.id, item]));
        let identical = prev.length === sorted.length;
        const stabilized = sorted.map((nextItem, idx) => {
          const prevItem = prevMap.get(nextItem.id);
          if (prevItem && getTutorFingerprint(prevItem) === getTutorFingerprint(nextItem)) {
            if (identical && prev[idx]?.id !== nextItem.id) identical = false;
            return prevItem;
          }
          identical = false;
          return nextItem;
        });
        return identical ? prev : stabilized;
      });
    };

    const syncTutorsState = () => {
      if (cancelled) return;
      if (tutorSyncTimer !== null) {
        window.clearTimeout(tutorSyncTimer);
      }
      tutorSyncTimer = window.setTimeout(() => {
        tutorSyncTimer = null;
        flushTutorsState();
      }, 60);
    };

    unsubs.push(() => {
      if (tutorSyncTimer !== null) {
        window.clearTimeout(tutorSyncTimer);
        tutorSyncTimer = null;
      }
    });

    fetchTutorContactDetails(uid)
      .then((priv) => {
        if (cancelled || !priv) return;
        myPrivateContactRef.current = priv;
        let changed = false;
        if (myOwnTutor) {
          myOwnTutor = enrichTutorRecord(myOwnTutor);
          changed = true;
        }
        const publicMine = publicVisibilityMap.get(uid) || publishedTutorsMap.get(uid);
        if (publicMine) {
          const enriched = enrichTutorRecord(publicMine);
          if (publicVisibilityMap.has(uid)) publicVisibilityMap.set(uid, enriched);
          if (publishedTutorsMap.has(uid)) publishedTutorsMap.set(uid, enriched);
          changed = true;
        }
        if (changed) syncTutorsState();
      })
      .catch(() => undefined);

    unsubs.push(
      onSnapshot(
        query(collection(db, 'tutorProfiles'), where('profileVisibility', '==', 'public'), limit(1000)),
        (snapshot) => {
          publicVisibilityMap.clear();
          snapshot.docs.forEach(docSnap => {
            const mapped = enrichTutorRecord(mapTutorProfileDoc(docSnap));
            if (mapped.profileVisibility !== 'hidden' && !isHiddenAdminAccount(mapped)) {
              publicVisibilityMap.set(mapped.id, mapped);
            }
          });
          syncTutorsState();
        },
        (err) => {
          console.warn('tutorProfiles publicVisibility listener fallback:', err);
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'tutorProfiles'), where('isPublished', '==', true), limit(1000)),
        (snapshot) => {
          publishedTutorsMap.clear();
          snapshot.docs.forEach(docSnap => {
            const mapped = enrichTutorRecord(mapTutorProfileDoc(docSnap));
            if (mapped.profileVisibility !== 'hidden' && !isHiddenAdminAccount(mapped)) {
              publishedTutorsMap.set(mapped.id, mapped);
            }
          });
          syncTutorsState();
        },
        (err) => {
          console.warn('tutorProfiles isPublished listener fallback:', err);
        }
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'tutorProfiles', uid),
        (docSnap) => {
          const mapped = docSnap.exists() ? enrichTutorRecord(mapTutorProfileDoc(docSnap)) : null;
          myOwnTutor = mapped && !isHiddenAdminAccount(mapped) ? mapped : null;
          syncTutorsState();
        },
        (err) => {
          console.warn('own tutorProfile listener fallback:', err);
        }
      )
    );

    const openPostsMap = new Map<string, TuitionPost>();
    const myPostsMap = new Map<string, TuitionPost>();
    const syncTuitionPostsState = () => {
      const merged = new Map<string, TuitionPost>();
      openPostsMap.forEach((v, k) => merged.set(k, v));
      myPostsMap.forEach((v, k) => merged.set(k, v));
      const sorted = Array.from(merged.values()).sort((a, b) => {
        const tb = Date.parse(b.createdAt || b.postedDate || '') || 0;
        const ta = Date.parse(a.createdAt || a.postedDate || '') || 0;
        return tb - ta;
      });
      setTuitionPosts(sorted);
    };

    unsubs.push(
      onSnapshot(
        query(collection(db, 'tuitionPosts'), where('status', '==', 'open'), limit(500)),
        (snapshot) => {
          openPostsMap.clear();
          snapshot.docs.forEach(d => {
            const post = mapTuitionPostDoc(d);
            openPostsMap.set(post.id, post);
          });
          syncTuitionPostsState();
        },
        (err) => {
          console.warn('tuitionPosts listener fallback:', err);
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'tuitionPosts'), where('learnerId', '==', uid), limit(200)),
        (snapshot) => {
          myPostsMap.clear();
          snapshot.docs.forEach(d => {
            const post = mapTuitionPostDoc(d);
            myPostsMap.set(post.id, post);
          });
          syncTuitionPostsState();
        },
        (err) => {
          console.warn('my tuitionPosts listener fallback:', err);
        }
      )
    );

    const openOffersMap = new Map<string, TutorOfferPost>();
    const myOffersMap = new Map<string, TutorOfferPost>();
    const syncTutorOffersState = () => {
      const merged = new Map<string, TutorOfferPost>();
      openOffersMap.forEach((v, k) => {
        if (!isHiddenAdminName(v.tutorName)) merged.set(k, v);
      });
      myOffersMap.forEach((v, k) => {
        if (!isHiddenAdminName(v.tutorName)) merged.set(k, v);
      });
      const sorted = Array.from(merged.values()).sort((a, b) => {
        const tb = Date.parse(b.createdAt || b.postedDate || '') || 0;
        const ta = Date.parse(a.createdAt || a.postedDate || '') || 0;
        return tb - ta;
      });
      setTutorOfferPosts(sorted);
    };

    unsubs.push(
      onSnapshot(
        query(collection(db, 'tutorOfferPosts'), where('status', '==', 'open'), limit(300)),
        (snapshot) => {
          openOffersMap.clear();
          snapshot.docs.forEach(d => {
            const offer = mapTutorOfferPostDoc(d);
            openOffersMap.set(offer.id, offer);
          });
          syncTutorOffersState();
        },
        (err) => {
          console.warn('tutorOfferPosts listener fallback:', err);
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'tutorOfferPosts'), where('tutorId', '==', uid), limit(100)),
        (snapshot) => {
          myOffersMap.clear();
          snapshot.docs.forEach(d => {
            const offer = mapTutorOfferPostDoc(d);
            myOffersMap.set(offer.id, offer);
          });
          syncTutorOffersState();
        },
        (err) => {
          console.warn('my tutorOfferPosts listener fallback:', err);
        }
      )
    );

    const mapAppDoc = (docSnap: any): Application => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        tuitionPostId: d.tuitionPostId || '',
        tuitionTitle: d.tuitionTitle || '',
        learnerId: d.learnerId || '',
        learnerName: d.learnerName || '',
        tutorId: d.tutorId || '',
        tutorName: d.tutorName || '',
        tutorAvatar: d.tutorAvatar || '',
        tutorUniversity: d.tutorUniversity || '',
        tutorDepartment: d.tutorDepartment || '',
        tutorAcademicYear: d.tutorAcademicYear || '',
        tutorRating: Number(d.tutorRating) || 0,
        tutorExperienceYears: Number(d.tutorExperienceYears) || 0,
        tutorWhatsApp: d.tutorWhatsApp || '',
        tutorFacebookUrl: d.tutorFacebookUrl || '',
        guardianWhatsApp: d.guardianWhatsApp || '',
        proposedSalaryBDT: Number(d.proposedSalaryBDT) || 0,
        introduction: d.introduction || '',
        coverLetter: d.coverLetter || '',
        experienceSummary: d.experienceSummary || '',
        suitabilityReason: d.suitabilityReason || '',
        availableSchedule: d.availableSchedule || '',
        additionalQualifications: d.additionalQualifications || '',
        appliedAt: d.appliedAt || toIsoDateString(d.createdAt, '').split('T')[0],
        updatedAt: toIsoDateString(d.updatedAt),
        status: d.status || 'pending',
        demoDate: d.demoDate,
        feedbackNote: d.feedbackNote
      };
    };

    const tutorAppsMap = new Map<string, Application>();
    const learnerAppsMap = new Map<string, Application>();
    const syncMergedApps = () => {
      const merged = new Map<string, Application>();
      tutorAppsMap.forEach((v, k) => merged.set(k, v));
      learnerAppsMap.forEach((v, k) => merged.set(k, v));
      setApplications(Array.from(merged.values()));
    };

    const mapNotifDoc = (docSnap: any): NotificationItem => {
      const data = docSnap.data() || {};
      const createdAt = toIsoDateString(data.createdAt);
      return {
        id: docSnap.id,
        userId: data.userId,
        title: data.title || 'Notification',
        message: data.message || '',
        time: formatRelativeTime(createdAt, data.time || 'Recently'),
        read: Boolean(data.read),
        type: data.type || 'system',
        actionView: data.actionView,
        targetId: data.targetId,
        createdAt
      };
    };

    seenNotifIdsRef.current = new Set();
    notifInitializedRef.current = false;
    const personalNotifsMap = new Map<string, NotificationItem>();
    const adminNotifsMap = new Map<string, NotificationItem>();
    let personalReady = false;
    let adminReady = false;

    const syncMergedNotifications = (expectAdmin: boolean) => {
      const mergedMap = new Map<string, NotificationItem>();
      personalNotifsMap.forEach((v, k) => mergedMap.set(k, v));
      if (expectAdmin) {
        adminNotifsMap.forEach((v, k) => mergedMap.set(k, v));
      }
      const sorted = Array.from(mergedMap.values()).sort((a, b) => {
        const tb = Date.parse(b.createdAt || '') || 0;
        const ta = Date.parse(a.createdAt || '') || 0;
        return tb - ta;
      });
      setNotifications(sorted);

      if (!personalReady || (expectAdmin && !adminReady)) {
        return;
      }

      if (!notifInitializedRef.current) {
        sorted.forEach(n => seenNotifIdsRef.current.add(n.id));
        notifInitializedRef.current = true;
        return;
      }

      const newlyArrived = sorted.filter(n => !n.read && !seenNotifIdsRef.current.has(n.id));
      sorted.forEach(n => seenNotifIdsRef.current.add(n.id));

      newlyArrived.slice(0, 3).forEach(n => {
        showToastRef.current(`${n.title} — ${n.message}`, 'info');
        if (isPushEnabledRef.current) {
          void showBrowserNotification(n.title, n.message, {
            tag: `felow-${n.id}`,
            onClick: () => handleNotificationClickRef.current(n)
          });
        }
      });
    };

    isAdminUserInFirestore(uid, firebaseUser.email, firebaseUser.emailVerified).then((isUserAdmin) => {
      if (cancelled) return;

      if (isUserAdmin) {
        unsubs.push(
          onSnapshot(query(collection(db, 'applications'), limit(100)), snap => {
            setApplications(snap.docs.map(mapAppDoc));
          }, err => console.warn('admin applications listener:', err))
        );
        unsubs.push(
          onSnapshot(query(collection(db, 'verificationRequests'), limit(50)), snap => {
            const items: VerificationQueueItem[] = snap.docs.map(d => ({
              id: d.id,
              ...(d.data() as any)
            }));
            setVerificationQueue(items);
          }, err => console.warn('verificationRequests listener:', err))
        );
        unsubs.push(
          onSnapshot(query(collection(db, 'reports'), limit(50)), snap => {
            const items: ReportItem[] = snap.docs.map(d => ({
              id: d.id,
              ...(d.data() as any)
            }));
            setReports(items);
          }, err => console.warn('reports listener:', err))
        );
        let latestUsersList: UserAccount[] = [];
        let latestLearnersList: LearnerProfile[] = [];
        let latestTutorsList: TutorProfile[] = [];
        let latestPostsList: TuitionPost[] = [];
        let latestOffersList: TutorOfferPost[] = [];
        let usersReady = false;
        let learnersReady = false;
        let tutorsReady = false;
        let reconcileTimer: number | null = null;

        let lastReconcileAt = 0;

        const syncVisibleAdminCollections = () => {
          const hiddenUids = collectHiddenAdminUids(
            latestUsersList,
            latestTutorsList,
            latestLearnersList
          );
          setAdminUsers(
            latestUsersList.filter(u => !hiddenUids.has(u.id) && !isHiddenAdminAccount(u))
          );
          setAdminLearnerProfiles(
            latestLearnersList.filter(l => !hiddenUids.has(l.uid) && !isHiddenAdminName(l.name))
          );
          const nextAdminTutors = latestTutorsList.filter(t => {
            const tid = t.uid || t.id;
            return !hiddenUids.has(tid) && !isHiddenAdminAccount(t);
          });
          setAdminTutorProfiles(prev => {
            if (prev.length === nextAdminTutors.length) {
              const prevMap = new Map(prev.map(item => [item.id, item]));
              let same = true;
              const stabilized = nextAdminTutors.map((item, idx) => {
                const old = prevMap.get(item.id);
                if (old && getTutorFingerprint(old) === getTutorFingerprint(item)) {
                  if (prev[idx]?.id !== item.id) same = false;
                  return old;
                }
                same = false;
                return item;
              });
              if (same) return prev;
              return stabilized;
            }
            return nextAdminTutors;
          });
          setAdminTuitionPosts(
            latestPostsList.filter(
              p => !hiddenUids.has(p.learnerId) && !isHiddenAdminName(p.learnerName)
            )
          );
          setAdminTutorOfferPosts(
            latestOffersList.filter(
              o => !hiddenUids.has(o.tutorId) && !isHiddenAdminName(o.tutorName)
            )
          );
        };

        const triggerAdminStatsReconcile = () => {
          if (cancelled || !usersReady || !learnersReady || !tutorsReady) return;
          const now = Date.now();
          if (now - lastReconcileAt < 15000) return;
          if (reconcileTimer !== null) {
            window.clearTimeout(reconcileTimer);
          }
          reconcileTimer = window.setTimeout(() => {
            reconcileTimer = null;
            if (cancelled) return;
            lastReconcileAt = Date.now();
            void reconcileMarketplaceDirectoryAndStatsInFirestore(
              latestUsersList,
              latestTutorsList,
              latestLearnersList
            );
          }, 900);
        };

        unsubs.push(() => {
          if (reconcileTimer !== null) {
            window.clearTimeout(reconcileTimer);
            reconcileTimer = null;
          }
        });

        unsubs.push(
          onSnapshot(query(collection(db, 'users'), limit(500)), snap => {
            const list = snap.docs
              .map(mapUserAccountDoc)
              .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
            latestUsersList = list;
            usersReady = true;
            syncVisibleAdminCollections();
            triggerAdminStatsReconcile();
          }, err => console.warn('admin users listener:', err))
        );
        unsubs.push(
          onSnapshot(query(collection(db, 'learnerProfiles'), limit(500)), snap => {
            const list = snap.docs.map(mapLearnerProfileDoc);
            latestLearnersList = list;
            learnersReady = true;
            syncVisibleAdminCollections();
            triggerAdminStatsReconcile();
          }, err => console.warn('admin learnerProfiles listener:', err))
        );
        unsubs.push(
          onSnapshot(query(collection(db, 'tutorProfiles'), limit(500)), snap => {
            const list = snap.docs
              .map(mapTutorProfileDoc)
              .sort((a, b) => (Date.parse(b.createdAt || b.updatedAt || '') || 0) - (Date.parse(a.createdAt || a.updatedAt || '') || 0));
            latestTutorsList = list;
            tutorsReady = true;
            syncVisibleAdminCollections();
            triggerAdminStatsReconcile();
          }, err => console.warn('admin tutorProfiles listener:', err))
        );
        unsubs.push(
          onSnapshot(query(collection(db, 'tuitionPosts'), limit(500)), snap => {
            latestPostsList = snap.docs
              .map(mapTuitionPostDoc)
              .sort((a, b) => (Date.parse(b.createdAt || b.postedDate || '') || 0) - (Date.parse(a.createdAt || a.postedDate || '') || 0));
            syncVisibleAdminCollections();
          }, err => console.warn('admin tuitionPosts listener:', err))
        );
        unsubs.push(
          onSnapshot(query(collection(db, 'tutorOfferPosts'), limit(300)), snap => {
            latestOffersList = snap.docs
              .map(mapTutorOfferPostDoc)
              .sort((a, b) => (Date.parse(b.createdAt || b.postedDate || '') || 0) - (Date.parse(a.createdAt || a.postedDate || '') || 0));
            syncVisibleAdminCollections();
          }, err => console.warn('admin tutorOfferPosts listener:', err))
        );
        unsubs.push(
          onSnapshot(query(collection(db, 'notifications'), where('userId', '==', 'ADMIN'), limit(60)), snap => {
            adminNotifsMap.clear();
            snap.docs.forEach(d => adminNotifsMap.set(d.id, mapNotifDoc(d)));
            adminReady = true;
            syncMergedNotifications(true);
          }, err => console.warn('admin notifications listener:', err))
        );
      } else {
        setAdminUsers([]);
        setAdminLearnerProfiles([]);
        setAdminTutorProfiles([]);
        setAdminTuitionPosts([]);
        setAdminTutorOfferPosts([]);
        unsubs.push(
          onSnapshot(query(collection(db, 'applications'), where('tutorId', '==', uid), limit(100)), snap => {
            tutorAppsMap.clear();
            snap.docs.forEach(d => tutorAppsMap.set(d.id, mapAppDoc(d)));
            syncMergedApps();
          }, err => console.warn('tutor applications listener:', err))
        );
        unsubs.push(
          onSnapshot(query(collection(db, 'applications'), where('learnerId', '==', uid), limit(100)), snap => {
            learnerAppsMap.clear();
            snap.docs.forEach(d => learnerAppsMap.set(d.id, mapAppDoc(d)));
            syncMergedApps();
          }, err => console.warn('learner applications listener:', err))
        );
        unsubs.push(
          onSnapshot(query(collection(db, 'verificationRequests'), where('tutorId', '==', uid), limit(20)), snap => {
            const items: VerificationQueueItem[] = snap.docs.map(d => ({
              id: d.id,
              ...(d.data() as any)
            }));
            setVerificationQueue(items);
          }, err => console.warn('my verificationRequests listener:', err))
        );
      }

      unsubs.push(
        onSnapshot(query(collection(db, 'notifications'), where('userId', '==', uid), limit(50)), snap => {
          personalNotifsMap.clear();
          snap.docs.forEach(d => personalNotifsMap.set(d.id, mapNotifDoc(d)));
          personalReady = true;
          syncMergedNotifications(isUserAdmin);
        }, err => console.warn('notifications listener:', err))
      );
    });

    // Invitations (scoped to tutorId or learnerId)
    const mapInvDoc = (docSnap: any): Invitation => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        learnerId: d.learnerId || '',
        learnerName: d.learnerName || '',
        learnerWhatsApp: d.learnerWhatsApp || '',
        tutorId: d.tutorId || '',
        tutorName: d.tutorName || '',
        tutorWhatsApp: d.tutorWhatsApp || '',
        tutorFacebookUrl: d.tutorFacebookUrl || '',
        tuitionPostId: d.tuitionPostId || '',
        tuitionTitle: d.tuitionTitle || '',
        classGrade: d.classGrade || '',
        subjects: Array.isArray(d.subjects) ? d.subjects : [],
        offerSalaryBDT: Number(d.offerSalaryBDT || d.offerBDT) || 0,
        preferredSchedule: d.preferredSchedule || '',
        message: d.message || '',
        status: d.status || 'pending',
        sentAt: d.sentAt || toIsoDateString(d.createdAt, '').split('T')[0],
        createdAt: toIsoDateString(d.createdAt)
      };
    };

    const tutorInvs = new Map<string, Invitation>();
    const learnerInvs = new Map<string, Invitation>();
    const syncMergedInvs = () => {
      const merged = new Map<string, Invitation>();
      tutorInvs.forEach((v, k) => merged.set(k, v));
      learnerInvs.forEach((v, k) => merged.set(k, v));
      setInvitations(Array.from(merged.values()));
    };

    unsubs.push(
      onSnapshot(query(collection(db, 'invitations'), where('tutorId', '==', uid), limit(50)), snap => {
        tutorInvs.clear();
        snap.docs.forEach(d => tutorInvs.set(d.id, mapInvDoc(d)));
        syncMergedInvs();
      }, err => console.warn('tutor invitations listener:', err))
    );
    unsubs.push(
      onSnapshot(query(collection(db, 'invitations'), where('learnerId', '==', uid), limit(50)), snap => {
        learnerInvs.clear();
        snap.docs.forEach(d => learnerInvs.set(d.id, mapInvDoc(d)));
        syncMergedInvs();
      }, err => console.warn('learner invitations listener:', err))
    );

    // Tutor Profile Views (strictly owner-scoped subcollection for Tutor Dashboard analytics)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'tutorProfiles', uid, 'profileViews'), orderBy('createdAt', 'desc'), limit(500)),
        snap => {
          const list: TutorProfileView[] = snap.docs.map(d => {
            const data = d.data() || {};
            return {
              id: d.id,
              tutorId: data.tutorId || uid,
              viewerId: data.viewerId || '',
              viewedDate: data.viewedDate || toIsoDateString(data.createdAt, '').split('T')[0],
              source: data.source || 'profile',
              createdAt: toIsoDateString(data.createdAt)
            };
          });
          setTutorProfileViews(list);
        },
        err => console.warn('tutor profileViews listener:', err)
      )
    );

    // Tutor Favourites
    unsubs.push(
      onSnapshot(query(collection(db, 'tutorFavourites'), where('userId', '==', uid), limit(100)), snap => {
        setSavedTutorIds(snap.docs.map(d => d.data().tutorId).filter(Boolean));
      }, err => console.warn('tutorFavourites listener:', err))
    );

    // Saved Tuitions
    unsubs.push(
      onSnapshot(query(collection(db, 'savedTuitions'), where('userId', '==', uid), limit(100)), snap => {
        setSavedTuitionIds(snap.docs.map(d => d.data().tuitionPostId).filter(Boolean));
      }, err => console.warn('savedTuitions listener:', err))
    );

    return () => {
      cancelled = true;
      unsubs.forEach(fn => fn());
    };
  }, [firebaseUser]);

  const myTutorProfile = tutors.find(t => t.id === currentUser.id || t.uid === currentUser.id) || null;
  const needsTutorProfileSetup = Boolean(
    firebaseUser &&
      currentRole === 'tutor' &&
      (!myTutorProfile || !myTutorProfile.isPublished)
  );

  // Separate Portal Entry (No in-session role switching between Student/Guardian & Tutor)
  const openLoginForPortal = async (
    portal: 'learner' | 'tutor',
    mode: 'login' | 'register' = 'login'
  ) => {
    setAuthPortalChoice(portal);
    setAuthModalMode(mode);

    if (firebaseUser && currentRole !== portal && currentRole !== 'admin') {
      try {
        await logout();
        myPrivateContactRef.current = null;
        reviewsCacheRef.current = {};
        setLearnerProfile(null);
        setCurrentUser(GUEST_USER);
        setCurrentRole('learner');
        setApplications([]);
        setInvitations([]);
        setNotifications([]);
        setSavedTutorIds([]);
        setSavedTuitionIds([]);
        setComparisonTutorIds([]);
      } catch {
        // non-blocking
      }
      showToast(
        portal === 'tutor'
          ? 'Tutor & Guardian accounts are separate. Please sign in to the Tutor portal.'
          : 'Guardian & Tutor accounts are separate. Please sign in to the Student / Guardian portal.',
        'info'
      );
    }

    setActiveView('login');
  };

  const toggleSaveTutor = async (tutorId: string) => {
    if (!firebaseUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Please sign in with Google to save tutors.', 'info');
      return;
    }
    const exists = savedTutorIds.includes(tutorId);
    setSavedTutorIds(prev => (exists ? prev.filter(id => id !== tutorId) : [...prev, tutorId]));
    showToast(exists ? 'Removed from saved tutors' : 'Tutor saved to your shortlist');

    try {
      await toggleTutorFavouriteInFirestore(firebaseUser.uid, tutorId, !exists);
    } catch (err) {
      console.warn('toggleTutorFavouriteInFirestore failed:', err);
    }
  };

  const toggleSaveTuition = async (tuitionId: string) => {
    if (!firebaseUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Please sign in with Google to save tuition posts.', 'info');
      return;
    }
    const exists = savedTuitionIds.includes(tuitionId);
    setSavedTuitionIds(prev => (exists ? prev.filter(id => id !== tuitionId) : [...prev, tuitionId]));
    showToast(exists ? 'Removed from saved tuitions' : 'Tuition opportunity saved');

    try {
      await toggleSavedTuitionInFirestore(firebaseUser.uid, tuitionId, !exists);
    } catch (err) {
      console.warn('toggleSavedTuitionInFirestore failed:', err);
    }
  };

  const viewTutorDetail = (tutor: TutorProfile) => {
    recordRecentTutorView(tutor);
    setSelectedTutor(tutor);
    setDirectoryTab('tutors');
    setMobileDetailOpen(false);
    setActiveView('tutor-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const viewTuitionDetail = (tuition: TuitionPost) => {
    setSelectedTuition(tuition);
    setDirectoryTab('tuitions');
    setMobileDetailOpen(false);
    setActiveView('tuition-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCreateTuitionModal = () => {
    setEditingTuition(null);
    setEditingTutorOffer(null);
    setIsPostTuitionOpen(false);
    setMobileDetailOpen(false);
    setActiveView('posts');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditTuitionModal = (tuition: TuitionPost) => {
    setEditingTutorOffer(null);
    setEditingTuition(tuition);
    setIsPostTuitionOpen(false);
    setMobileDetailOpen(false);
    setActiveView('posts');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (firebaseUser) {
      fetchTuitionPrivateContact(tuition.id).then(priv => {
        if (priv) {
          setEditingTuition(prev =>
            prev && prev.id === tuition.id
              ? {
                  ...prev,
                  whatsappNumber: priv.whatsappNumber || prev.whatsappNumber,
                  detailedAddress: priv.detailedAddress || prev.detailedAddress
                }
              : prev
          );
        }
      });
    }
  };

  const openEditTutorOfferModal = (offer: TutorOfferPost) => {
    setEditingTuition(null);
    setEditingTutorOffer(offer);
    setIsPostTuitionOpen(false);
    setMobileDetailOpen(false);
    setActiveView('posts');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleComparisonTutor = (tutorId: string) => {
    setComparisonTutorIds(prev => {
      if (prev.includes(tutorId)) {
        return prev.filter(id => id !== tutorId);
      }
      if (prev.length >= 3) {
        showToast('You can compare up to 3 tutors at a time.', 'info');
        return prev;
      }
      showToast('Tutor added to comparison matrix');
      return [...prev, tutorId];
    });
  };

  const clearComparison = () => {
    setComparisonTutorIds([]);
  };

  // -------------------------------------------------------------
  // Tuition Post Mutations ("Need for a Tuition" — Learners / Guardians ONLY)
  // -------------------------------------------------------------

  const postNewTuition = async (
    postData: Omit<TuitionPost, 'id' | 'learnerId' | 'learnerName' | 'postedDate' | 'status' | 'totalApplicants'>
  ) => {
    if (!firebaseUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Please sign in with Google to publish a tuition post.', 'info');
      return;
    }
    if (currentRole === 'tutor') {
      const msg = 'Tutors cannot post student tuition requests. Use Post Tuition to publish your teaching offer.';
      showToast(msg, 'error');
      throw new Error(msg);
    }

    const tempId = `pending_${Date.now()}`;
    const division = postData.division || getDivisionByDistrict(postData.district);
    const newPost: TuitionPost = {
      ...postData,
      division,
      id: tempId,
      learnerId: firebaseUser.uid,
      learnerName: currentUser.name,
      whatsappNumber: postData.whatsappNumber || currentUser.whatsappNumber || currentUser.phone,
      postedDate: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      status: 'open',
      totalApplicants: 0,
      isFeatured: false
    };

    setTuitionPosts(prev => [newPost, ...prev]);

    try {
      const firestoreId = await createTuitionPostInFirestore({
        ...postData,
        division,
        learnerId: firebaseUser.uid,
        learnerName: currentUser.name,
        whatsappNumber: postData.whatsappNumber || currentUser.whatsappNumber || currentUser.phone,
        isFeatured: false
      });
      if (firestoreId) {
        setTuitionPosts(prev => prev.map(p => (p.id === tempId ? { ...p, id: firestoreId } : p)));
      }
      setIsPostTuitionOpen(false);
      setEditingTuition(null);
      showToast('Tuition requirement published and saved!', 'success');
    } catch (err: any) {
      setTuitionPosts(prev => prev.filter(p => p.id !== tempId));
      showToast(extractFriendlyErrorMessage(err, 'Failed to publish tuition post.'), 'error');
      throw err;
    }
  };

  const updateTuitionPost = async (postId: string, updates: Partial<TuitionPost>) => {
    if (!firebaseUser) return;
    if (currentRole === 'tutor') {
      const msg = 'Tutors can only edit their own teaching offers, not student tuition requests.';
      showToast(msg, 'error');
      throw new Error(msg);
    }

    const prevPostsSnapshot = tuitionPosts;
    const prevSelectedSnapshot = selectedTuition;

    setTuitionPosts(prev => prev.map(p => (p.id === postId ? { ...p, ...updates } : p)));
    if (selectedTuition?.id === postId) {
      setSelectedTuition(prev => (prev ? { ...prev, ...updates } : null));
    }

    try {
      await updateTuitionPostInFirestore(postId, updates);
      setIsPostTuitionOpen(false);
      setEditingTuition(null);
      showToast('Tuition post updated!', 'success');
    } catch (err: any) {
      setTuitionPosts(prevPostsSnapshot);
      setSelectedTuition(prevSelectedSnapshot);
      showToast(extractFriendlyErrorMessage(err, 'Failed to update tuition post.'), 'error');
      throw err;
    }
  };

  const updateTuitionPostStatus = async (postId: string, status: TuitionPostStatus) => {
    if (!firebaseUser) return;
    const prevPostsSnapshot = tuitionPosts;
    const prevSelectedSnapshot = selectedTuition;

    setTuitionPosts(prev => prev.map(p => (p.id === postId ? { ...p, status } : p)));
    if (selectedTuition?.id === postId) {
      setSelectedTuition(prev => (prev ? { ...prev, status } : null));
    }

    try {
      await updateTuitionPostStatusInFirestore(postId, status);
      showToast(`Tuition post marked as ${status.toUpperCase()}`, 'info');
    } catch (err: any) {
      setTuitionPosts(prevPostsSnapshot);
      setSelectedTuition(prevSelectedSnapshot);
      showToast(extractFriendlyErrorMessage(err, 'Failed to update post status.'), 'error');
    }
  };

  const deleteTuitionPost = async (postId: string) => {
    if (!firebaseUser) return;
    const prevPostsSnapshot = tuitionPosts;
    const prevSelectedSnapshot = selectedTuition;

    setTuitionPosts(prev => prev.filter(p => p.id !== postId));
    if (selectedTuition?.id === postId) {
      setSelectedTuition(null);
      if (activeView === 'tuition-detail') setActiveView('tuitions');
    }

    try {
      await deleteTuitionPostInFirestore(postId);
      showToast('Tuition post deleted.', 'info');
    } catch (err: any) {
      setTuitionPosts(prevPostsSnapshot);
      setSelectedTuition(prevSelectedSnapshot);
      showToast(extractFriendlyErrorMessage(err, 'Failed to delete tuition post.'), 'error');
    }
  };

  // -------------------------------------------------------------
  // Tutor Offer Post Mutations ("Post Tuition" — Tutors ONLY)
  // -------------------------------------------------------------

  const postNewTutorOffer = async (
    offerData: Omit<TutorOfferPost, 'id' | 'tutorId' | 'tutorName' | 'postedDate' | 'status' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!firebaseUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Please sign in with Google as a Tutor to post a tuition offer.', 'info');
      return;
    }
    if (currentRole !== 'tutor' && currentRole !== 'admin') {
      const msg = 'Only registered Tutor accounts can publish teaching offers via Post Tuition.';
      showToast(msg, 'error');
      throw new Error(msg);
    }

    const tempId = `pending_offer_${Date.now()}`;
    const division = offerData.division || getDivisionByDistrict(offerData.district);
    const resolvedName = myTutorProfile?.name || currentUser.name || 'Tutor';
    const resolvedAvatar = myTutorProfile?.profilePhotoURL || myTutorProfile?.avatar || currentUser.avatar;
    const resolvedUniv = offerData.tutorUniversity ?? myTutorProfile?.university ?? currentUser.university ?? '';
    const resolvedDept = offerData.tutorDepartment ?? myTutorProfile?.department ?? currentUser.department ?? '';

    const newOffer: TutorOfferPost = {
      ...offerData,
      division,
      id: tempId,
      tutorId: firebaseUser.uid,
      tutorName: resolvedName,
      tutorAvatar: resolvedAvatar,
      tutorUniversity: resolvedUniv,
      tutorDepartment: resolvedDept,
      postedDate: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'open',
      isFeatured: false
    };

    setTutorOfferPosts(prev => [newOffer, ...prev]);

    try {
      const firestoreId = await createTutorOfferPostInFirestore({
        ...offerData,
        division,
        tutorId: firebaseUser.uid,
        tutorName: resolvedName,
        tutorAvatar: resolvedAvatar,
        tutorUniversity: resolvedUniv,
        tutorDepartment: resolvedDept,
        isFeatured: false
      });
      if (firestoreId) {
        setTutorOfferPosts(prev => prev.map(o => (o.id === tempId ? { ...o, id: firestoreId } : o)));
      }
      setEditingTutorOffer(null);
      showToast('Teaching offer published to Post Tuition!', 'success');
    } catch (err: any) {
      setTutorOfferPosts(prev => prev.filter(o => o.id !== tempId));
      showToast(extractFriendlyErrorMessage(err, 'Failed to publish teaching offer.'), 'error');
      throw err;
    }
  };

  const updateTutorOfferPost = async (offerId: string, updates: Partial<TutorOfferPost>) => {
    if (!firebaseUser) return;
    if (currentRole !== 'tutor' && currentRole !== 'admin') {
      const msg = 'Only Tutor accounts can edit teaching offers.';
      showToast(msg, 'error');
      throw new Error(msg);
    }

    const prevOffersSnapshot = tutorOfferPosts;
    setTutorOfferPosts(prev => prev.map(o => (o.id === offerId ? { ...o, ...updates } : o)));

    try {
      await updateTutorOfferPostInFirestore(offerId, updates);
      setEditingTutorOffer(null);
      showToast('Teaching offer updated!', 'success');
    } catch (err: any) {
      setTutorOfferPosts(prevOffersSnapshot);
      showToast(extractFriendlyErrorMessage(err, 'Failed to update teaching offer.'), 'error');
      throw err;
    }
  };

  const updateTutorOfferPostStatus = async (offerId: string, status: TutorOfferPostStatus) => {
    if (!firebaseUser) return;
    const prevOffersSnapshot = tutorOfferPosts;
    setTutorOfferPosts(prev => prev.map(o => (o.id === offerId ? { ...o, status } : o)));

    try {
      await updateTutorOfferPostStatusInFirestore(offerId, status);
      showToast(`Teaching offer marked as ${status.toUpperCase()}`, 'info');
    } catch (err: any) {
      setTutorOfferPosts(prevOffersSnapshot);
      showToast(extractFriendlyErrorMessage(err, 'Failed to update teaching offer status.'), 'error');
    }
  };

  const deleteTutorOfferPost = async (offerId: string) => {
    if (!firebaseUser) return;
    const prevOffersSnapshot = tutorOfferPosts;
    setTutorOfferPosts(prev => prev.filter(o => o.id !== offerId));

    try {
      await deleteTutorOfferPostInFirestore(offerId);
      if (editingTutorOffer?.id === offerId) setEditingTutorOffer(null);
      showToast('Teaching offer deleted.', 'info');
    } catch (err: any) {
      setTutorOfferPosts(prevOffersSnapshot);
      showToast(extractFriendlyErrorMessage(err, 'Failed to delete teaching offer.'), 'error');
    }
  };

  const transferTuitionPostToTutorOffer = async (
    post: TuitionPost
  ): Promise<TutorOfferPost | null> => {
    if (!firebaseUser || currentRole !== 'admin') {
      showToast('Only administrators can transfer posts across portals.', 'error');
      return null;
    }

    try {
      const matchedTutor =
        adminTutorProfiles.find(t => t.id === post.learnerId || t.uid === post.learnerId) ||
        tutors.find(t => t.id === post.learnerId || t.uid === post.learnerId) ||
        null;
      const createdOffer = await transferTuitionPostToTutorOfferInFirestore(post, matchedTutor);

      setTuitionPosts(prev => prev.filter(p => p.id !== post.id));
      setAdminTuitionPosts(prev => prev.filter(p => p.id !== post.id));
      setTutorOfferPosts(prev => [createdOffer, ...prev.filter(o => o.id !== createdOffer.id)]);
      setAdminTutorOfferPosts(prev => [createdOffer, ...prev.filter(o => o.id !== createdOffer.id)]);

      if (selectedTuition?.id === post.id) {
        setSelectedTuition(null);
        if (activeView === 'tuition-detail') {
          setDirectoryTab('tutors');
          setActiveView('tutors');
        }
      }

      showToast('Transferred to Tutor Post Tuition successfully!', 'success');
      return createdOffer;
    } catch (err: any) {
      showToast(
        extractFriendlyErrorMessage(err, 'Failed to transfer post to Tutor Post Tuition.'),
        'error'
      );
      return null;
    }
  };

  // -------------------------------------------------------------
  // Application & Proposal Mutations
  // -------------------------------------------------------------

  const getUserApplicationForPost = useCallback(
    (postId: string) => {
      return applications.find(
        a => a.tuitionPostId === postId && a.tutorId === currentUser.id
      );
    },
    [applications, currentUser.id]
  );

  const hasAppliedToPost = useCallback(
    (postId: string) => {
      return Boolean(getUserApplicationForPost(postId));
    },
    [getUserApplicationForPost]
  );

  const submitApplication = async (appData: Omit<Application, 'id' | 'appliedAt' | 'status'>) => {
    if (!firebaseUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Please sign in with Google to apply for tuition posts.', 'info');
      return;
    }
    const targetPost = tuitionPosts.find(p => p.id === appData.tuitionPostId);
    if (targetPost && targetPost.status !== 'open') {
      showToast('This tuition post is no longer open for applications.', 'error');
      return;
    }
    if (targetPost && targetPost.learnerId === firebaseUser.uid) {
      showToast('You cannot apply to your own tuition post.', 'error');
      return;
    }
    if (hasAppliedToPost(appData.tuitionPostId)) {
      showToast('You have already submitted an application for this tuition post.', 'error');
      return;
    }

    const deterministicId = `${appData.tuitionPostId}_${appData.tutorId}`;
    const newApp: Application = {
      ...appData,
      id: deterministicId,
      appliedAt: new Date().toISOString().split('T')[0],
      status: 'pending'
    };

    setApplications(prev => [newApp, ...prev]);
    setTuitionPosts(prev =>
      prev.map(p => (p.id === appData.tuitionPostId ? { ...p, totalApplicants: p.totalApplicants + 1 } : p))
    );
    setIsApplyModalOpen(false);

    try {
      const firestoreId = await submitApplicationInFirestore(appData);
      if (firestoreId) {
        trackAnalyticsEvent('tuition_application', {
          district: targetPost?.district,
          medium: targetPost?.medium
        });
        showToast('Proposal submitted and saved!', 'success');
      }
    } catch (err: any) {
      setApplications(prev => prev.filter(a => a.id !== deterministicId));
      setTuitionPosts(prev =>
        prev.map(p =>
          p.id === appData.tuitionPostId
            ? { ...p, totalApplicants: Math.max(0, p.totalApplicants - 1) }
            : p
        )
      );
      showToast(extractFriendlyErrorMessage(err, 'Failed to submit application.'), 'error');
      throw err;
    }
  };

  const withdrawApplication = async (appId: string) => {
    if (!firebaseUser) return;
    const target = applications.find(a => a.id === appId);
    setApplications(prev => prev.map(a => (a.id === appId ? { ...a, status: 'withdrawn' } : a)));

    try {
      await updateApplicationStatusInFirestore(appId, 'withdrawn', 'Withdrawn by tutor', {
        learnerId: target?.learnerId,
        tutorName: target?.tutorName,
        tuitionTitle: target?.tuitionTitle
      });
    } catch (err: any) {
      showToast(extractFriendlyErrorMessage(err, 'Failed to withdraw application.'), 'error');
      return;
    }
    showToast('Application withdrawn.', 'info');
  };

  const updateApplicationStatus = async (
    appId: string,
    status: ApplicationStatus,
    note?: string,
    closePostOnAccept = true
  ) => {
    if (!firebaseUser) return;
    const target = applications.find(a => a.id === appId);
    const prevApplications = applications;
    setApplications(prev =>
      prev.map(app => {
        if (app.id === appId) {
          return {
            ...app,
            status,
            feedbackNote: note || app.feedbackNote,
            demoDate: status === 'invited' ? new Date(Date.now() + 86400000 * 2).toISOString() : app.demoDate
          };
        }
        return app;
      })
    );

    try {
      await updateApplicationStatusInFirestore(appId, status, note, {
        tutorId: target?.tutorId,
        learnerId: target?.learnerId,
        tutorName: target?.tutorName,
        tuitionTitle: target?.tuitionTitle,
        tuitionPostId: target?.tuitionPostId,
        guardianWhatsApp: currentUser.whatsappNumber || currentUser.phone
      });
    } catch (err: any) {
      setApplications(prevApplications);
      showToast(extractFriendlyErrorMessage(err, 'Failed to update application status.'), 'error');
      return;
    }

    if (status === 'accepted' && closePostOnAccept && target?.tuitionPostId) {
      await updateTuitionPostStatus(target.tuitionPostId, 'assigned');
    }

    showToast(`Application marked as ${status.toUpperCase()}`, 'success');
  };

  // -------------------------------------------------------------
  // Direct Invitations
  // -------------------------------------------------------------

  const sendInvitation = async (
    tutor: TutorProfile,
    message: string,
    offerBDT: number,
    classGrade: string,
    subjects: string[],
    tuitionPostId?: string,
    preferredSchedule?: string
  ) => {
    if (!firebaseUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Please sign in with Google to send an invitation.', 'info');
      return;
    }
    const linkedPost = tuitionPostId ? tuitionPosts.find(p => p.id === tuitionPostId) : undefined;
    let resolvedTutorWa = tutor.whatsappNumber || tutor.phone || '';
    let resolvedTutorFb = tutor.facebookUrl || '';

    if (!resolvedTutorWa || !resolvedTutorFb) {
      try {
        const priv = await fetchTutorContactDetails(tutor.uid || tutor.id);
        if (priv) {
          resolvedTutorWa = resolvedTutorWa || priv.whatsappNumber || priv.normalizedWhatsappNumber || '';
          resolvedTutorFb = resolvedTutorFb || priv.facebookUrl || '';
        }
      } catch {
        // Tutor contact remains hidden until acceptance if shortlisted_only
      }
    }

    const tempId = `pending_inv_${Date.now()}`;
    const newInv: Invitation = {
      id: tempId,
      learnerId: firebaseUser.uid,
      learnerName: currentUser.name,
      learnerWhatsApp: currentUser.whatsappNumber || currentUser.phone,
      tutorId: tutor.uid || tutor.id,
      tutorName: tutor.name,
      tutorWhatsApp: resolvedTutorWa,
      tutorFacebookUrl: resolvedTutorFb,
      tuitionPostId: linkedPost?.id,
      tuitionTitle: linkedPost?.title,
      classGrade,
      subjects,
      offerSalaryBDT: offerBDT,
      preferredSchedule,
      message,
      status: 'pending',
      sentAt: new Date().toISOString().split('T')[0]
    };

    setInvitations(prev => [newInv, ...prev]);

    try {
      const firestoreId = await sendInvitationInFirestore({
        learnerId: firebaseUser.uid,
        learnerName: currentUser.name,
        learnerWhatsApp: currentUser.whatsappNumber || currentUser.phone,
        tutorId: tutor.uid || tutor.id,
        tutorName: tutor.name,
        tutorWhatsApp: resolvedTutorWa,
        tutorFacebookUrl: resolvedTutorFb,
        tuitionPostId: linkedPost?.id,
        tuitionTitle: linkedPost?.title,
        classGrade,
        subjects,
        offerSalaryBDT: offerBDT,
        preferredSchedule,
        message
      });
      if (firestoreId) {
        setInvitations(prev => prev.map(i => (i.id === tempId ? { ...i, id: firestoreId } : i)));
      }
    } catch (err: any) {
      setInvitations(prev => prev.filter(i => i.id !== tempId));
      showToast(extractFriendlyErrorMessage(err, 'Failed to send invitation.'), 'error');
      return;
    }
    showToast(`Tuition invitation sent to ${tutor.name}!`, 'success');
  };

  const respondToInvitation = async (invitationId: string, status: 'accepted' | 'declined') => {
    if (!firebaseUser) return;
    const target = invitations.find(i => i.id === invitationId);
    const tutorCanShareWa =
      myTutorProfile?.whatsappConsent !== false && myTutorProfile?.contactVisibility !== 'hidden';
    const tutorWa =
      status === 'accepted' && tutorCanShareWa
        ? currentUser.whatsappNumber || myTutorProfile?.whatsappNumber || currentUser.phone || ''
        : target?.tutorWhatsApp;
    const tutorFb =
      status === 'accepted' && tutorCanShareWa
        ? currentUser.facebookUrl || myTutorProfile?.facebookUrl || ''
        : target?.tutorFacebookUrl;

    setInvitations(prev =>
      prev.map(i =>
        i.id === invitationId
          ? { ...i, status, tutorWhatsApp: tutorWa || i.tutorWhatsApp, tutorFacebookUrl: tutorFb || i.tutorFacebookUrl }
          : i
      )
    );

    try {
      await respondToInvitationInFirestore(invitationId, status, {
        learnerId: target?.learnerId,
        tutorName: target?.tutorName,
        classGrade: target?.classGrade,
        tutorWhatsApp: tutorWa,
        tutorFacebookUrl: tutorFb
      });
    } catch (err: any) {
      showToast(extractFriendlyErrorMessage(err, 'Failed to update invitation response.'), 'error');
      return;
    }
    showToast(
      status === 'accepted'
        ? 'Invitation accepted! WhatsApp coordination unlocked.'
        : 'Invitation declined.',
      status === 'accepted' ? 'success' : 'info'
    );
  };

  // -------------------------------------------------------------
  // Contact Visibility & Privacy Enforcement
  // -------------------------------------------------------------

  const canViewTutorWhatsApp = useCallback(
    (tutor: TutorProfile) => {
      if (currentRole === 'admin' || currentUser.id === tutor.id || currentUser.id === tutor.uid) {
        return true;
      }
      if (!isAuthenticated) {
        return false;
      }
      if (tutor.whatsappConsent === false || tutor.contactVisibility === 'hidden') {
        return false;
      }
      const vis = tutor.contactVisibility || (tutor.whatsappPublic === false ? 'shortlisted_only' : 'authenticated');
      if (vis === 'authenticated') {
        return true;
      }
      const hasUnlockedApp = applications.some(
        a =>
          (a.tutorId === tutor.id || a.tutorId === tutor.uid) &&
          a.learnerId === currentUser.id &&
          (a.status === 'shortlisted' || a.status === 'invited' || a.status === 'accepted')
      );
      const hasAcceptedInvite = invitations.some(
        i =>
          (i.tutorId === tutor.id || i.tutorId === tutor.uid) &&
          i.learnerId === currentUser.id &&
          i.status === 'accepted'
      );
      return hasUnlockedApp || hasAcceptedInvite;
    },
    [applications, invitations, currentRole, currentUser.id, isAuthenticated]
  );

  const canViewLearnerWhatsApp = useCallback(
    (learnerId: string) => {
      if (currentRole === 'admin' || currentUser.id === learnerId) {
        return true;
      }
      if (!isAuthenticated) {
        return false;
      }
      const hasUnlockedApp = applications.some(
        a =>
          a.learnerId === learnerId &&
          a.tutorId === currentUser.id &&
          (a.status === 'shortlisted' || a.status === 'invited' || a.status === 'accepted')
      );
      const hasAcceptedInvite = invitations.some(
        i => i.learnerId === learnerId && i.tutorId === currentUser.id && i.status === 'accepted'
      );
      return hasUnlockedApp || hasAcceptedInvite;
    },
    [applications, invitations, currentRole, currentUser.id, isAuthenticated]
  );

  const getTutorContactInfo = useCallback(async (tutorId: string): Promise<TutorPrivateContact | null> => {
    if (!firebaseUser) return null;
    return fetchTutorContactDetails(tutorId);
  }, [firebaseUser]);

  const getTuitionPrivateContact = useCallback(async (postId: string) => {
    if (!firebaseUser) return null;
    return fetchTuitionPrivateContact(postId);
  }, [firebaseUser]);

  // -------------------------------------------------------------
  // Profiles Update
  // -------------------------------------------------------------

  const updateTutorProfile = async (tutorId: string, updated: Partial<TutorProfile>) => {
    if (!firebaseUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Please sign in with Google to save your tutor profile.', 'info');
      return;
    }

    const existing = tutors.find(t => t.id === tutorId || t.uid === tutorId);
    const baseProfile = existing || createBlankTutorProfile(tutorId, currentUser);
    const merged: TutorProfile = {
      ...baseProfile,
      ...updated,
      id: tutorId,
      uid: updated.uid || existing?.uid || tutorId
    };
    merged.profileCompletion = calculateTutorCompleteness(merged);
    if (updated.isPublished && !isTutorProfileMandatoryComplete(merged, true)) {
      showToast('Please complete all mandatory personal and academic fields before publishing.', 'error');
      return;
    }

    const prevTutorsSnapshot = tutors;
    const prevSelectedTutorSnapshot = selectedTutor;
    const prevCurrentUserSnapshot = currentUser;
    const prevPrivateContactSnapshot = myPrivateContactRef.current;

    if (tutorId === currentUser.id || tutorId === currentUser.tutorProfileId) {
      myPrivateContactRef.current = {
        uid: tutorId,
        whatsappNumber: merged.whatsappNumber || myPrivateContactRef.current?.whatsappNumber || '',
        normalizedWhatsappNumber:
          merged.normalizedWhatsappNumber || myPrivateContactRef.current?.normalizedWhatsappNumber || '',
        facebookUrl: merged.facebookUrl ?? myPrivateContactRef.current?.facebookUrl ?? '',
        whatsappConsent: merged.whatsappConsent ?? myPrivateContactRef.current?.whatsappConsent ?? true,
        contactVisibility: merged.contactVisibility || myPrivateContactRef.current?.contactVisibility || 'authenticated'
      };
    }

    setTutors(prev => {
      const existsInList = prev.some(t => t.id === tutorId || t.uid === tutorId);
      if (existsInList) {
        return prev.map(t => (t.id === tutorId || t.uid === tutorId ? merged : t));
      }
      return [merged, ...prev];
    });
    if (selectedTutor?.id === tutorId) {
      setSelectedTutor(merged);
    }
    if (tutorId === currentUser.id || tutorId === currentUser.tutorProfileId) {
      setCurrentUser(prev => ({
        ...prev,
        name: merged.name || prev.name,
        avatar: merged.profilePhotoURL || merged.avatar || prev.avatar,
        whatsappNumber: merged.whatsappNumber || merged.phone || prev.whatsappNumber,
        phone: merged.whatsappNumber || merged.phone || prev.phone,
        facebookUrl: merged.facebookUrl ?? prev.facebookUrl,
        university: merged.university || prev.university,
        department: merged.department || prev.department,
        academicYear: merged.academicYear || prev.academicYear
      }));
    }

    try {
      await saveTutorProfileInFirestore(tutorId, merged);
    } catch (err: any) {
      setTutors(prevTutorsSnapshot);
      setSelectedTutor(prevSelectedTutorSnapshot);
      setCurrentUser(prevCurrentUserSnapshot);
      myPrivateContactRef.current = prevPrivateContactSnapshot;
      showToast(extractFriendlyErrorMessage(err, 'Failed to save tutor profile to Firestore.'), 'error');
      throw err;
    }
    showToast(merged.isPublished ? 'Tutor profile published & saved!' : 'Teaching profile saved!', 'success');
  };

  const loadTutorReviews = useCallback(async (tutorId: string): Promise<Review[]> => {
    if (!tutorId) return [];
    const remoteReviews = await fetchTutorReviewsFromFirestore(tutorId);
    reviewsCacheRef.current[tutorId] = remoteReviews;
    setTutors(prev =>
      prev.map(t => (t.id === tutorId || t.uid === tutorId ? { ...t, reviews: remoteReviews } : t))
    );
    setSelectedTutor(prev =>
      prev && (prev.id === tutorId || prev.uid === tutorId) ? { ...prev, reviews: remoteReviews } : prev
    );
    return remoteReviews;
  }, []);

  const submitTutorReview = async (
    tutorId: string,
    input: { rating: number; comment: string; classGrade: string; subjects: string[]; learnerRole: string }
  ) => {
    if (!firebaseUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Please sign in with Google to submit a star rating and review.', 'info');
      return;
    }

    const targetTutor =
      tutors.find(t => t.id === tutorId || t.uid === tutorId) ||
      (selectedTutor && (selectedTutor.id === tutorId || selectedTutor.uid === tutorId) ? selectedTutor : null);

    if (
      firebaseUser.uid === tutorId ||
      (targetTutor?.uid && firebaseUser.uid === targetTutor.uid)
    ) {
      showToast('You cannot review your own tutor profile.', 'error');
      return;
    }

    const cleanRating = Math.round(Number(input.rating));
    const cleanComment = input.comment.trim();
    if (cleanRating < 1 || cleanRating > 5) {
      showToast('Please select a star rating from 1 to 5.', 'error');
      return;
    }
    if (cleanComment.length < 10) {
      showToast('Please write at least 10 characters in your feedback.', 'error');
      return;
    }

    const existingReviews = targetTutor?.reviews || [];
    const wasEditing = existingReviews.some(r => r.learnerId === firebaseUser.uid || r.id === firebaseUser.uid);

    try {
      const res = await submitTutorReviewInFirestore(tutorId, {
        learnerId: firebaseUser.uid,
        learnerName: currentUser.name,
        learnerRole: input.learnerRole || (currentUser.learnerSubtype === 'student' ? 'Student' : 'Guardian'),
        learnerAvatar: currentUser.avatar,
        rating: cleanRating,
        comment: cleanComment,
        classGrade: input.classGrade,
        subjects: input.subjects
      });
      reviewsCacheRef.current[tutorId] = res.reviews;
      setTutors(prev =>
        prev.map(t =>
          t.id === tutorId || t.uid === tutorId
            ? { ...t, reviews: res.reviews, rating: res.rating, reviewCount: res.reviewCount }
            : t
        )
      );
      setSelectedTutor(prev =>
        prev && (prev.id === tutorId || prev.uid === tutorId)
          ? { ...prev, reviews: res.reviews, rating: res.rating, reviewCount: res.reviewCount }
          : prev
      );
      showToast(
        wasEditing ? 'Your review has been updated!' : 'Thank you! Your review has been published.',
        'success'
      );
    } catch (err: any) {
      showToast(extractFriendlyErrorMessage(err, 'Could not submit your review.'), 'error');
      throw err;
    }
  };

  const deleteTutorReview = async (tutorId: string) => {
    if (!firebaseUser) return;
    try {
      const res = await deleteTutorReviewInFirestore(tutorId, firebaseUser.uid);
      reviewsCacheRef.current[tutorId] = res.reviews;
      setTutors(prev =>
        prev.map(t =>
          t.id === tutorId || t.uid === tutorId
            ? { ...t, reviews: res.reviews, rating: res.rating, reviewCount: res.reviewCount }
            : t
        )
      );
      setSelectedTutor(prev =>
        prev && (prev.id === tutorId || prev.uid === tutorId)
          ? { ...prev, reviews: res.reviews, rating: res.rating, reviewCount: res.reviewCount }
          : prev
      );
      showToast('Your review was removed.', 'info');
    } catch (err: any) {
      showToast(extractFriendlyErrorMessage(err, 'Could not remove review.'), 'error');
      throw err;
    }
  };

  const saveLearnerProfile = async (profile: Partial<LearnerProfile>) => {
    if (!firebaseUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Please sign in with Google to save account settings.', 'info');
      return;
    }
    const uid = firebaseUser.uid;
    const division = profile.division || getDivisionByDistrict(profile.district || currentUser.district);
    const nextProfile: LearnerProfile = {
      uid,
      name: profile.name ?? currentUser.name,
      learnerType: profile.learnerType ?? currentUser.learnerSubtype ?? 'guardian',
      phone: profile.phone ?? currentUser.phone,
      whatsappNumber: profile.whatsappNumber ?? currentUser.whatsappNumber ?? currentUser.phone,
      facebookUrl: profile.facebookUrl ?? currentUser.facebookUrl,
      division,
      district: profile.district ?? currentUser.district,
      upazila: profile.upazila ?? currentUser.upazila,
      area: profile.area ?? currentUser.area,
      phoneVisibility: profile.phoneVisibility ?? currentUser.phoneVisibility,
      profileCompletion: 100
    };

    const prevLearnerSnapshot = learnerProfile;
    const prevCurrentUserSnapshot = currentUser;

    setLearnerProfile(nextProfile);
    setCurrentUser(prev => ({
      ...prev,
      name: nextProfile.name,
      learnerSubtype: nextProfile.learnerType,
      phone: nextProfile.phone,
      whatsappNumber: nextProfile.whatsappNumber,
      facebookUrl: nextProfile.facebookUrl,
      division: nextProfile.division,
      district: nextProfile.district,
      upazila: nextProfile.upazila,
      area: nextProfile.area,
      phoneVisibility: nextProfile.phoneVisibility
    }));

    try {
      await saveLearnerProfileInFirestore(firebaseUser.uid, nextProfile);
    } catch (err: any) {
      setLearnerProfile(prevLearnerSnapshot);
      setCurrentUser(prevCurrentUserSnapshot);
      showToast(extractFriendlyErrorMessage(err, 'Failed to save learner profile.'), 'error');
      throw err;
    }
    showToast('Account & contact settings saved!', 'success');
  };

  // -------------------------------------------------------------
  // Notifications, Reports, Verifications
  // -------------------------------------------------------------

  const markNotificationRead = async (id: string) => {
    if (!firebaseUser) return;
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: true } : n)));
    try {
      await markNotificationAsReadInFirestore(id);
    } catch (e) {
      console.warn('Notification read sync skipped:', e);
    }
  };

  const markAllNotificationsRead = async () => {
    if (!firebaseUser) return;
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    try {
      await markAllNotificationsAsReadInFirestore(firebaseUser.uid, currentRole === 'admin');
    } catch (e) {
      console.warn('All notifications read sync skipped:', e);
    }
  };

  const openAdminUserProfile = useCallback((uid: string) => {
    if (!uid) return;
    setInspectedAdminUserId(uid);
    setActiveView('admin');
  }, [setActiveView]);

  const handleNotificationClick = (notif: NotificationItem) => {
    markNotificationRead(notif.id);
    if (notif.actionView === 'user-profile' && notif.targetId) {
      if (currentRole === 'admin') {
        openAdminUserProfile(notif.targetId);
      } else {
        setActiveView('dashboard');
      }
      return;
    }
    if (notif.actionView === 'admin') {
      if (currentRole === 'admin' && notif.targetId) {
        const matchesUser =
          adminUsers.some(u => u.id === notif.targetId) ||
          adminLearnerProfiles.some(l => l.uid === notif.targetId) ||
          adminTutorProfiles.some(t => t.id === notif.targetId || t.uid === notif.targetId);
        if (matchesUser) {
          openAdminUserProfile(notif.targetId);
          return;
        }
      }
      setActiveView(currentRole === 'admin' ? 'admin' : 'dashboard');
      return;
    }
    if (notif.actionView === 'tuition-detail' && notif.targetId) {
      const post =
        tuitionPosts.find(p => p.id === notif.targetId) ||
        adminTuitionPosts.find(p => p.id === notif.targetId);
      if (post) {
        viewTuitionDetail(post);
        return;
      }
      fetchTuitionPostById(notif.targetId).then(fetched => {
        if (fetched) {
          viewTuitionDetail(fetched);
        } else {
          setActiveView(currentRole === 'admin' ? 'admin' : 'dashboard');
        }
      });
      return;
    }
    if (notif.actionView === 'tutor-detail' && notif.targetId) {
      const tutor =
        tutors.find(t => t.id === notif.targetId || t.uid === notif.targetId) ||
        adminTutorProfiles.find(t => t.id === notif.targetId || t.uid === notif.targetId);
      if (tutor) {
        viewTutorDetail(tutor);
        return;
      }
      fetchTutorProfileById(notif.targetId).then(fetched => {
        if (fetched) {
          viewTutorDetail(fetched);
        } else if (currentRole === 'admin' && notif.targetId) {
          openAdminUserProfile(notif.targetId);
        } else {
          setActiveView(currentRole === 'admin' ? 'admin' : 'dashboard');
        }
      });
      return;
    }
    setActiveView(currentRole === 'admin' ? 'admin' : 'dashboard');
  };
  handleNotificationClickRef.current = handleNotificationClick;

  const submitReport = async (report: Omit<ReportItem, 'id' | 'submittedAt' | 'status'>) => {
    if (!firebaseUser) {
      setAuthModalMode('login');
      setIsAuthModalOpen(true);
      showToast('Please sign in with Google to submit a safety report.', 'info');
      return;
    }
    try {
      const id = await submitReportInFirestore({ ...report, reportedById: firebaseUser.uid });
      const newReport: ReportItem = {
        ...report,
        id,
        reportedById: firebaseUser.uid,
        status: 'pending',
        submittedAt: new Date().toISOString().split('T')[0]
      };
      setReports(prev => [newReport, ...prev]);
      showToast('Report submitted to FeLoW WebStaR safety team.', 'success');
    } catch (err: any) {
      showToast(extractFriendlyErrorMessage(err, 'Could not submit report.'), 'error');
    }
  };

  const resolveReport = async (id: string) => {
    if (!firebaseUser) return;
    setReports(prev => prev.map(r => (r.id === id ? { ...r, status: 'resolved' } : r)));
    try {
      await resolveReportInFirestore(id);
      showToast('Report marked as resolved by administrator.', 'success');
    } catch (e) {
      console.warn('Resolve report sync skipped:', e);
    }
  };

  const approveVerification = async (queueId: string) => {
    if (!firebaseUser) return;
    const targetItem = verificationQueue.find(item => item.id === queueId);
    setVerificationQueue(prev => prev.map(item => (item.id === queueId ? { ...item, status: 'approved' } : item)));
    if (targetItem) {
      const badgeLabel =
        targetItem.verificationType === 'identity'
          ? 'Identity Verified'
          : targetItem.verificationType === 'institution'
          ? 'University Verified'
          : 'Qualification Verified';
      setTutors(prev =>
        prev.map(t =>
          t.id === targetItem.tutorId || t.uid === targetItem.tutorId
            ? {
                ...t,
                badges: Array.from(new Set([...(t.badges || []), badgeLabel])),
                verification: {
                  ...t.verification,
                  [targetItem.verificationType]: {
                    ...t.verification[targetItem.verificationType],
                    status: 'verified',
                    verifiedAt: new Date().toISOString()
                  }
                }
              }
            : t
        )
      );
    }
    try {
      await updateVerificationInFirestore(queueId, 'approved');
    } catch (err: any) {
      showToast(extractFriendlyErrorMessage(err, 'Failed to approve verification.'), 'error');
      return;
    }
    showToast('Tutor document approved! Verification badge issued to profile.', 'success');
  };

  const rejectVerification = async (queueId: string, reason: string) => {
    if (!firebaseUser) return;
    const targetItem = verificationQueue.find(item => item.id === queueId);
    setVerificationQueue(prev =>
      prev.map(item => (item.id === queueId ? { ...item, status: 'rejected', rejectionReason: reason } : item))
    );
    if (targetItem) {
      setTutors(prev =>
        prev.map(t =>
          t.id === targetItem.tutorId || t.uid === targetItem.tutorId
            ? {
                ...t,
                verification: {
                  ...t.verification,
                  [targetItem.verificationType]: {
                    ...t.verification[targetItem.verificationType],
                    status: 'unverified'
                  }
                }
              }
            : t
        )
      );
    }
    try {
      await updateVerificationInFirestore(queueId, 'rejected', reason);
    } catch (err: any) {
      showToast(extractFriendlyErrorMessage(err, 'Failed to reject verification.'), 'error');
      return;
    }
    showToast('Document rejected and feedback notification sent to tutor.', 'info');
  };

  const submitNewVerificationDoc = async (
    tutorId: string,
    type: 'identity' | 'institution' | 'qualification',
    docName: string,
    docUrl?: string
  ) => {
    if (!firebaseUser) return;
    try {
      const firestoreId = await submitVerificationInFirestore({
        tutorId: firebaseUser.uid,
        tutorName: currentUser.name,
        university: myTutorProfile?.university || currentUser.university || 'Submitted Institution',
        verificationType: type,
        documentName: docName,
        documentUrl: docUrl
      });
      const newItem: VerificationQueueItem = {
        id: firestoreId,
        tutorId: firebaseUser.uid,
        tutorName: currentUser.name,
        university: myTutorProfile?.university || currentUser.university || 'Submitted Institution',
        verificationType: type,
        documentName: docName,
        documentUrl: docUrl,
        submittedAt: new Date().toISOString().split('T')[0],
        status: 'pending'
      };
      setVerificationQueue(prev => [newItem, ...prev]);
      setTutors(prev =>
        prev.map(t =>
          t.id === tutorId || t.uid === tutorId
            ? {
                ...t,
                verification: {
                  ...t.verification,
                  [type]: { ...t.verification[type], status: 'pending' }
                }
              }
            : t
        )
      );
      showToast('Document submitted for admin verification audit.', 'success');
    } catch (err: any) {
      showToast(extractFriendlyErrorMessage(err, 'Could not submit verification document.'), 'error');
      throw err;
    }
  };

  // -------------------------------------------------------------
  // Firebase Google-Only Auth Actions
  // -------------------------------------------------------------

  const loginWithGoogleUser = async (
    intendedRole: 'learner' | 'tutor' = 'learner',
    learnerSubtype: 'student' | 'guardian' = 'guardian'
  ) => {
    try {
      const { fbUser, isNewUser, needsTutorOnboarding } = await loginWithGooglePopup(intendedRole, learnerSubtype);
      trackAnalyticsEvent(isNewUser ? 'sign_up' : 'login', {
        method: 'google',
        role: intendedRole
      });
      const [isUserAdmin, remoteAccount, remoteLearner, remoteTutor, remotePrivateContact] = await Promise.all([
        isAdminUserInFirestore(fbUser.uid, fbUser.email, fbUser.emailVerified),
        fetchUserAccountFromFirestore(fbUser.uid),
        fetchLearnerProfileFromFirestore(fbUser.uid),
        fetchTutorProfileById(fbUser.uid),
        fetchTutorContactDetails(fbUser.uid)
      ]);
      myPrivateContactRef.current = remotePrivateContact;
      if (remoteLearner) setLearnerProfile(remoteLearner);

      try {
        localStorage.setItem(`felow_portal_role_${fbUser.uid}`, intendedRole);
      } catch {
        // ignore storage access issues
      }

      const role: UserRole = isUserAdmin ? 'admin' : intendedRole;

      let registeredTutor = remoteTutor;
      if (intendedRole === 'tutor' && !registeredTutor) {
        try {
          registeredTutor = await ensureTutorProfileRegisteredInFirestore(fbUser.uid, {
            name: remoteAccount?.name || fbUser.displayName || 'Tutor',
            photoURL: remoteAccount?.avatar || fbUser.photoURL || undefined,
            division: remoteAccount?.division || 'Dhaka',
            district: remoteAccount?.district || 'Dhaka',
            area: remoteAccount?.area || 'Dhanmondi'
          });
        } catch (regErr) {
          console.warn('Could not verify registered tutor profile on login:', regErr);
        }
      }

      if (registeredTutor) {
        const enrichedTutor: TutorProfile = {
          ...registeredTutor,
          whatsappNumber: remotePrivateContact?.whatsappNumber || registeredTutor.whatsappNumber || '',
          normalizedWhatsappNumber:
            remotePrivateContact?.normalizedWhatsappNumber || registeredTutor.normalizedWhatsappNumber || '',
          facebookUrl: remotePrivateContact?.facebookUrl || registeredTutor.facebookUrl || '',
          whatsappConsent: remotePrivateContact?.whatsappConsent ?? registeredTutor.whatsappConsent ?? false,
          contactVisibility: remotePrivateContact?.contactVisibility || registeredTutor.contactVisibility || 'authenticated'
        };
        setTutors(prev => {
          const exists = prev.some(t => t.id === enrichedTutor.id || t.uid === fbUser.uid);
          if (exists) {
            return prev.map(t => (t.id === enrichedTutor.id || t.uid === fbUser.uid ? enrichedTutor : t));
          }
          return [enrichedTutor, ...prev];
        });
      }

      setCurrentUser(prev => ({
        ...prev,
        id: fbUser.uid,
        name: remoteAccount?.name || fbUser.displayName || 'FeLoW WebStaR User',
        email: fbUser.email || '',
        phone: remotePrivateContact?.whatsappNumber || remoteAccount?.phone || fbUser.phoneNumber || '',
        whatsappNumber:
          remotePrivateContact?.whatsappNumber || remoteAccount?.whatsappNumber || fbUser.phoneNumber || '',
        facebookUrl: remotePrivateContact?.facebookUrl || remoteAccount?.facebookUrl || '',
        role,
        availableRoles: isUserAdmin
          ? ['admin', 'learner', 'tutor']
          : Array.from(new Set([...(remoteAccount?.availableRoles || [role]), role])),
        learnerSubtype: remoteAccount?.learnerSubtype || learnerSubtype,
        avatar: remoteAccount?.avatar || fbUser.photoURL || DEFAULT_PLACEHOLDER_AVATAR,
        division: remoteAccount?.division || 'Dhaka',
        district: remoteAccount?.district || 'Dhaka',
        upazila: remoteAccount?.upazila || '',
        area: remoteAccount?.area || 'Dhanmondi',
        tutorProfileId: fbUser.uid
      }));
      setCurrentRole(role);

      if (role === 'tutor' && (needsTutorOnboarding || !registeredTutor || !registeredTutor.isPublished)) {
        showToast('Signed in with Google! Complete your tutor profile setup to publish.', 'info');
        setActiveView('tutor-onboarding');
      } else {
        showToast('Signed in with Google successfully!', 'success');
        setActiveView(role === 'admin' ? 'admin' : 'dashboard');
      }
    } catch (err: any) {
      showToast(extractFriendlyErrorMessage(err, 'Google Sign-In failed.'), 'error');
      throw err;
    }
  };

  const logoutUser = async () => {
    try {
      await logout();
      myPrivateContactRef.current = null;
      reviewsCacheRef.current = {};
      setLearnerProfile(null);
      setCurrentUser(GUEST_USER);
      setCurrentRole('learner');
      setApplications([]);
      setInvitations([]);
      setNotifications([]);
      setVerificationQueue([]);
      setReports([]);
      setAdminUsers([]);
      setAdminLearnerProfiles([]);
      setAdminTutorProfiles([]);
      setAdminTuitionPosts([]);
      setAdminTutorOfferPosts([]);
      setInspectedAdminUserId(null);
      setSavedTutorIds([]);
      setSavedTuitionIds([]);
      setComparisonTutorIds([]);
      setEditingTuition(null);
      setEditingTutorOffer(null);
      setIsPostTuitionOpen(false);
      setIsApplyModalOpen(false);
      showToast('Signed out of FeLoW WebStaR.', 'info');
      setActiveView('landing');
    } catch (err: any) {
      showToast(err.message || 'Logout failed.', 'error');
    }
  };

  const deleteMyAccount = async () => {
    const uidToDelete = firebaseUser?.uid || currentUser.id;
    try {
      if (firebaseUser) {
        await deleteUserAccountFromFirebase();
      }
      myPrivateContactRef.current = null;
      reviewsCacheRef.current = {};
      setLearnerProfile(null);
      setCurrentUser(GUEST_USER);
      setCurrentRole('learner');
      setTutors(prev => prev.filter(t => t.id !== uidToDelete && t.uid !== uidToDelete));
      setTuitionPosts(prev => prev.filter(p => p.learnerId !== uidToDelete));
      setTutorOfferPosts(prev => prev.filter(o => o.tutorId !== uidToDelete));
      setSelectedTutor(prev => (prev && (prev.id === uidToDelete || prev.uid === uidToDelete) ? null : prev));
      setSelectedTuition(prev => (prev && prev.learnerId === uidToDelete ? null : prev));
      setApplications([]);
      setInvitations([]);
      setNotifications([]);
      setVerificationQueue([]);
      setReports([]);
      setAdminUsers([]);
      setAdminLearnerProfiles([]);
      setAdminTutorProfiles([]);
      setAdminTuitionPosts([]);
      setAdminTutorOfferPosts([]);
      setInspectedAdminUserId(null);
      setSavedTutorIds([]);
      setSavedTuitionIds([]);
      setComparisonTutorIds([]);
      setEditingTuition(null);
      setEditingTutorOffer(null);
      setIsPostTuitionOpen(false);
      setIsApplyModalOpen(false);
      setActiveView('landing');
      showToast('Your account and personal data have been permanently deleted.', 'success');
    } catch (err: any) {
      showToast(extractFriendlyErrorMessage(err, 'Could not delete account. Please try again.'), 'error');
      throw err;
    }
  };

  const adminDeleteUser = async (targetUid: string, _displayName?: string) => {
    try {
      await adminDeleteUserAccountInFirestore(targetUid);
      setTutors(prev => prev.filter(t => t.id !== targetUid && t.uid !== targetUid));
      setTuitionPosts(prev => prev.filter(p => p.learnerId !== targetUid));
      setTutorOfferPosts(prev => prev.filter(o => o.tutorId !== targetUid));
      setAdminUsers(prev => prev.filter(u => u.id !== targetUid));
      setAdminTutorProfiles(prev => prev.filter(t => t.id !== targetUid && t.uid !== targetUid));
      setAdminLearnerProfiles(prev => prev.filter(l => l.uid !== targetUid));
      setAdminTuitionPosts(prev => prev.filter(p => p.learnerId !== targetUid));
      setAdminTutorOfferPosts(prev => prev.filter(o => o.tutorId !== targetUid));
      setVerificationQueue(prev => prev.filter(v => v.tutorId !== targetUid));
      setApplications(prev => prev.filter(a => a.tutorId !== targetUid && a.learnerId !== targetUid));
      setInvitations(prev => prev.filter(i => i.tutorId !== targetUid && i.learnerId !== targetUid));
      setReports(prev => prev.filter(r => r.reportedById !== targetUid && r.targetId !== targetUid));
      setSelectedTutor(prev => (prev && (prev.id === targetUid || prev.uid === targetUid) ? null : prev));
      setSelectedTuition(prev => (prev && prev.learnerId === targetUid ? null : prev));
      setInspectedAdminUserId(prev => (prev === targetUid ? null : prev));
      showToast('User deleted successfully', 'success');
    } catch (err: any) {
      showToast(
        extractFriendlyErrorMessage(err, 'Could not delete user account. Please try again.'),
        'error'
      );
      throw err;
    }
  };

  const uploadTutorDoc = async (
    file: File,
    onProgress?: (info: UploadProgressInfo) => void
  ): Promise<string> => {
    if (!firebaseUser) {
      throw new Error('Please sign in with Google to upload verification documents.');
    }
    try {
      const url = await uploadDocumentToStorage(firebaseUser.uid, file, onProgress);
      if (!url) {
        throw new Error('Document upload did not return a download URL.');
      }
      showToast('Document uploaded!', 'success');
      return url;
    } catch (err: any) {
      const msg = extractFriendlyErrorMessage(err, 'Document upload failed.');
      showToast(msg, 'error');
      throw new Error(msg);
    }
  };

  const uploadTutorAvatar = async (
    file: File,
    onProgress?: (info: UploadProgressInfo) => void
  ): Promise<string> => {
    if (!firebaseUser) {
      throw new Error('Please sign in with Google to upload a profile photo.');
    }
    const uid = firebaseUser.uid;
    const previousAvatar =
      myTutorProfile?.profilePhotoURL || myTutorProfile?.avatar || currentUser.avatar || '';
    try {
      const url = await uploadAvatarToStorage(uid, file, onProgress);
      onProgress?.({
        progress: 96,
        bytesTransferred: file.size,
        totalBytes: file.size,
        stage: 'saving'
      });
      await persistUserAvatarInFirestore(uid, url, previousAvatar);
      onProgress?.({
        progress: 100,
        bytesTransferred: file.size,
        totalBytes: file.size,
        stage: 'saving'
      });

      setCurrentUser(prev => ({
        ...prev,
        avatar: url
      }));
      setTutors(prev =>
        prev.map(t =>
          t.id === uid || t.uid === uid
            ? { ...t, avatar: url, profilePhotoURL: url }
            : t
        )
      );
      setSelectedTutor(prev =>
        prev && (prev.id === uid || prev.uid === uid)
          ? { ...prev, avatar: url, profilePhotoURL: url }
          : prev
      );
      setAdminTutorProfiles(prev =>
        prev.map(t =>
          t.id === uid || t.uid === uid
            ? { ...t, avatar: url, profilePhotoURL: url }
            : t
        )
      );
      setAdminUsers(prev =>
        prev.map(u => (u.id === uid ? { ...u, avatar: url } : u))
      );

      showToast('Profile photo uploaded and saved!', 'success');
      return url;
    } catch (err: any) {
      const msg = extractFriendlyErrorMessage(err, 'Profile photo upload failed.');
      showToast(msg, 'error');
      throw new Error(msg);
    }
  };

  const uploadProfileAvatar = uploadTutorAvatar;

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        t,
        currentUser,
        currentRole,
        learnerProfile,
        authPortalChoice,
        setAuthPortalChoice,
        openLoginForPortal,
        activeView,
        setActiveView,
        directoryTab,
        setDirectoryTab,
        districtFilter,
        setDistrictFilter,
        mobileDetailOpen,
        setMobileDetailOpen,
        searchQuery,
        setSearchQuery,
        tutors,
        tuitionPosts,
        tutorOfferPosts,
        applications,
        invitations,
        tutorProfileViews,
        verificationQueue,
        notifications,
        reports,
        adminUsers,
        adminLearnerProfiles,
        adminTutorProfiles,
        adminTuitionPosts,
        adminTutorOfferPosts,
        inspectedAdminUserId,
        setInspectedAdminUserId,
        openAdminUserProfile,
        marketplaceStats,
        isMarketplaceStatsLoaded,
        hasMarketplaceStatsDoc,
        isMarketplaceLoading,
        browserNotifPermission,
        isPushEnabled,
        isPushBusy,
        refreshPushStatus,
        requestBrowserNotifications,
        disableBrowserNotifications,
        savedTutorIds,
        toggleSaveTutor,
        savedTuitionIds,
        toggleSaveTuition,
        comparisonTutorIds,
        toggleComparisonTutor,
        clearComparison,
        selectedTutor,
        setSelectedTutor,
        viewTutorDetail,
        selectedTuition,
        setSelectedTuition,
        viewTuitionDetail,
        editingTuition,
        setEditingTuition,
        editingTutorOffer,
        setEditingTutorOffer,
        openCreateTuitionModal,
        openEditTuitionModal,
        openEditTutorOfferModal,
        isPostTuitionOpen,
        setIsPostTuitionOpen,
        isApplyModalOpen,
        setIsApplyModalOpen,
        isComparisonModalOpen,
        setIsComparisonModalOpen,
        isAuthModalOpen,
        setIsAuthModalOpen,
        authModalMode,
        setAuthModalMode,
        isTutorSearchOpen,
        setIsTutorSearchOpen,
        isUserManualOpen,
        setIsUserManualOpen,
        postNewTuition,
        updateTuitionPost,
        updateTuitionPostStatus,
        deleteTuitionPost,
        postNewTutorOffer,
        updateTutorOfferPost,
        updateTutorOfferPostStatus,
        deleteTutorOfferPost,
        transferTuitionPostToTutorOffer,
        submitApplication,
        withdrawApplication,
        updateApplicationStatus,
        sendInvitation,
        respondToInvitation,
        updateTutorProfile,
        loadTutorReviews,
        submitTutorReview,
        deleteTutorReview,
        saveLearnerProfile,
        hasAppliedToPost,
        getUserApplicationForPost,
        canViewTutorWhatsApp,
        canViewLearnerWhatsApp,
        getTutorContactInfo,
        getTuitionPrivateContact,
        markNotificationRead,
        markAllNotificationsRead,
        handleNotificationClick,
        submitReport,
        resolveReport,
        approveVerification,
        rejectVerification,
        submitNewVerificationDoc,
        isFirebaseConnected,
        isAuthReady,
        isAuthenticated,
        firebaseUser,
        needsTutorProfileSetup,
        myTutorProfile,
        loginWithGoogleUser,
        logoutUser,
        deleteMyAccount,
        adminDeleteUser,
        uploadTutorDoc,
        uploadTutorAvatar,
        uploadProfileAvatar,
        toast,
        showToast
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
