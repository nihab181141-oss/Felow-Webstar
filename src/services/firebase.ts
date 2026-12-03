import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  deleteUser,
  reauthenticateWithPopup,
  User as FirebaseUser
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  Firestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  collection,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  increment,
  serverTimestamp,
  writeBatch,
  getDocFromServer,
  QueryDocumentSnapshot,
  DocumentSnapshot,
  DocumentData,
  Timestamp
} from 'firebase/firestore';
import {
  getStorage,
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
  UploadTaskSnapshot
} from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  UserAccount,
  TutorProfile,
  TutorPrivateContact,
  Review,
  LearnerProfile,
  TuitionPost,
  TuitionPostStatus,
  TutorOfferPost,
  TutorOfferPostStatus,
  CurriculumMedium,
  TuitionType,
  Application,
  Invitation,
  NotificationItem,
  ReportItem,
  UserRole,
  ApplicationStatus,
  MarketplaceStats,
  calculateTutorCompleteness,
  calculateLearnerCompleteness,
  isTutorProfileMandatoryComplete,
  isPlaceholderAvatar,
  DEFAULT_PLACEHOLDER_AVATAR
} from '../types';
import { getDivisionByDistrict } from '../data/bangladeshData';
import { normalizeBdPhoneForWhatsApp, sanitizeFacebookUrl } from '../utils/contactLinks';
import {
  prepareAvatarImageFile,
  prepareDocumentFileForUpload,
  fileToCompactAvatarDataUrl,
  fileToCompactDocumentDataUrl
} from '../utils/imageUpload';
import { computeMarketplaceAudienceCounts } from '../utils/marketplaceCounts';
import {
  collectHiddenAdminUids,
  isHiddenAdminAccount,
  isHiddenAdminEmail,
  isHiddenAdminName
} from '../utils/adminVisibility';

// Initialize Firebase
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

/* CRITICAL: The app will break without firestoreDatabaseId passed here */
function initFirestoreInstance(): Firestore {
  try {
    return initializeFirestore(
      app,
      typeof window !== 'undefined'
        ? { experimentalForceLongPolling: true, ignoreUndefinedProperties: true }
        : { ignoreUndefinedProperties: true },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = initFirestoreInstance();
export const auth = getAuth(app);
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function extractFriendlyErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.error) {
        const msg = String(parsed.error);
        if (msg.includes('Missing or insufficient permissions') || msg.includes('PERMISSION_DENIED')) {
          return 'Permission denied by database security rules. Please verify your signed-in account and required fields.';
        }
        return msg;
      }
    } catch {
      // fall through
    }
  }
  if (raw.includes('Missing or insufficient permissions') || raw.includes('PERMISSION_DENIED')) {
    return 'Permission denied by security rules. Please ensure you are signed in with a verified Google account.';
  }
  return raw;
}

export async function isAdminUserInFirestore(
  uid: string,
  email?: string | null,
  emailVerified?: boolean
): Promise<boolean> {
  if (email === 'nihabalmahjabin@gmail.com' && emailVerified === true) {
    return true;
  }
  if (!uid) return false;
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export function toIsoDateString(val: unknown, fallback = ''): string {
  if (!val) return fallback;
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return fallback;
}

function stripUndefined<T extends Record<string, any>>(obj: T): Record<string, any> {
  const cleaned: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      cleaned[k] = v;
    }
  }
  return cleaned;
}

const DATA_AVATAR_RE = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const DATA_VERIFICATION_DOC_RE = /^data:(image\/(jpeg|jpg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/i;

const ALLOWED_TUTOR_PROFILE_DOC_KEYS = new Set([
  'uid', 'name', 'gender', 'avatar', 'profilePhotoURL', 'headline', 'bio', 'experienceSummary',
  'university', 'degree', 'department', 'academicYear', 'semester', 'passingYear', 'gpa',
  'schoolName', 'collegeName', 'sscGpa', 'hscGpa', 'achievements', 'division', 'district',
  'upazila', 'preferredAreas', 'mediums', 'classes', 'subjects', 'tuitionTypes',
  'expectedSalaryMin', 'expectedSalaryMax', 'daysPerWeek', 'experienceYears',
  'verification', 'badges', 'rating', 'reviewCount', 'completedTuitionsCount',
  'isFeatured', 'whatsappPublic', 'whatsappConsent', 'profileVisibility',
  'contactVisibility', 'isPublished', 'availability', 'teachingStyleSummary',
  'profileCompletion', 'createdAt', 'updatedAt'
]);

function isValidExistingCreatedAt(val: unknown): boolean {
  return (
    val instanceof Timestamp ||
    (typeof val === 'string' && val.trim().length > 0 && val.trim().length <= 40)
  );
}

function sanitizePublicAvatarField(val?: string | null): string {
  const trimmed = (val || '').trim();
  if (!trimmed || isPlaceholderAvatar(trimmed)) return '';
  if (/^data:/i.test(trimmed)) {
    return DATA_AVATAR_RE.test(trimmed) && trimmed.length <= 250000 ? trimmed : '';
  }
  return trimmed.slice(0, 2048);
}

function sanitizeHttpOnlyAvatarField(val?: string | null): string {
  const trimmed = (val || '').trim();
  if (!trimmed || isPlaceholderAvatar(trimmed) || /^data:/i.test(trimmed)) return '';
  return trimmed.slice(0, 2048);
}

function sanitizeVerificationDocField(val?: string | null): string | undefined {
  const trimmed = (val || '').trim();
  if (!trimmed) return undefined;
  if (/^data:/i.test(trimmed)) {
    return DATA_VERIFICATION_DOC_RE.test(trimmed) && trimmed.length <= 380000 ? trimmed : undefined;
  }
  return trimmed.slice(0, 2048);
}

function withPromiseTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

// Test connection on boot
export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('unavailable') || message.includes('offline')) {
      try {
        await new Promise(resolve => setTimeout(resolve, 600));
        await getDocFromServer(doc(db, 'test', 'connection'));
        return true;
      } catch {
        console.warn('Firestore operating with offline/local fallback until backend is reachable.');
      }
    }
    return false;
  }
}

// -------------------------------------------------------------
// Authentication & User Record Services (Google-Only Auth)
// -------------------------------------------------------------

export function mapGoogleAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing login. Please try again.';
    case 'auth/popup-blocked':
      return 'Browser blocked the Google sign-in popup. Please allow popups for this site and retry.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in request was superseded by another popup attempt.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email under an earlier sign-in method. Please contact support if migration assistance is needed.';
    case 'auth/network-request-failed':
      return 'Network error during Google authentication. Please check your internet connection.';
    case 'auth/unauthorized-domain':
      return 'This domain is not yet authorized in Firebase Authentication settings.';
    default:
      return error instanceof Error ? error.message : 'Google Sign-In failed. Please try again.';
  }
}

export interface GoogleLoginResult {
  fbUser: FirebaseUser;
  isNewUser: boolean;
  needsTutorOnboarding: boolean;
}

export async function loginWithGooglePopup(
  intendedRole: 'learner' | 'tutor' = 'learner',
  learnerSubtype: 'student' | 'guardian' = 'guardian'
): Promise<GoogleLoginResult> {
  let fbUser: FirebaseUser;
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    fbUser = cred.user;
  } catch (err) {
    throw new Error(mapGoogleAuthError(err));
  }

  const userRef = doc(db, 'users', fbUser.uid);
  const safeRole: 'learner' | 'tutor' = intendedRole === 'tutor' ? 'tutor' : 'learner';
  const safeDisplayName = (fbUser.displayName || 'FeLoW WebStaR User').trim().slice(0, 128) || 'FeLoW WebStaR User';
  const safeEmail = (fbUser.email || '').trim().slice(0, 128);
  const safePhone = (fbUser.phoneNumber || '').trim().slice(0, 32);
  const safePhotoUrl = sanitizePublicAvatarField(fbUser.photoURL);
  const isHiddenAdminLogin = isHiddenAdminEmail(fbUser.email);
  let isNewUser = false;
  let needsTutorOnboarding = false;

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      isNewUser = true;
      await setDoc(userRef, {
        uid: fbUser.uid,
        name: safeDisplayName,
        email: safeEmail,
        phone: safePhone,
        whatsappNumber: safePhone,
        photoURL: safePhotoUrl,
        activeRole: isHiddenAdminLogin ? 'admin' : safeRole,
        availableRoles: isHiddenAdminLogin ? ['admin'] : [safeRole],
        learnerSubtype,
        division: 'Dhaka',
        district: 'Dhaka',
        area: 'Dhanmondi',
        phoneVisibility: false,
        accountStatus: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      if (!isHiddenAdminLogin) {
        if (safeRole === 'learner') {
          await setDoc(doc(db, 'learnerProfiles', fbUser.uid), {
            uid: fbUser.uid,
            name: safeDisplayName,
            learnerType: learnerSubtype,
            phone: safePhone,
            whatsappNumber: safePhone,
            division: 'Dhaka',
            district: 'Dhaka',
            area: 'Dhanmondi',
            phoneVisibility: false,
            profileCompletion: 60,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        } else {
          needsTutorOnboarding = true;
          await ensureTutorProfileRegisteredInFirestore(fbUser.uid, {
            name: safeDisplayName,
            photoURL: safePhotoUrl,
            division: 'Dhaka',
            district: 'Dhaka',
            area: 'Dhanmondi'
          });
        }

        const roleLabel =
          safeRole === 'tutor' ? 'Tutor' : learnerSubtype === 'student' ? 'Student' : 'Guardian';
        await notifyAdminsInFirestore({
          title: `New ${roleLabel} Signed Up`,
          message: `${safeDisplayName} (${safeEmail || 'Google account'}) created a ${roleLabel} account.`,
          type: 'system',
          actionView: 'user-profile',
          targetId: fbUser.uid
        }).catch(() => undefined);
      }
    } else {
      // Keep Tutor and Student/Guardian sessions strictly separated by the chosen login portal,
      // even when signing in with the same Google email.
      const existingData = snap.data();
      const updates: Record<string, any> = {};
      if (!existingData.name && safeDisplayName) updates.name = safeDisplayName;
      if (!existingData.photoURL && safePhotoUrl) updates.photoURL = safePhotoUrl;

      if (isHiddenAdminLogin) {
        if (existingData.activeRole !== 'admin') {
          updates.activeRole = 'admin';
        }
        const curAvail = Array.isArray(existingData.availableRoles) ? existingData.availableRoles : [];
        if (!curAvail.includes('admin')) {
          updates.availableRoles = ['admin'];
        }
      } else {
        const currentRoles: string[] = Array.isArray(existingData.availableRoles)
          ? existingData.availableRoles.filter((r: string) => r === 'learner' || r === 'tutor')
          : ['learner'];

        if (existingData.activeRole !== safeRole) {
          updates.activeRole = safeRole;
        }
        if (!currentRoles.includes(safeRole)) {
          updates.availableRoles = Array.from(new Set([...currentRoles, safeRole]));
        }
        if (safeRole === 'learner' && existingData.learnerSubtype !== learnerSubtype) {
          updates.learnerSubtype = learnerSubtype;
        }
      }

      if (!(existingData.createdAt instanceof Timestamp)) {
        updates.createdAt = serverTimestamp();
      }
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = serverTimestamp();
        await updateDoc(userRef, updates);
      }

      if (!isHiddenAdminLogin) {
        if (safeRole === 'learner') {
          const learnerSnap = await getDoc(doc(db, 'learnerProfiles', fbUser.uid));
          if (!learnerSnap.exists()) {
            await setDoc(doc(db, 'learnerProfiles', fbUser.uid), {
              uid: fbUser.uid,
              name: existingData.name || safeDisplayName,
              learnerType: learnerSubtype,
              phone: existingData.phone || safePhone,
              whatsappNumber: existingData.whatsappNumber || safePhone,
              division: existingData.division || 'Dhaka',
              district: existingData.district || 'Dhaka',
              area: existingData.area || 'Dhanmondi',
              phoneVisibility: existingData.phoneVisibility ?? false,
              profileCompletion: 60,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
          }
        } else {
          const registeredTutor = await ensureTutorProfileRegisteredInFirestore(fbUser.uid, {
            name: existingData.name || safeDisplayName,
            photoURL: existingData.photoURL || safePhotoUrl,
            division: existingData.division || 'Dhaka',
            district: existingData.district || 'Dhaka',
            area: existingData.area || 'Dhanmondi'
          });
          if (!registeredTutor || registeredTutor.isPublished !== true) {
            needsTutorOnboarding = true;
          }
        }
      }
    }
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `users/${fbUser.uid}`);
  }

  if (fbUser.emailVerified && !isHiddenAdminLogin) {
    void syncMarketplaceUserRoleInFirestore(
      fbUser.uid,
      safeRole === 'tutor' ? { markTutor: true } : { learnerSubtype }
    );
  }

  return { fbUser, isNewUser, needsTutorOnboarding };
}

export function mapUserAccountDoc(
  docSnap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>
): UserAccount {
  const data = docSnap.data() || {};
  return {
    id: docSnap.id,
    name: data.name || '',
    email: data.email || '',
    phone: data.phone || '',
    whatsappNumber: data.whatsappNumber || data.phone || '',
    facebookUrl: data.facebookUrl || '',
    role: (data.activeRole as UserRole) || 'learner',
    availableRoles: Array.isArray(data.availableRoles)
      ? data.availableRoles
      : [(data.activeRole as UserRole) || 'learner'],
    learnerSubtype: data.learnerSubtype || 'guardian',
    avatar: data.photoURL || '',
    division: data.division || 'Dhaka',
    district: data.district || 'Dhaka',
    upazila: data.upazila || '',
    area: data.area || 'Dhanmondi',
    phoneVisibility: data.phoneVisibility ?? false,
    createdAt: toIsoDateString(data.createdAt),
    updatedAt: toIsoDateString(data.updatedAt)
  };
}

export async function fetchUserAccountFromFirestore(uid: string): Promise<Partial<UserAccount> | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapUserAccountDoc(snap);
  } catch (err) {
    console.warn(`fetchUserAccountFromFirestore warning (${path}):`, err);
    return null;
  }
}

export async function updateUserRoleSettingsInFirestore(
  uid: string,
  activeRole: UserRole,
  availableRoles: UserRole[]
): Promise<void> {
  const path = `users/${uid}`;
  const filteredRoles = availableRoles.filter(r => r === 'learner' || r === 'tutor');
  const safeActiveRole: 'learner' | 'tutor' = activeRole === 'tutor' ? 'tutor' : 'learner';
  const finalRoles = filteredRoles.length > 0 ? filteredRoles : [safeActiveRole];
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existingData = snap.data() || {};
      if (existingData.activeRole === 'admin' || isHiddenAdminEmail(existingData.email)) {
        return;
      }
      await updateDoc(userRef, {
        activeRole: safeActiveRole,
        availableRoles: finalRoles,
        ...(existingData.createdAt instanceof Timestamp ? {} : { createdAt: serverTimestamp() }),
        updatedAt: serverTimestamp()
      });
    } else if (auth.currentUser && auth.currentUser.uid === uid) {
      await setDoc(userRef, {
        uid,
        name: (auth.currentUser.displayName || 'FeLoW WebStaR User').trim().slice(0, 128),
        email: (auth.currentUser.email || '').trim().slice(0, 128),
        phone: (auth.currentUser.phoneNumber || '').trim().slice(0, 32),
        whatsappNumber: (auth.currentUser.phoneNumber || '').trim().slice(0, 32),
        photoURL: (auth.currentUser.photoURL || '').trim().slice(0, 512),
        activeRole: safeActiveRole,
        availableRoles: finalRoles,
        learnerSubtype: 'guardian',
        division: 'Dhaka',
        district: 'Dhaka',
        area: 'Dhanmondi',
        phoneVisibility: false,
        accountStatus: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function logout(): Promise<void> {
  await signOut(auth);
}

// -------------------------------------------------------------
// Learner & Tutor Profile CRUD
// -------------------------------------------------------------

export async function saveLearnerProfileInFirestore(
  uid: string,
  profile: Partial<LearnerProfile>
): Promise<void> {
  const path = `learnerProfiles/${uid}`;
  const cleanName = profile.name !== undefined ? profile.name.trim().slice(0, 128) : undefined;
  const cleanPhone = profile.phone !== undefined ? profile.phone.trim().slice(0, 32) : undefined;
  const cleanWa = profile.whatsappNumber !== undefined ? profile.whatsappNumber.trim().slice(0, 32) : undefined;
  const cleanFb =
    profile.facebookUrl !== undefined
      ? (profile.facebookUrl.trim() ? sanitizeFacebookUrl(profile.facebookUrl) || '' : '').slice(0, 512)
      : undefined;
  const cleanArea = profile.area !== undefined ? profile.area.trim().slice(0, 128) : undefined;
  const cleanDistrict = profile.district !== undefined ? profile.district.trim().slice(0, 64) : undefined;
  const cleanDivision = profile.division !== undefined ? profile.division.trim().slice(0, 64) : undefined;
  const cleanUpazila = profile.upazila !== undefined ? profile.upazila.trim().slice(0, 64) : undefined;

  const sanitizedInput: Partial<LearnerProfile> = {
    learnerType: profile.learnerType,
    name: cleanName,
    phone: cleanPhone,
    whatsappNumber: cleanWa,
    facebookUrl: cleanFb,
    division: cleanDivision,
    district: cleanDistrict,
    upazila: cleanUpazila,
    area: cleanArea,
    phoneVisibility: profile.phoneVisibility
  };

  const completion = calculateLearnerCompleteness(sanitizedInput);
  try {
    const lpRef = doc(db, 'learnerProfiles', uid);
    const existingSnap = await getDoc(lpRef);
    const payload = stripUndefined({
      ...sanitizedInput,
      uid,
      learnerType: sanitizedInput.learnerType || existingSnap.data()?.learnerType || 'guardian',
      district: sanitizedInput.district || existingSnap.data()?.district || 'Dhaka',
      profileCompletion: completion,
      updatedAt: serverTimestamp(),
      ...(existingSnap.exists() ? {} : { createdAt: serverTimestamp() })
    });
    if (existingSnap.exists()) {
      delete payload.uid;
      if (existingSnap.data()?.createdAt instanceof Timestamp) {
        delete payload.createdAt;
      } else {
        payload.createdAt = serverTimestamp();
      }
      await updateDoc(lpRef, payload);
    } else {
      await setDoc(lpRef, payload);
      if (auth.currentUser?.email !== 'nihabalmahjabin@gmail.com') {
        const roleLabel = sanitizedInput.learnerType === 'student' ? 'Student' : 'Guardian';
        await notifyAdminsInFirestore({
          title: `New ${roleLabel} Profile Created`,
          message: `${cleanName || auth.currentUser?.displayName || 'A user'} created a ${roleLabel} profile in ${cleanDistrict || 'Bangladesh'}.`,
          type: 'system',
          actionView: 'user-profile',
          targetId: uid
        });
      }
    }

    // Sync contact basics on users doc (create if missing)
    try {
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        await updateDoc(userRef, stripUndefined({
          name: cleanName,
          phone: cleanPhone,
          whatsappNumber: cleanWa,
          facebookUrl: cleanFb,
          division: cleanDivision,
          district: cleanDistrict,
          upazila: cleanUpazila,
          area: cleanArea,
          learnerSubtype: sanitizedInput.learnerType,
          phoneVisibility: sanitizedInput.phoneVisibility,
          ...(userSnap.data()?.createdAt instanceof Timestamp ? {} : { createdAt: serverTimestamp() }),
          updatedAt: serverTimestamp()
        }));
      } else if (auth.currentUser?.uid === uid) {
        await setDoc(userRef, stripUndefined({
          uid,
          name: cleanName || (auth.currentUser.displayName || 'FeLoW WebStaR User').slice(0, 128),
          email: (auth.currentUser.email || '').slice(0, 128),
          phone: cleanPhone || '',
          whatsappNumber: cleanWa || cleanPhone || '',
          facebookUrl: cleanFb,
          photoURL: sanitizePublicAvatarField(auth.currentUser.photoURL),
          activeRole: 'learner',
          availableRoles: ['learner'],
          learnerSubtype: sanitizedInput.learnerType || 'guardian',
          division: cleanDivision || 'Dhaka',
          district: cleanDistrict || 'Dhaka',
          upazila: cleanUpazila,
          area: cleanArea || 'Dhanmondi',
          phoneVisibility: sanitizedInput.phoneVisibility ?? false,
          accountStatus: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }));
      }
    } catch (syncErr) {
      console.warn('Non-fatal learner users sync warning:', syncErr);
    }

    if (auth.currentUser?.uid === uid && auth.currentUser.emailVerified) {
      const subtype = sanitizedInput.learnerType === 'student' ? 'student' : 'guardian';
      void syncMarketplaceUserRoleInFirestore(uid, { learnerSubtype: subtype });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function mapLearnerProfileDoc(
  docSnap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>
): LearnerProfile {
  const d = docSnap.data() || {};
  return {
    uid: d.uid || docSnap.id,
    name: d.name || '',
    learnerType: d.learnerType || 'guardian',
    phone: d.phone || '',
    whatsappNumber: d.whatsappNumber || d.phone || '',
    facebookUrl: d.facebookUrl || '',
    division: d.division || 'Dhaka',
    district: d.district || 'Dhaka',
    upazila: d.upazila || '',
    area: d.area || '',
    phoneVisibility: d.phoneVisibility ?? false,
    profileCompletion: d.profileCompletion || 50,
    updatedAt: toIsoDateString(d.updatedAt)
  };
}

export async function fetchLearnerProfileFromFirestore(uid: string): Promise<LearnerProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'learnerProfiles', uid));
    if (!snap.exists()) return null;
    return mapLearnerProfileDoc(snap);
  } catch (err) {
    console.warn('fetchLearnerProfileFromFirestore warning:', err);
    return null;
  }
}

const tutorContactCache = new Map<string, { data: TutorPrivateContact | null; fetchedAt: number }>();
const recentContactFetchTimestamps: number[] = [];

export async function fetchTutorContactDetails(tutorId: string): Promise<TutorPrivateContact | null> {
  if (!auth.currentUser || !tutorId) return null;

  const cached = tutorContactCache.get(tutorId);
  if (cached && Date.now() - cached.fetchedAt < 60_000) {
    return cached.data;
  }

  // Client-side anti-scraping rate guard (max 30 unique contact lookups per 60s)
  const now = Date.now();
  while (recentContactFetchTimestamps.length > 0 && now - recentContactFetchTimestamps[0] > 60_000) {
    recentContactFetchTimestamps.shift();
  }
  if (recentContactFetchTimestamps.length >= 30) {
    console.warn('Contact lookup throttled temporarily to protect tutor privacy.');
    return null;
  }
  recentContactFetchTimestamps.push(now);

  try {
    const snap = await getDoc(doc(db, 'tutorProfiles', tutorId, 'private', 'contact'));
    if (!snap.exists()) {
      tutorContactCache.set(tutorId, { data: null, fetchedAt: now });
      return null;
    }
    const d = snap.data();
    const contact: TutorPrivateContact = {
      uid: d.uid || tutorId,
      whatsappNumber: d.whatsappNumber || '',
      normalizedWhatsappNumber: d.normalizedWhatsappNumber || '',
      facebookUrl: d.facebookUrl || '',
      whatsappConsent: Boolean(d.whatsappConsent),
      contactVisibility: d.contactVisibility || 'authenticated',
      updatedAt: toIsoDateString(d.updatedAt)
    };
    tutorContactCache.set(tutorId, { data: contact, fetchedAt: now });
    return contact;
  } catch {
    // Expected when tutor set contactVisibility to 'shortlisted_only' or 'hidden'
    tutorContactCache.set(tutorId, { data: null, fetchedAt: now });
    return null;
  }
}

export async function fetchTutorProfileById(tutorId: string): Promise<TutorProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'tutorProfiles', tutorId));
    if (!snap.exists()) return null;
    return mapTutorProfileDoc(snap);
  } catch (err) {
    console.warn('fetchTutorProfileById warning:', err);
    return null;
  }
}

export async function ensureTutorProfileRegisteredInFirestore(
  uid: string,
  seed?: {
    name?: string;
    photoURL?: string;
    division?: string;
    district?: string;
    area?: string;
  }
): Promise<TutorProfile> {
  const path = `tutorProfiles/${uid}`;
  try {
    const tutorRef = doc(db, 'tutorProfiles', uid);
    const snap = await getDoc(tutorRef);

    if (!snap.exists()) {
      const safeName =
        (seed?.name || auth.currentUser?.displayName || 'Tutor').trim().slice(0, 128) || 'Tutor';
      const safePhoto = sanitizePublicAvatarField(seed?.photoURL || auth.currentUser?.photoURL);
      const safeDiv = (seed?.division || 'Dhaka').trim().slice(0, 64) || 'Dhaka';
      const safeDist = (seed?.district || 'Dhaka').trim().slice(0, 64) || 'Dhaka';
      const safeArea = (seed?.area || '').trim().slice(0, 128);

      const initialDoc = stripUndefined({
        uid,
        name: safeName,
        gender: 'Male',
        ...(safePhoto ? { avatar: safePhoto, profilePhotoURL: safePhoto } : {}),
        university: '',
        department: '',
        division: safeDiv,
        district: safeDist,
        preferredAreas: safeArea ? [safeArea] : [],
        mediums: ['Bangla Medium'],
        classes: [],
        subjects: [],
        tuitionTypes: ['Home Tuition'],
        expectedSalaryMin: 5000,
        expectedSalaryMax: 10000,
        daysPerWeek: [3],
        experienceYears: 0,
        whatsappConsent: true,
        whatsappPublic: false,
        profileVisibility: 'public',
        contactVisibility: 'authenticated',
        isPublished: false,
        availability: 'Available Now',
        profileCompletion: 20,
        rating: 0,
        reviewCount: 0,
        completedTuitionsCount: 0,
        isFeatured: false,
        badges: [],
        verification: {
          identity: { status: 'unverified' },
          institution: { status: 'unverified' },
          qualification: { status: 'unverified' }
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      await setDoc(tutorRef, initialDoc);

      if (auth.currentUser?.uid === uid) {
        await setDoc(
          doc(db, 'tutorProfiles', uid, 'private', 'contact'),
          {
            uid,
            whatsappNumber: (auth.currentUser.phoneNumber || '').trim().slice(0, 32),
            normalizedWhatsappNumber: '',
            facebookUrl: '',
            whatsappConsent: true,
            contactVisibility: 'authenticated',
            updatedAt: serverTimestamp()
          },
          { merge: true }
        ).catch(() => undefined);
      }

      const freshSnap = await getDoc(tutorRef);
      if (freshSnap.exists()) {
        return mapTutorProfileDoc(freshSnap);
      }
      return {
        id: uid,
        uid,
        name: safeName,
        gender: 'Male',
        avatar: safePhoto || DEFAULT_PLACEHOLDER_AVATAR,
        profilePhotoURL: safePhoto || DEFAULT_PLACEHOLDER_AVATAR,
        headline: '',
        bio: '',
        university: '',
        degree: '',
        department: '',
        academicYear: '',
        passingYear: '',
        gpa: '',
        division: safeDiv,
        district: safeDist,
        preferredAreas: safeArea ? [safeArea] : [],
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
        phone: '',
        whatsappConsent: true,
        whatsappPublic: false,
        profileVisibility: 'public',
        contactVisibility: 'authenticated',
        isPublished: false,
        email: '',
        availability: 'Available Now',
        teachingStyleSummary: '',
        profileCompletion: 20,
        reviews: []
      };
    }

    const data = snap.data() || {};
    const needsVisibilityPatch =
      data.profileVisibility !== 'public' && data.profileVisibility !== 'hidden';
    const needsCreatedAtPatch = !(data.createdAt instanceof Timestamp);
    if (needsVisibilityPatch || needsCreatedAtPatch) {
      await updateDoc(
        tutorRef,
        stripUndefined({
          ...(needsVisibilityPatch ? { profileVisibility: 'public' } : {}),
          ...(needsCreatedAtPatch ? { createdAt: serverTimestamp() } : {}),
          updatedAt: serverTimestamp()
        })
      ).catch(() => undefined);
    }

    return mapTutorProfileDoc(snap);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveTutorProfileInFirestore(
  tutorId: string,
  updates: Partial<TutorProfile>
): Promise<void> {
  const path = `tutorProfiles/${tutorId}`;
  try {
    const refDoc = doc(db, 'tutorProfiles', tutorId);
    const [existingSnap, existingPrivate] = await Promise.all([
      getDoc(refDoc),
      getDoc(doc(db, 'tutorProfiles', tutorId, 'private', 'contact')).catch(() => null)
    ]);
    const existingData = existingSnap.exists() ? existingSnap.data() : {};
    const prevPrivData = existingPrivate?.exists() ? existingPrivate.data() : {};

    const hasWhatsappUpdate = updates.whatsappNumber !== undefined || updates.phone !== undefined;
    const rawWaInput = updates.whatsappNumber ?? updates.phone;
    const normalizedWa = hasWhatsappUpdate
      ? (rawWaInput ? normalizeBdPhoneForWhatsApp(rawWaInput) || '' : '')
      : undefined;
    const cleanFacebook =
      updates.facebookUrl !== undefined
        ? (updates.facebookUrl ? sanitizeFacebookUrl(updates.facebookUrl) || '' : '')
        : undefined;

    const finalRawWa = hasWhatsappUpdate ? (rawWaInput || '').trim() : prevPrivData.whatsappNumber || '';
    const finalNormWa =
      normalizedWa !== undefined ? normalizedWa : prevPrivData.normalizedWhatsappNumber || '';
    const finalFb = cleanFacebook !== undefined ? cleanFacebook : prevPrivData.facebookUrl || '';

    const whatsappConsent =
      updates.whatsappConsent ?? existingData.whatsappConsent ?? prevPrivData.whatsappConsent ?? false;
    const rawContactVisibility =
      updates.contactVisibility ??
      existingData.contactVisibility ??
      prevPrivData.contactVisibility ??
      (updates.whatsappPublic === false ? 'shortlisted_only' : 'authenticated');
    const contactVisibility: 'authenticated' | 'shortlisted_only' | 'hidden' =
      rawContactVisibility === 'shortlisted_only' || rawContactVisibility === 'hidden'
        ? rawContactVisibility
        : 'authenticated';
    const rawProfileVisibility = updates.profileVisibility ?? existingData.profileVisibility ?? 'public';
    const profileVisibility: 'public' | 'hidden' =
      rawProfileVisibility === 'hidden' ? 'hidden' : 'public';

    const resolvedAcademicYear = String(updates.academicYear ?? existingData.academicYear ?? '');
    const resolvedSemester =
      updates.semester !== undefined
        ? String(updates.semester || '')
        : String(existingData.semester || (resolvedAcademicYear === 'Graduate / Alumni' ? 'Completed' : ''));

    const mergedRaw: Record<string, any> = {
      ...existingData,
      ...updates,
      semester:
        resolvedAcademicYear === 'Graduate / Alumni' && !resolvedSemester.trim()
          ? 'Completed'
          : resolvedSemester,
      whatsappNumber: finalRawWa,
      normalizedWhatsappNumber: finalNormWa,
      facebookUrl: finalFb,
      whatsappConsent: Boolean(whatsappConsent),
      contactVisibility
    };

    const profileCompletion = Math.max(
      0,
      Math.min(100, Number(calculateTutorCompleteness(mergedRaw as Partial<TutorProfile>)) || 0)
    );
    const mandatoryComplete = isTutorProfileMandatoryComplete(mergedRaw as Partial<TutorProfile>, true);

    const wasPublishedBefore = Boolean(existingSnap.exists() && existingData.isPublished === true);
    const requestedPublish = updates.isPublished ?? existingData.isPublished ?? false;
    const isPublished = Boolean(requestedPublish && mandatoryComplete);

    const trimStr = (val: unknown, maxLen: number): string | undefined => {
      if (typeof val !== 'string') return undefined;
      return val.trim().slice(0, maxLen);
    };

    const cleanStringArray = (val: unknown, maxItems: number, maxLen = 128): string[] | undefined => {
      if (!Array.isArray(val)) return undefined;
      return val
        .map(item => String(item ?? '').trim().slice(0, maxLen))
        .filter(Boolean)
        .slice(0, maxItems);
    };

    const rawPhotoCandidate =
      updates.avatar !== undefined || updates.profilePhotoURL !== undefined
        ? updates.profilePhotoURL || updates.avatar || ''
        : existingData.profilePhotoURL || existingData.avatar || '';
    const cleanPhoto = sanitizePublicAvatarField(String(rawPhotoCandidate || ''));

    const minNumRaw = Number(mergedRaw.expectedSalaryMin);
    const maxNumRaw = Number(mergedRaw.expectedSalaryMax);
    const cleanMinSalary = Number.isFinite(minNumRaw) ? Math.max(0, Math.min(500000, Math.round(minNumRaw))) : 5000;
    const cleanMaxSalary = Number.isFinite(maxNumRaw)
      ? Math.max(cleanMinSalary, Math.min(500000, Math.round(maxNumRaw)))
      : Math.max(cleanMinSalary, 10000);

    const expRaw = Number(mergedRaw.experienceYears);
    const cleanExpYears = Number.isFinite(expRaw) ? Math.max(0, Math.min(60, Math.round(expRaw))) : 0;

    const cleanDays = Array.isArray(mergedRaw.daysPerWeek)
      ? mergedRaw.daysPerWeek
          .map((n: unknown) => Math.round(Number(n)))
          .filter((n: number) => Number.isFinite(n) && n >= 1 && n <= 7)
          .slice(0, 7)
      : [3];

    const rawGender = mergedRaw.gender;
    const cleanGender: 'Male' | 'Female' = rawGender === 'Female' ? 'Female' : 'Male';

    const rawAvailability = mergedRaw.availability;
    const cleanAvailability: 'Available Now' | 'Busy' | 'Available from Next Month' =
      rawAvailability === 'Busy' || rawAvailability === 'Available from Next Month'
        ? rawAvailability
        : 'Available Now';

    const resolvedName =
      trimStr(mergedRaw.name, 128) ||
      trimStr(auth.currentUser?.displayName, 128) ||
      'Tutor';

    // Always write a schema-clean canonical document (never leave deprecated PII fields behind)
    const canonicalDoc = stripUndefined({
      uid: String(existingData.uid || updates.uid || tutorId),
      name: resolvedName,
      gender: cleanGender,
      ...(cleanPhoto ? { avatar: cleanPhoto, profilePhotoURL: cleanPhoto } : {}),
      headline: trimStr(mergedRaw.headline, 256),
      bio: trimStr(mergedRaw.bio, 2048),
      experienceSummary: trimStr(mergedRaw.experienceSummary, 1024),
      university: trimStr(mergedRaw.university, 256) ?? '',
      degree: trimStr(mergedRaw.degree, 128),
      department: trimStr(mergedRaw.department, 128) ?? '',
      academicYear: trimStr(mergedRaw.academicYear, 64),
      semester: trimStr(mergedRaw.semester, 64),
      passingYear: trimStr(mergedRaw.passingYear, 16),
      gpa: trimStr(mergedRaw.gpa, 32),
      schoolName: trimStr(mergedRaw.schoolName, 256),
      collegeName: trimStr(mergedRaw.collegeName, 256),
      sscGpa: trimStr(mergedRaw.sscGpa, 32),
      hscGpa: trimStr(mergedRaw.hscGpa, 32),
      achievements: cleanStringArray(mergedRaw.achievements, 20, 128),
      division: trimStr(mergedRaw.division, 64),
      district: trimStr(mergedRaw.district, 64) || 'Dhaka',
      upazila: trimStr(mergedRaw.upazila, 64),
      preferredAreas: cleanStringArray(mergedRaw.preferredAreas, 30, 128),
      mediums: cleanStringArray(mergedRaw.mediums, 10, 64),
      classes: cleanStringArray(mergedRaw.classes, 30, 64),
      subjects: cleanStringArray(mergedRaw.subjects, 40, 64),
      tuitionTypes: cleanStringArray(mergedRaw.tuitionTypes, 10, 64),
      expectedSalaryMin: cleanMinSalary,
      expectedSalaryMax: cleanMaxSalary,
      daysPerWeek: cleanDays.length > 0 ? cleanDays : [3],
      experienceYears: cleanExpYears,
      whatsappConsent: Boolean(whatsappConsent),
      whatsappPublic: Boolean(whatsappConsent && contactVisibility === 'authenticated'),
      profileVisibility,
      contactVisibility,
      isPublished,
      availability: cleanAvailability,
      teachingStyleSummary: trimStr(mergedRaw.teachingStyleSummary, 1024),
      profileCompletion,
      rating: typeof existingData.rating === 'number' ? existingData.rating : 0,
      reviewCount: typeof existingData.reviewCount === 'number' ? existingData.reviewCount : 0,
      completedTuitionsCount:
        typeof existingData.completedTuitionsCount === 'number' ? existingData.completedTuitionsCount : 0,
      isFeatured: typeof existingData.isFeatured === 'boolean' ? existingData.isFeatured : false,
      badges: Array.isArray(existingData.badges) ? existingData.badges.slice(0, 20) : [],
      verification:
        existingData.verification &&
        typeof existingData.verification === 'object' &&
        existingData.verification.identity &&
        existingData.verification.institution &&
        existingData.verification.qualification
          ? existingData.verification
          : {
              identity: existingData.verification?.identity || { status: 'unverified' },
              institution: existingData.verification?.institution || { status: 'unverified' },
              qualification: existingData.verification?.qualification || { status: 'unverified' }
            },
      createdAt:
        existingSnap.exists() && isValidExistingCreatedAt(existingData.createdAt)
          ? existingData.createdAt
          : serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    await setDoc(refDoc, canonicalDoc);

    // Store WhatsApp & Facebook contact in isolated /tutorProfiles/{uid}/private/contact
    const safeRawWa = (finalRawWa || '').slice(0, 32);
    const safeNormWa = (finalNormWa || '').slice(0, 20);
    const safeFb = (finalFb || '').slice(0, 512);
    await setDoc(
      doc(db, 'tutorProfiles', tutorId, 'private', 'contact'),
      stripUndefined({
        uid: tutorId,
        whatsappNumber: safeRawWa,
        normalizedWhatsappNumber: safeNormWa,
        facebookUrl: safeFb,
        whatsappConsent: Boolean(whatsappConsent),
        contactVisibility,
        updatedAt: serverTimestamp()
      })
    );
    tutorContactCache.delete(tutorId);

    // Non-fatal sync of basic display info on users/{uid}
    try {
      const userRef = doc(db, 'users', tutorId);
      const userSnap = await getDoc(userRef);
      const formattedPhone = (finalNormWa ? `+${finalNormWa}` : finalRawWa).slice(0, 32);
      if (userSnap.exists()) {
        const uData = userSnap.data() || {};
        const isTargetAdmin = uData.activeRole === 'admin' || isHiddenAdminEmail(uData.email);
        const existingRoles: string[] = Array.isArray(uData.availableRoles)
          ? uData.availableRoles.filter((r: string) => r === 'learner' || r === 'tutor')
          : [];
        const syncedRoles = Array.from(new Set([...existingRoles, 'tutor']));
        await updateDoc(
          userRef,
          stripUndefined({
            name: canonicalDoc.name,
            ...(cleanPhoto ? { photoURL: cleanPhoto } : {}),
            whatsappNumber: formattedPhone,
            phone: formattedPhone,
            facebookUrl: safeFb,
            division: canonicalDoc.division,
            district: canonicalDoc.district,
            upazila: canonicalDoc.upazila,
            ...(!isTargetAdmin ? { activeRole: 'tutor', availableRoles: syncedRoles } : {}),
            ...(uData.createdAt instanceof Timestamp ? {} : { createdAt: serverTimestamp() }),
            updatedAt: serverTimestamp()
          })
        );
      } else if (auth.currentUser?.uid === tutorId) {
        await setDoc(
          userRef,
          stripUndefined({
            uid: tutorId,
            name: canonicalDoc.name,
            email: (auth.currentUser.email || '').slice(0, 128),
            phone: formattedPhone,
            whatsappNumber: formattedPhone,
            facebookUrl: safeFb,
            ...(cleanPhoto ? { photoURL: cleanPhoto } : {}),
            activeRole: 'tutor',
            availableRoles: ['tutor'],
            learnerSubtype: 'guardian',
            division: canonicalDoc.division || 'Dhaka',
            district: canonicalDoc.district || 'Dhaka',
            upazila: canonicalDoc.upazila,
            area: canonicalDoc.preferredAreas?.[0] || 'Dhanmondi',
            phoneVisibility: false,
            accountStatus: 'active',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          })
        );
      }
    } catch (syncErr) {
      console.warn('Non-fatal tutor users sync warning:', syncErr);
    }

    if (auth.currentUser?.uid === tutorId && auth.currentUser.emailVerified) {
      void syncMarketplaceUserRoleInFirestore(tutorId, { markTutor: true });
    }

    if (!wasPublishedBefore && isPublished) {
      await notifyAdminsInFirestore({
        title: 'New Tutor Profile Published',
        message: `${canonicalDoc.name} (${canonicalDoc.university || 'University Tutor'}) published a tutor profile in ${canonicalDoc.district || 'Bangladesh'}.`,
        type: 'system',
        actionView: 'tutor-detail',
        targetId: tutorId
      });
    } else if (!existingSnap.exists() && auth.currentUser?.email !== 'nihabalmahjabin@gmail.com') {
      await notifyAdminsInFirestore({
        title: 'New Tutor Profile Started',
        message: `${canonicalDoc.name} started creating a tutor profile.`,
        type: 'system',
        actionView: 'user-profile',
        targetId: tutorId
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchTutorProfilesPage(
  pageSize = 1000,
  lastDoc?: QueryDocumentSnapshot<DocumentData>
): Promise<{ items: TutorProfile[]; lastVisible: QueryDocumentSnapshot<DocumentData> | null }> {
  const path = 'tutorProfiles';
  try {
    const publicConstraints: any[] = [where('profileVisibility', '==', 'public'), limit(pageSize)];
    const publishedConstraints: any[] = [where('isPublished', '==', true), limit(pageSize)];
    if (lastDoc) {
      publicConstraints.push(startAfter(lastDoc));
      publishedConstraints.push(startAfter(lastDoc));
    }

    const [publicSnap, publishedSnap] = await Promise.all([
      getDocs(query(collection(db, path), ...publicConstraints)).catch(() => null),
      getDocs(query(collection(db, path), ...publishedConstraints)).catch(() => null)
    ]);

    const mergedMap = new Map<string, { tutor: TutorProfile; tsMs: number }>();
    const ingestSnap = (snap: typeof publicSnap) => {
      if (!snap) return;
      snap.docs.forEach(docSnap => {
        const raw = docSnap.data() || {};
        const tsMs = Date.parse(toIsoDateString(raw.updatedAt || raw.createdAt)) || 0;
        const tutor = mapTutorProfileDoc(docSnap);
        if (tutor.profileVisibility !== 'hidden' && !isHiddenAdminAccount(tutor)) {
          mergedMap.set(docSnap.id, { tutor, tsMs });
        }
      });
    };

    ingestSnap(publicSnap);
    ingestSnap(publishedSnap);

    const items = Array.from(mergedMap.values())
      .sort((a, b) => {
        if (b.tsMs !== a.tsMs) return b.tsMs - a.tsMs;
        return a.tutor.id.localeCompare(b.tutor.id);
      })
      .map(entry => entry.tutor);

    const primarySnap = publicSnap || publishedSnap;
    const lastVisible =
      primarySnap && primarySnap.docs.length > 0
        ? primarySnap.docs[primarySnap.docs.length - 1]
        : null;
    return { items, lastVisible };
  } catch (error) {
    console.warn('fetchTutorProfilesPage fallback:', error);
    return { items: [], lastVisible: null };
  }
}

export async function fetchPublicTuitionPostsPage(
  pageSize = 500
): Promise<TuitionPost[]> {
  const path = 'tuitionPosts';
  try {
    const q = query(collection(db, path), where('status', '==', 'open'), limit(pageSize));
    const snap = await getDocs(q);
    return snap.docs
      .map(mapTuitionPostDoc)
      .sort((a, b) => {
        const tb = Date.parse(b.createdAt || b.postedDate || '') || 0;
        const ta = Date.parse(a.createdAt || a.postedDate || '') || 0;
        return tb - ta;
      });
  } catch (error) {
    console.warn('fetchPublicTuitionPostsPage fallback:', error);
    return [];
  }
}

export async function fetchTuitionPostById(postId: string): Promise<TuitionPost | null> {
  if (!postId) return null;
  try {
    const snap = await getDoc(doc(db, 'tuitionPosts', postId));
    if (!snap.exists()) return null;
    return mapTuitionPostDoc(snap);
  } catch (error) {
    console.warn('fetchTuitionPostById warning:', error);
    return null;
  }
}

export function mapTutorProfileDoc(
  docSnap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>
): TutorProfile {
  const d = docSnap.data() || {};
  const photo = d.profilePhotoURL || d.avatar || DEFAULT_PLACEHOLDER_AVATAR;
  const contactVis =
    d.contactVisibility || (d.whatsappPublic === false ? 'shortlisted_only' : 'authenticated');
  return {
    id: docSnap.id,
    uid: d.uid || docSnap.id,
    name: d.name || 'Tutor',
    gender: d.gender || 'Male',
    avatar: photo,
    profilePhotoURL: photo,
    headline: d.headline || '',
    bio: d.bio || '',
    university: d.university || '',
    degree: d.degree || '',
    department: d.department || '',
    academicYear: d.academicYear || '',
    semester: d.semester || '',
    passingYear: d.passingYear || '',
    gpa: d.gpa || '',
    schoolName: d.schoolName || '',
    collegeName: d.collegeName || '',
    sscGpa: d.sscGpa || '',
    hscGpa: d.hscGpa || '',
    achievements: Array.isArray(d.achievements) ? d.achievements : [],
    experienceSummary: d.experienceSummary || '',
    division: d.division || 'Dhaka',
    district: d.district || 'Dhaka',
    upazila: d.upazila || '',
    preferredAreas: Array.isArray(d.preferredAreas) ? d.preferredAreas : [],
    mediums: Array.isArray(d.mediums) ? d.mediums : ['Bangla Medium'],
    classes: Array.isArray(d.classes) ? d.classes : [],
    subjects: Array.isArray(d.subjects) ? d.subjects : [],
    tuitionTypes: Array.isArray(d.tuitionTypes) ? d.tuitionTypes : ['Home Tuition'],
    expectedSalaryMin: Number(d.expectedSalaryMin) || 5000,
    expectedSalaryMax: Number(d.expectedSalaryMax) || 10000,
    daysPerWeek: Array.isArray(d.daysPerWeek) ? d.daysPerWeek : [3],
    experienceYears: Number(d.experienceYears) || 0,
    verification: d.verification || {
      identity: { status: 'unverified' },
      institution: { status: 'unverified' },
      qualification: { status: 'unverified' }
    },
    badges: Array.isArray(d.badges) ? d.badges : [],
    rating: Number(d.rating) || 0,
    reviewCount: Number(d.reviewCount) || 0,
    completedTuitionsCount: Number(d.completedTuitionsCount) || 0,
    isFeatured: Boolean(d.isFeatured),
    phone: '',
    whatsappNumber: '',
    normalizedWhatsappNumber: '',
    whatsappConsent: d.whatsappConsent ?? true,
    whatsappPublic: d.whatsappPublic ?? contactVis === 'authenticated',
    profileVisibility: d.profileVisibility || 'public',
    contactVisibility: contactVis,
    isPublished: d.isPublished ?? true,
    facebookUrl: '',
    email: '',
    availability: d.availability || 'Available Now',
    teachingStyleSummary: d.teachingStyleSummary || '',
    profileCompletion: Number(d.profileCompletion) || calculateTutorCompleteness(d),
    reviews: Array.isArray(d.reviews) ? d.reviews : [],
    createdAt: toIsoDateString(d.createdAt),
    updatedAt: toIsoDateString(d.updatedAt)
  };
}

// -------------------------------------------------------------
// Tutor Reviews & Ratings Subcollection
// -------------------------------------------------------------

function mapTutorReviewDoc(
  tutorId: string,
  docSnap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>
): Review {
  const d = docSnap.data() || {};
  return {
    id: docSnap.id,
    tutorId: d.tutorId || tutorId,
    learnerId: d.learnerId || docSnap.id,
    learnerName: d.learnerName || 'Verified Student',
    learnerRole: d.learnerRole || 'Student',
    learnerAvatar: d.learnerAvatar || '',
    rating: Number(d.rating) || 5,
    comment: d.comment || '',
    date: d.date || toIsoDateString(d.updatedAt || d.createdAt, new Date().toISOString()).split('T')[0],
    subjects: Array.isArray(d.subjects) ? d.subjects : [],
    classGrade: d.classGrade || '',
    createdAt: toIsoDateString(d.createdAt),
    updatedAt: toIsoDateString(d.updatedAt)
  };
}

export async function fetchTutorReviewsFromFirestore(tutorId: string): Promise<Review[]> {
  if (!tutorId) return [];
  const path = `tutorProfiles/${tutorId}/reviews`;
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map(d => mapTutorReviewDoc(tutorId, d));
  } catch (error) {
    console.warn('fetchTutorReviewsFromFirestore fallback:', error);
    return [];
  }
}

export async function submitTutorReviewInFirestore(
  tutorId: string,
  review: Omit<Review, 'id' | 'date' | 'tutorId' | 'createdAt' | 'updatedAt'>
): Promise<{ reviews: Review[]; rating: number; reviewCount: number }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google to submit a review.');
  }
  const reviewerId = user.uid;
  if (reviewerId === tutorId) {
    throw new Error('You cannot review your own tutor profile.');
  }

  const ratingInt = Math.round(Number(review.rating));
  if (!Number.isInteger(ratingInt) || ratingInt < 1 || ratingInt > 5) {
    throw new Error('Please choose a star rating between 1 and 5.');
  }
  const trimmedComment = (review.comment || '').trim().slice(0, 1000);
  if (trimmedComment.length < 10) {
    throw new Error('Please write at least 10 characters of helpful feedback.');
  }

  const cleanSubjects = Array.isArray(review.subjects)
    ? review.subjects.map(s => String(s).trim()).filter(Boolean).slice(0, 10)
    : [];
  const cleanClassGrade = (review.classGrade || '').trim().slice(0, 64);
  const cleanLearnerName = (review.learnerName || user.displayName || 'Student').trim().slice(0, 128) || 'Student';
  const cleanLearnerRole = (review.learnerRole || 'Student / Guardian').trim().slice(0, 64) || 'Student / Guardian';
  const cleanLearnerAvatar = sanitizeHttpOnlyAvatarField(review.learnerAvatar || user.photoURL || '');
  const todayStr = new Date().toISOString().split('T')[0];

  const path = `tutorProfiles/${tutorId}/reviews/${reviewerId}`;
  try {
    const tutorRef = doc(db, 'tutorProfiles', tutorId);
    const reviewRef = doc(db, 'tutorProfiles', tutorId, 'reviews', reviewerId);

    const [tutorSnap, existingReviewSnap, allReviewsSnap] = await Promise.all([
      getDoc(tutorRef),
      getDoc(reviewRef),
      getDocs(query(collection(db, 'tutorProfiles', tutorId, 'reviews'), limit(500)))
    ]);

    const reviewMap = new Map<string, Review>();
    allReviewsSnap.docs.forEach(d => {
      reviewMap.set(d.id, mapTutorReviewDoc(tutorId, d));
    });

    const nowIso = new Date().toISOString();
    const isEditing = existingReviewSnap.exists();
    const optimisticReview: Review = {
      id: reviewerId,
      tutorId,
      learnerId: reviewerId,
      learnerName: cleanLearnerName,
      learnerRole: cleanLearnerRole,
      learnerAvatar: cleanLearnerAvatar,
      rating: ratingInt,
      comment: trimmedComment,
      date: todayStr,
      subjects: cleanSubjects,
      classGrade: cleanClassGrade,
      createdAt: isEditing ? toIsoDateString(existingReviewSnap.data()?.createdAt, nowIso) : nowIso,
      updatedAt: nowIso
    };
    reviewMap.set(reviewerId, optimisticReview);

    const reviewsList = Array.from(reviewMap.values()).sort((a, b) => {
      const ta = Date.parse(a.updatedAt || a.date || '') || 0;
      const tb = Date.parse(b.updatedAt || b.date || '') || 0;
      return tb - ta;
    });

    const reviewCount = reviewsList.length;
    const totalStars = reviewsList.reduce((sum, r) => sum + Number(r.rating || 0), 0);
    const rating = reviewCount > 0 ? Number((totalStars / reviewCount).toFixed(2)) : 0;

    const batch = writeBatch(db);
    const payload = stripUndefined({
      tutorId,
      learnerId: reviewerId,
      learnerName: cleanLearnerName,
      learnerRole: cleanLearnerRole,
      ...(cleanLearnerAvatar ? { learnerAvatar: cleanLearnerAvatar } : {}),
      rating: ratingInt,
      comment: trimmedComment,
      date: todayStr,
      classGrade: cleanClassGrade,
      subjects: cleanSubjects,
      updatedAt: serverTimestamp()
    });

    if (isEditing) {
      batch.update(reviewRef, payload);
    } else {
      batch.set(reviewRef, {
        ...payload,
        createdAt: serverTimestamp()
      });
    }

    if (tutorSnap.exists()) {
      batch.update(tutorRef, {
        rating,
        reviewCount,
        updatedAt: serverTimestamp()
      });
    }

    await batch.commit();

    if (!isEditing) {
      await createNotificationInFirestore({
        userId: tutorId,
        title: 'New Student Review',
        message: `${cleanLearnerName} left a ${ratingInt}-star review on your tutor profile.`,
        type: 'system',
        actionView: 'tutor-detail',
        targetId: tutorId
      });
    }

    return { reviews: reviewsList, rating, reviewCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTutorReviewInFirestore(
  tutorId: string,
  reviewerId: string
): Promise<{ reviews: Review[]; rating: number; reviewCount: number }> {
  const path = `tutorProfiles/${tutorId}/reviews/${reviewerId}`;
  try {
    const tutorRef = doc(db, 'tutorProfiles', tutorId);
    const reviewRef = doc(db, 'tutorProfiles', tutorId, 'reviews', reviewerId);
    const [tutorSnap, existingReviewSnap, allReviewsSnap] = await Promise.all([
      getDoc(tutorRef),
      getDoc(reviewRef),
      getDocs(query(collection(db, 'tutorProfiles', tutorId, 'reviews'), limit(500)))
    ]);

    const reviewMap = new Map<string, Review>();
    allReviewsSnap.docs.forEach(d => {
      if (d.id !== reviewerId) {
        reviewMap.set(d.id, mapTutorReviewDoc(tutorId, d));
      }
    });

    const reviewsList = Array.from(reviewMap.values()).sort((a, b) => {
      const ta = Date.parse(a.updatedAt || a.date || '') || 0;
      const tb = Date.parse(b.updatedAt || b.date || '') || 0;
      return tb - ta;
    });
    const reviewCount = reviewsList.length;
    const totalStars = reviewsList.reduce((sum, r) => sum + Number(r.rating || 0), 0);
    const rating = reviewCount > 0 ? Number((totalStars / reviewCount).toFixed(2)) : 0;

    const batch = writeBatch(db);
    if (existingReviewSnap.exists()) {
      batch.delete(reviewRef);
    }
    if (tutorSnap.exists()) {
      batch.update(tutorRef, {
        rating,
        reviewCount,
        updatedAt: serverTimestamp()
      });
    }
    await batch.commit();
    return { reviews: reviewsList, rating, reviewCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// -------------------------------------------------------------
// Tuition Posts CRUD
// -------------------------------------------------------------

export async function createTuitionPostInFirestore(
  post: Omit<TuitionPost, 'id' | 'postedDate' | 'status' | 'totalApplicants'>
): Promise<string> {
  const path = 'tuitionPosts';
  try {
    const { whatsappNumber, detailedAddress, ...publicFields } = post as any;
    const cleanPublic = stripUndefined({
      ...publicFields,
      title: String(publicFields.title || 'Tuition Needed').trim().slice(0, 256),
      learnerName: publicFields.learnerName ? String(publicFields.learnerName).trim().slice(0, 128) : undefined,
      classGrade: String(publicFields.classGrade || '').trim().slice(0, 64),
      medium: String(publicFields.medium || 'Bangla Medium').trim().slice(0, 64),
      division: publicFields.division ? String(publicFields.division).trim().slice(0, 64) : undefined,
      district: String(publicFields.district || 'Dhaka').trim().slice(0, 64),
      upazila: publicFields.upazila ? String(publicFields.upazila).trim().slice(0, 64) : undefined,
      area: publicFields.area ? String(publicFields.area).trim().slice(0, 128) : undefined,
      requirementsDescription: publicFields.requirementsDescription
        ? String(publicFields.requirementsDescription).trim().slice(0, 2048)
        : undefined,
      subjects: Array.isArray(publicFields.subjects) ? publicFields.subjects.slice(0, 20) : [],
      status: 'open',
      totalApplicants: 0,
      isFeatured: false,
      postedDate: new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    const docRef = await addDoc(collection(db, path), cleanPublic);

    // Store private guardian contact details in isolated subcollection
    await setDoc(doc(db, 'tuitionPosts', docRef.id, 'private', 'contact'), {
      learnerId: post.learnerId,
      whatsappNumber: String(whatsappNumber || '').trim().slice(0, 32),
      detailedAddress: String(detailedAddress || '').trim().slice(0, 256),
      updatedAt: serverTimestamp()
    });

    await notifyAdminsInFirestore({
      title: 'New Tuition Post',
      message: `${post.learnerName || 'A user'} posted "${cleanPublic.title}" in ${cleanPublic.area ? `${cleanPublic.area}, ` : ''}${cleanPublic.district} (৳${Number(post.salaryOfferBDT || 0).toLocaleString()}/mo).`,
      type: 'tuition',
      actionView: 'tuition-detail',
      targetId: docRef.id
    });

    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTuitionPostInFirestore(
  postId: string,
  updates: Partial<TuitionPost>
): Promise<void> {
  const path = `tuitionPosts/${postId}`;
  try {
    const clean = stripUndefined({ ...updates });
    const privateWhatsapp = clean.whatsappNumber;
    const privateAddress = clean.detailedAddress;
    delete clean.id;
    delete clean.learnerId;
    delete clean.createdAt;
    delete clean.totalApplicants;
    delete clean.isFeatured;
    delete clean.postedDate;
    delete clean.whatsappNumber;
    delete clean.detailedAddress;
    if (typeof clean.title === 'string') clean.title = clean.title.trim().slice(0, 256);
    if (typeof clean.learnerName === 'string') clean.learnerName = clean.learnerName.trim().slice(0, 128);
    if (typeof clean.classGrade === 'string') clean.classGrade = clean.classGrade.trim().slice(0, 64);
    if (typeof clean.division === 'string') clean.division = clean.division.trim().slice(0, 64);
    if (typeof clean.district === 'string') clean.district = clean.district.trim().slice(0, 64);
    if (typeof clean.upazila === 'string') clean.upazila = clean.upazila.trim().slice(0, 64);
    if (typeof clean.area === 'string') clean.area = clean.area.trim().slice(0, 128);
    if (typeof clean.requirementsDescription === 'string') {
      clean.requirementsDescription = clean.requirementsDescription.trim().slice(0, 2048);
    }
    if (Array.isArray(clean.subjects)) clean.subjects = clean.subjects.slice(0, 20);
    clean.updatedAt = serverTimestamp();

    await updateDoc(doc(db, 'tuitionPosts', postId), clean);

    if (privateWhatsapp !== undefined || privateAddress !== undefined) {
      await setDoc(
        doc(db, 'tuitionPosts', postId, 'private', 'contact'),
        stripUndefined({
          learnerId: auth.currentUser?.uid || '',
          whatsappNumber:
            privateWhatsapp !== undefined ? String(privateWhatsapp).trim().slice(0, 32) : undefined,
          detailedAddress:
            privateAddress !== undefined ? String(privateAddress).trim().slice(0, 256) : undefined,
          updatedAt: serverTimestamp()
        }),
        { merge: true }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTuitionPostStatusInFirestore(
  postId: string,
  status: TuitionPostStatus
): Promise<void> {
  const path = `tuitionPosts/${postId}`;
  try {
    await updateDoc(doc(db, 'tuitionPosts', postId), {
      status,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchTuitionPrivateContact(
  postId: string
): Promise<{ whatsappNumber: string; detailedAddress: string } | null> {
  if (!auth.currentUser || !postId) return null;
  try {
    const snap = await getDoc(doc(db, 'tuitionPosts', postId, 'private', 'contact'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      whatsappNumber: d.whatsappNumber || '',
      detailedAddress: d.detailedAddress || ''
    };
  } catch {
    return null;
  }
}

export async function deleteTuitionPostInFirestore(postId: string): Promise<void> {
  const path = `tuitionPosts/${postId}`;
  try {
    await deleteDoc(doc(db, 'tuitionPosts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function mapTuitionPostDoc(
  docSnap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>
): TuitionPost {
  const d = docSnap.data() || {};
  return {
    id: docSnap.id,
    title: d.title || '',
    learnerId: d.learnerId || '',
    learnerName: d.learnerName || '',
    learnerType: d.learnerType || 'guardian',
    studentGender: d.studentGender || 'Male',
    studentSchoolCollege: d.studentSchoolCollege || '',
    classGrade: d.classGrade || '',
    curriculum: d.curriculum || 'National Curriculum (NCTB)',
    subjects: Array.isArray(d.subjects) ? d.subjects : [],
    medium: d.medium || 'Bangla Medium',
    tuitionType: d.tuitionType || 'Home Tuition',
    division: d.division || 'Dhaka',
    district: d.district || 'Dhaka',
    upazila: d.upazila || d.area || '',
    area: d.area || '',
    detailedAddress: d.detailedAddress || '',
    preferredTutorGender: d.preferredTutorGender || 'Any',
    preferredUniversity: d.preferredUniversity || '',
    preferredQualifications: d.preferredQualifications || '',
    daysPerWeek: Number(d.daysPerWeek) || 3,
    preferredTime: d.preferredTime || '',
    salaryOfferBDT: Number(d.salaryOfferBDT) || 0,
    isNegotiable: d.isNegotiable ?? true,
    startDate: d.startDate || '',
    deadline: d.deadline || '',
    preferredContactMethod: d.preferredContactMethod || 'WhatsApp',
    whatsappNumber: d.whatsappNumber || '',
    specialInstructions: d.specialInstructions || '',
    postedDate: d.postedDate || toIsoDateString(d.createdAt, new Date().toISOString()).split('T')[0],
    createdAt: toIsoDateString(d.createdAt),
    status: d.status || 'open',
    totalApplicants: Number(d.totalApplicants) || 0,
    requirementsDescription: d.requirementsDescription || '',
    isFeatured: Boolean(d.isFeatured)
  };
}

// -------------------------------------------------------------
// Tutor Offer Posts CRUD ("Post Tuition" — Tutors ONLY)
// -------------------------------------------------------------

export function mapTutorOfferPostDoc(
  docSnap: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>
): TutorOfferPost {
  const d = docSnap.data() || {};
  return {
    id: docSnap.id,
    title: d.title || 'Available for Tuition',
    tutorId: d.tutorId || '',
    tutorName: d.tutorName || 'Tutor',
    tutorAvatar: d.tutorAvatar || DEFAULT_PLACEHOLDER_AVATAR,
    tutorUniversity: d.tutorUniversity || '',
    tutorDepartment: d.tutorDepartment || '',
    headline: d.headline || '',
    subjects: Array.isArray(d.subjects) ? d.subjects : [],
    classes: Array.isArray(d.classes) ? d.classes : [],
    mediums: Array.isArray(d.mediums) ? d.mediums : ['Bangla Medium'],
    tuitionTypes: Array.isArray(d.tuitionTypes) ? d.tuitionTypes : ['Home Tuition'],
    division: d.division || 'Dhaka',
    district: d.district || 'Dhaka',
    upazila: d.upazila || '',
    preferredAreas: Array.isArray(d.preferredAreas) ? d.preferredAreas : [],
    daysPerWeek: Number(d.daysPerWeek) || 3,
    preferredTime: d.preferredTime || '',
    expectedSalaryMin: Number(d.expectedSalaryMin) || 5000,
    expectedSalaryMax: Number(d.expectedSalaryMax) || 10000,
    isNegotiable: d.isNegotiable ?? true,
    preferredStudentGender: d.preferredStudentGender || 'Any',
    availability: d.availability || 'Available Now',
    experienceSummary: d.experienceSummary || '',
    teachingMethod: d.teachingMethod || '',
    status: d.status || 'open',
    isFeatured: Boolean(d.isFeatured),
    postedDate: d.postedDate || toIsoDateString(d.createdAt, new Date().toISOString()).split('T')[0],
    createdAt: toIsoDateString(d.createdAt),
    updatedAt: toIsoDateString(d.updatedAt)
  };
}

export async function fetchPublicTutorOfferPostsPage(pageSize = 300): Promise<TutorOfferPost[]> {
  const path = 'tutorOfferPosts';
  try {
    const q = query(collection(db, path), where('status', '==', 'open'), limit(pageSize));
    const snap = await getDocs(q);
    return snap.docs
      .map(mapTutorOfferPostDoc)
      .filter(offer => !isHiddenAdminName(offer.tutorName))
      .sort((a, b) => {
        const tb = Date.parse(b.createdAt || b.postedDate || '') || 0;
        const ta = Date.parse(a.createdAt || a.postedDate || '') || 0;
        return tb - ta;
      });
  } catch (error) {
    console.warn('fetchPublicTutorOfferPostsPage fallback:', error);
    return [];
  }
}

export async function createTutorOfferPostInFirestore(
  offer: Omit<TutorOfferPost, 'id' | 'postedDate' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const path = 'tutorOfferPosts';
  try {
    const cleanMin = Math.max(0, Math.min(500000, Math.round(Number(offer.expectedSalaryMin) || 5000)));
    const cleanMax = Math.max(
      cleanMin,
      Math.min(500000, Math.round(Number(offer.expectedSalaryMax) || cleanMin))
    );
    const cleanSubjects = (Array.isArray(offer.subjects) ? offer.subjects : [])
      .map(s => String(s || '').trim().slice(0, 64))
      .filter(Boolean)
      .slice(0, 30);
    const cleanClasses = (Array.isArray(offer.classes) ? offer.classes : [])
      .map(c => String(c || '').trim().slice(0, 64))
      .filter(Boolean)
      .slice(0, 20);
    const cleanMediums = (Array.isArray(offer.mediums) ? offer.mediums : [])
      .map(m => String(m || '').trim().slice(0, 64))
      .filter(Boolean)
      .slice(0, 10);
    const cleanTuitionTypes = (Array.isArray(offer.tuitionTypes) ? offer.tuitionTypes : [])
      .map(t => String(t || '').trim().slice(0, 64))
      .filter(Boolean)
      .slice(0, 10);
    const cleanAreas = (Array.isArray(offer.preferredAreas) ? offer.preferredAreas : [])
      .map(a => String(a || '').trim().slice(0, 128))
      .filter(Boolean)
      .slice(0, 25);

    const safeAvatar = sanitizePublicAvatarField(offer.tutorAvatar);
    const safeGender =
      offer.preferredStudentGender === 'Male' || offer.preferredStudentGender === 'Female'
        ? offer.preferredStudentGender
        : 'Any';
    const safeAvailability =
      offer.availability === 'Busy' || offer.availability === 'Available from Next Month'
        ? offer.availability
        : 'Available Now';

    const cleanPublic = stripUndefined({
      title: String(offer.title || 'Available to Teach').trim().slice(0, 256),
      tutorId: offer.tutorId,
      tutorName: String(offer.tutorName || auth.currentUser?.displayName || 'Tutor').trim().slice(0, 128) || 'Tutor',
      ...(safeAvatar ? { tutorAvatar: safeAvatar } : {}),
      tutorUniversity: offer.tutorUniversity ? String(offer.tutorUniversity).trim().slice(0, 256) : undefined,
      tutorDepartment: offer.tutorDepartment ? String(offer.tutorDepartment).trim().slice(0, 128) : undefined,
      headline: offer.headline ? String(offer.headline).trim().slice(0, 256) : undefined,
      subjects: cleanSubjects.length > 0 ? cleanSubjects : ['General Teaching'],
      classes: cleanClasses.length > 0 ? cleanClasses : ['Class 9-10 (SSC)'],
      mediums: cleanMediums.length > 0 ? cleanMediums : ['Bangla Medium'],
      tuitionTypes: cleanTuitionTypes.length > 0 ? cleanTuitionTypes : ['Home Tuition'],
      division: offer.division ? String(offer.division).trim().slice(0, 64) : undefined,
      district: String(offer.district || 'Dhaka').trim().slice(0, 64) || 'Dhaka',
      upazila: offer.upazila ? String(offer.upazila).trim().slice(0, 64) : undefined,
      preferredAreas: cleanAreas,
      daysPerWeek: Math.max(1, Math.min(7, Math.round(Number(offer.daysPerWeek) || 3))),
      preferredTime: offer.preferredTime ? String(offer.preferredTime).trim().slice(0, 128) : undefined,
      expectedSalaryMin: cleanMin,
      expectedSalaryMax: cleanMax,
      isNegotiable: Boolean(offer.isNegotiable ?? true),
      preferredStudentGender: safeGender,
      availability: safeAvailability,
      experienceSummary: offer.experienceSummary ? String(offer.experienceSummary).trim().slice(0, 1024) : undefined,
      teachingMethod: offer.teachingMethod ? String(offer.teachingMethod).trim().slice(0, 2048) : undefined,
      status: 'open',
      isFeatured: false,
      postedDate: new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    const docRef = await addDoc(collection(db, path), cleanPublic);

    await notifyAdminsInFirestore({
      title: 'New Tutor Teaching Offer',
      message: `${cleanPublic.tutorName} posted a teaching offer "${cleanPublic.title}" in ${cleanPublic.district}.`,
      type: 'tuition',
      actionView: 'tutor-detail',
      targetId: offer.tutorId
    }).catch(() => undefined);

    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTutorOfferPostInFirestore(
  offerId: string,
  updates: Partial<TutorOfferPost>
): Promise<void> {
  const path = `tutorOfferPosts/${offerId}`;
  try {
    const clean = stripUndefined({ ...updates });
    delete clean.id;
    delete clean.tutorId;
    delete clean.createdAt;
    delete clean.isFeatured;
    delete clean.postedDate;

    if (typeof clean.title === 'string') clean.title = clean.title.trim().slice(0, 256);
    if (typeof clean.tutorName === 'string') clean.tutorName = clean.tutorName.trim().slice(0, 128);
    if (typeof clean.tutorAvatar === 'string') {
      const safeAvatar = sanitizePublicAvatarField(clean.tutorAvatar);
      if (safeAvatar) clean.tutorAvatar = safeAvatar;
      else delete clean.tutorAvatar;
    }
    if (typeof clean.tutorUniversity === 'string') clean.tutorUniversity = clean.tutorUniversity.trim().slice(0, 256);
    if (typeof clean.tutorDepartment === 'string') clean.tutorDepartment = clean.tutorDepartment.trim().slice(0, 128);
    if (typeof clean.headline === 'string') clean.headline = clean.headline.trim().slice(0, 256);
    if (Array.isArray(clean.subjects)) {
      clean.subjects = clean.subjects.map((s: string) => String(s).trim().slice(0, 64)).filter(Boolean).slice(0, 30);
    }
    if (Array.isArray(clean.classes)) {
      clean.classes = clean.classes.map((c: string) => String(c).trim().slice(0, 64)).filter(Boolean).slice(0, 20);
    }
    if (Array.isArray(clean.mediums)) {
      clean.mediums = clean.mediums.map((m: string) => String(m).trim().slice(0, 64)).filter(Boolean).slice(0, 10);
    }
    if (Array.isArray(clean.tuitionTypes)) {
      clean.tuitionTypes = clean.tuitionTypes.map((t: string) => String(t).trim().slice(0, 64)).filter(Boolean).slice(0, 10);
    }
    if (Array.isArray(clean.preferredAreas)) {
      clean.preferredAreas = clean.preferredAreas.map((a: string) => String(a).trim().slice(0, 128)).filter(Boolean).slice(0, 25);
    }
    if (typeof clean.division === 'string') clean.division = clean.division.trim().slice(0, 64);
    if (typeof clean.district === 'string') clean.district = clean.district.trim().slice(0, 64);
    if (typeof clean.upazila === 'string') clean.upazila = clean.upazila.trim().slice(0, 64);
    if (typeof clean.preferredTime === 'string') clean.preferredTime = clean.preferredTime.trim().slice(0, 128);
    if (typeof clean.experienceSummary === 'string') clean.experienceSummary = clean.experienceSummary.trim().slice(0, 1024);
    if (typeof clean.teachingMethod === 'string') clean.teachingMethod = clean.teachingMethod.trim().slice(0, 2048);
    if (clean.daysPerWeek !== undefined) {
      clean.daysPerWeek = Math.max(1, Math.min(7, Math.round(Number(clean.daysPerWeek) || 3)));
    }
    if (clean.expectedSalaryMin !== undefined) {
      clean.expectedSalaryMin = Math.max(0, Math.min(500000, Math.round(Number(clean.expectedSalaryMin) || 0)));
    }
    if (clean.expectedSalaryMax !== undefined) {
      const floor = typeof clean.expectedSalaryMin === 'number' ? clean.expectedSalaryMin : 0;
      clean.expectedSalaryMax = Math.max(floor, Math.min(500000, Math.round(Number(clean.expectedSalaryMax) || floor)));
    }
    clean.updatedAt = serverTimestamp();

    await updateDoc(doc(db, 'tutorOfferPosts', offerId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTutorOfferPostStatusInFirestore(
  offerId: string,
  status: TutorOfferPostStatus
): Promise<void> {
  const path = `tutorOfferPosts/${offerId}`;
  try {
    await updateDoc(doc(db, 'tutorOfferPosts', offerId), {
      status,
      updatedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTutorOfferPostInFirestore(offerId: string): Promise<void> {
  const path = `tutorOfferPosts/${offerId}`;
  try {
    await deleteDoc(doc(db, 'tutorOfferPosts', offerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function transferTuitionPostToTutorOfferInFirestore(
  post: TuitionPost,
  existingTutorProfile?: TutorProfile | null
): Promise<TutorOfferPost> {
  const path = `tutorOfferPosts (transfer from tuitionPosts/${post.id})`;
  try {
    const tutorId = String(post.learnerId || '').trim();
    if (!tutorId) {
      throw new Error('Original creator ID is missing on this post.');
    }

    const tutorProfile =
      existingTutorProfile || (await fetchTutorProfileById(tutorId).catch(() => null));

    const rawTitle = String(post.title || '').trim();
    const normalizedTitle = (
      rawTitle
        .replace(/Tutor Needed/gi, 'Tuition Available')
        .replace(/টিউটর প্রয়োজন/g, 'পড়াতে আগ্রহী') || 'Available for Tuition'
    )
      .trim()
      .slice(0, 256);

    const rawDesc = String(post.requirementsDescription || '').trim();
    const normalizedDesc = rawDesc
      .replace(/^Looking for an experienced tutor for/i, 'Experienced tutor available for')
      .trim();

    const cleanSubjects = (
      Array.isArray(post.subjects) && post.subjects.length > 0
        ? post.subjects
        : tutorProfile?.subjects && tutorProfile.subjects.length > 0
          ? tutorProfile.subjects
          : ['General Teaching']
    )
      .map(s => String(s || '').trim().slice(0, 64))
      .filter(Boolean)
      .slice(0, 30);

    const cleanClasses = (
      post.classGrade
        ? [post.classGrade]
        : tutorProfile?.classes && tutorProfile.classes.length > 0
          ? tutorProfile.classes
          : ['Class 9 - 10 (SSC)']
    )
      .map(c => String(c || '').trim().slice(0, 64))
      .filter(Boolean)
      .slice(0, 20);

    const cleanMediums = (
      post.medium
        ? [post.medium]
        : tutorProfile?.mediums && tutorProfile.mediums.length > 0
          ? tutorProfile.mediums
          : ['Bangla Medium']
    )
      .map(m => String(m || '').trim().slice(0, 64))
      .filter(Boolean)
      .slice(0, 10);

    const cleanTuitionTypes = (
      post.tuitionType
        ? [post.tuitionType]
        : tutorProfile?.tuitionTypes && tutorProfile.tuitionTypes.length > 0
          ? tutorProfile.tuitionTypes
          : ['Home Tuition']
    )
      .map(t => String(t || '').trim().slice(0, 64))
      .filter(Boolean)
      .slice(0, 10);

    const cleanAreas = (
      post.area
        ? [post.area]
        : tutorProfile?.preferredAreas && tutorProfile.preferredAreas.length > 0
          ? tutorProfile.preferredAreas
          : []
    )
      .map(a => String(a || '').trim().slice(0, 128))
      .filter(Boolean)
      .slice(0, 25);

    const salaryMin = Math.max(
      0,
      Math.min(500000, Math.round(Number(post.salaryOfferBDT) || tutorProfile?.expectedSalaryMin || 5000))
    );
    const salaryMax = Math.max(
      salaryMin,
      Math.min(500000, Math.round(Number(tutorProfile?.expectedSalaryMax) || salaryMin))
    );

    const tutorName =
      String(tutorProfile?.name || post.learnerName || 'Tutor').trim().slice(0, 128) || 'Tutor';
    const safeAvatar = sanitizePublicAvatarField(
      tutorProfile?.profilePhotoURL || tutorProfile?.avatar
    );
    const postedDate =
      typeof post.postedDate === 'string' && post.postedDate.trim().length > 0
        ? post.postedDate.trim().slice(0, 32)
        : new Date().toISOString().split('T')[0];

    const payload = stripUndefined({
      title: normalizedTitle,
      tutorId,
      tutorName,
      ...(safeAvatar ? { tutorAvatar: safeAvatar } : {}),
      tutorUniversity: tutorProfile?.university
        ? String(tutorProfile.university).trim().slice(0, 256)
        : undefined,
      tutorDepartment: tutorProfile?.department
        ? String(tutorProfile.department).trim().slice(0, 128)
        : undefined,
      headline: tutorProfile?.headline
        ? String(tutorProfile.headline).trim().slice(0, 256)
        : undefined,
      subjects: cleanSubjects.length > 0 ? cleanSubjects : ['General Teaching'],
      classes: cleanClasses.length > 0 ? cleanClasses : ['Class 9 - 10 (SSC)'],
      mediums: cleanMediums.length > 0 ? cleanMediums : ['Bangla Medium'],
      tuitionTypes: cleanTuitionTypes.length > 0 ? cleanTuitionTypes : ['Home Tuition'],
      division: (post.division || tutorProfile?.division)
        ? String(post.division || tutorProfile?.division).trim().slice(0, 64)
        : undefined,
      district: String(post.district || tutorProfile?.district || 'Dhaka').trim().slice(0, 64) || 'Dhaka',
      upazila: (post.upazila || post.area)
        ? String(post.upazila || post.area).trim().slice(0, 64)
        : undefined,
      preferredAreas: cleanAreas,
      daysPerWeek: Math.max(1, Math.min(7, Math.round(Number(post.daysPerWeek) || 3))),
      preferredTime: post.preferredTime ? String(post.preferredTime).trim().slice(0, 128) : undefined,
      expectedSalaryMin: salaryMin,
      expectedSalaryMax: salaryMax,
      isNegotiable: Boolean(post.isNegotiable ?? true),
      preferredStudentGender: 'Any' as const,
      availability:
        tutorProfile?.availability === 'Busy' ||
        tutorProfile?.availability === 'Available from Next Month'
          ? tutorProfile.availability
          : ('Available Now' as const),
      experienceSummary: tutorProfile?.experienceSummary
        ? String(tutorProfile.experienceSummary).trim().slice(0, 1024)
        : normalizedDesc
          ? normalizedDesc.slice(0, 1024)
          : undefined,
      teachingMethod: tutorProfile?.teachingStyleSummary
        ? String(tutorProfile.teachingStyleSummary).trim().slice(0, 2048)
        : normalizedDesc
          ? normalizedDesc.slice(0, 2048)
          : undefined,
      status: 'open' as const,
      isFeatured: false,
      postedDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    const offerRef = doc(collection(db, 'tutorOfferPosts'));
    const batch = writeBatch(db);
    batch.set(offerRef, payload);
    batch.delete(doc(db, 'tuitionPosts', post.id));
    await batch.commit();

    // Best-effort cleanup of optional private subdocument
    await deleteDoc(doc(db, 'tuitionPosts', post.id, 'private', 'contact')).catch(() => undefined);

    const nowIso = new Date().toISOString();
    return {
      id: offerRef.id,
      title: payload.title,
      tutorId,
      tutorName,
      tutorAvatar: safeAvatar || DEFAULT_PLACEHOLDER_AVATAR,
      tutorUniversity: payload.tutorUniversity || '',
      tutorDepartment: payload.tutorDepartment || '',
      headline: payload.headline || '',
      subjects: payload.subjects,
      classes: payload.classes,
      mediums: payload.mediums as CurriculumMedium[],
      tuitionTypes: payload.tuitionTypes as TuitionType[],
      division: payload.division || 'Dhaka',
      district: payload.district,
      upazila: payload.upazila || '',
      preferredAreas: payload.preferredAreas,
      daysPerWeek: payload.daysPerWeek,
      preferredTime: payload.preferredTime || '',
      expectedSalaryMin: salaryMin,
      expectedSalaryMax: salaryMax,
      isNegotiable: payload.isNegotiable,
      preferredStudentGender: payload.preferredStudentGender,
      availability: payload.availability,
      experienceSummary: payload.experienceSummary || '',
      teachingMethod: payload.teachingMethod || '',
      status: 'open',
      isFeatured: false,
      postedDate,
      createdAt: nowIso,
      updatedAt: nowIso
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -------------------------------------------------------------
// Applications CRUD (Deterministic Duplicate Prevention)
// -------------------------------------------------------------

export function buildApplicationDocId(tuitionPostId: string, tutorId: string): string {
  return `${tuitionPostId}_${tutorId}`;
}

export async function submitApplicationInFirestore(
  appData: Omit<Application, 'id' | 'appliedAt' | 'status'>
): Promise<string> {
  const deterministicId = buildApplicationDocId(appData.tuitionPostId, appData.tutorId);
  const path = `applications/${deterministicId}`;

  try {
    // 1. Verify live post exists and is still open
    const postRef = doc(db, 'tuitionPosts', appData.tuitionPostId);
    const postSnap = await getDoc(postRef);
    if (!postSnap.exists()) {
      throw new Error('This tuition post could not be found. It may have been removed.');
    }
    const postData = postSnap.data();
    if (postData.status !== 'open') {
      throw new Error('This tuition post is no longer accepting applications.');
    }
    if (postData.learnerId === appData.tutorId) {
      throw new Error('You cannot apply to your own tuition post.');
    }

    // 2. Prevent duplicate application
    const appRef = doc(db, 'applications', deterministicId);
    const existingApp = await getDoc(appRef);
    if (existingApp.exists()) {
      throw new Error('You have already applied to this tuition opportunity.');
    }

    // 3. Atomically create application & increment applicant counter
    const safeAppPayload = stripUndefined({ ...appData });
    delete (safeAppPayload as any).guardianWhatsApp;
    if (typeof safeAppPayload.tuitionTitle === 'string') safeAppPayload.tuitionTitle = safeAppPayload.tuitionTitle.trim().slice(0, 256);
    if (typeof safeAppPayload.learnerName === 'string') safeAppPayload.learnerName = safeAppPayload.learnerName.trim().slice(0, 128);
    if (typeof safeAppPayload.tutorName === 'string') safeAppPayload.tutorName = safeAppPayload.tutorName.trim().slice(0, 128);
    if (typeof safeAppPayload.tutorAvatar === 'string') {
      const cleanAppAvatar = sanitizeHttpOnlyAvatarField(safeAppPayload.tutorAvatar);
      if (cleanAppAvatar) {
        safeAppPayload.tutorAvatar = cleanAppAvatar;
      } else {
        delete safeAppPayload.tutorAvatar;
      }
    }
    if (typeof safeAppPayload.tutorUniversity === 'string') safeAppPayload.tutorUniversity = safeAppPayload.tutorUniversity.trim().slice(0, 128);
    if (typeof safeAppPayload.tutorDepartment === 'string') safeAppPayload.tutorDepartment = safeAppPayload.tutorDepartment.trim().slice(0, 128);
    if (typeof safeAppPayload.tutorAcademicYear === 'string') safeAppPayload.tutorAcademicYear = safeAppPayload.tutorAcademicYear.trim().slice(0, 64);
    if (typeof safeAppPayload.tutorWhatsApp === 'string') safeAppPayload.tutorWhatsApp = safeAppPayload.tutorWhatsApp.trim().slice(0, 32);
    if (typeof safeAppPayload.tutorFacebookUrl === 'string') safeAppPayload.tutorFacebookUrl = safeAppPayload.tutorFacebookUrl.trim().slice(0, 512);
    if (typeof safeAppPayload.introduction === 'string') safeAppPayload.introduction = safeAppPayload.introduction.trim().slice(0, 1024);
    if (typeof safeAppPayload.coverLetter === 'string') safeAppPayload.coverLetter = safeAppPayload.coverLetter.trim().slice(0, 2048);
    if (typeof safeAppPayload.experienceSummary === 'string') safeAppPayload.experienceSummary = safeAppPayload.experienceSummary.trim().slice(0, 1024);
    if (typeof safeAppPayload.suitabilityReason === 'string') safeAppPayload.suitabilityReason = safeAppPayload.suitabilityReason.trim().slice(0, 1024);
    if (typeof safeAppPayload.availableSchedule === 'string') safeAppPayload.availableSchedule = safeAppPayload.availableSchedule.trim().slice(0, 256);
    if (typeof safeAppPayload.additionalQualifications === 'string') safeAppPayload.additionalQualifications = safeAppPayload.additionalQualifications.trim().slice(0, 512);

    const batch = writeBatch(db);
    batch.set(appRef, {
      ...safeAppPayload,
      status: 'pending',
      appliedAt: new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    batch.update(postRef, {
      totalApplicants: increment(1),
      updatedAt: serverTimestamp()
    });
    await batch.commit();

    // 4. Notify guardian
    if (appData.learnerId) {
      await createNotificationInFirestore({
        userId: appData.learnerId,
        title: 'New Proposal Received',
        message: `${appData.tutorName} applied for "${appData.tuitionTitle}" at ৳${appData.proposedSalaryBDT.toLocaleString()}/mo.`,
        type: 'application',
        actionView: 'dashboard',
        targetId: deterministicId
      });
    }

    return deterministicId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateApplicationStatusInFirestore(
  appId: string,
  status: ApplicationStatus,
  note?: string,
  meta?: {
    tutorId?: string;
    learnerId?: string;
    tutorName?: string;
    tuitionTitle?: string;
    tuitionPostId?: string;
    guardianWhatsApp?: string;
  }
): Promise<void> {
  const path = `applications/${appId}`;
  try {
    const updatePayload: Record<string, any> = {
      status,
      updatedAt: serverTimestamp()
    };
    if (note !== undefined) updatePayload.feedbackNote = note;
    if (status === 'invited') {
      updatePayload.demoDate = new Date(Date.now() + 2 * 86400000).toISOString();
    }
    if (status === 'shortlisted' || status === 'invited' || status === 'accepted') {
      let resolvedGuardianWa = meta?.guardianWhatsApp || '';
      if (!resolvedGuardianWa && meta?.tuitionPostId) {
        const privPost = await fetchTuitionPrivateContact(meta.tuitionPostId);
        resolvedGuardianWa = privPost?.whatsappNumber || '';
      }
      if (resolvedGuardianWa) {
        updatePayload.guardianWhatsApp = resolvedGuardianWa;
      }
    }
    await updateDoc(doc(db, 'applications', appId), updatePayload);

    // Notify counterpart
    if (status === 'withdrawn' && meta?.learnerId) {
      await createNotificationInFirestore({
        userId: meta.learnerId,
        title: 'Application Withdrawn',
        message: `${meta.tutorName || 'A tutor'} withdrew their application for "${meta.tuitionTitle || 'your tuition post'}".`,
        type: 'application',
        actionView: 'dashboard',
        targetId: appId
      });
    } else if (meta?.tutorId && status !== 'withdrawn') {
      const labelMap: Record<ApplicationStatus, string> = {
        pending: 'Pending Review',
        shortlisted: 'Shortlisted',
        invited: 'Invited for Demo',
        accepted: 'Accepted & Selected',
        rejected: 'Declined',
        withdrawn: 'Withdrawn'
      };
      await createNotificationInFirestore({
        userId: meta.tutorId,
        title: `Application ${labelMap[status]}`,
        message: `Your proposal for "${meta.tuitionTitle || 'tuition'}" was marked as ${labelMap[status]}.${note ? ` Note: ${note}` : ''}`,
        type: 'application',
        actionView: 'dashboard',
        targetId: appId
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// -------------------------------------------------------------
// Direct Invitations CRUD
// -------------------------------------------------------------

export async function sendInvitationInFirestore(
  invitation: Omit<Invitation, 'id' | 'sentAt' | 'status'>
): Promise<string> {
  const path = 'invitations';
  try {
    const docRef = await addDoc(collection(db, path), stripUndefined({
      ...invitation,
      offerBDT: invitation.offerSalaryBDT,
      status: 'pending',
      sentAt: new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }));

    await createNotificationInFirestore({
      userId: invitation.tutorId,
      title: 'Direct Tuition Invitation',
      message: `${invitation.learnerName} invited you for ${invitation.classGrade} at ৳${invitation.offerSalaryBDT.toLocaleString()}/mo.`,
      type: 'invitation',
      actionView: 'dashboard',
      targetId: docRef.id
    });

    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondToInvitationInFirestore(
  invitationId: string,
  status: 'accepted' | 'declined',
  meta?: {
    learnerId?: string;
    tutorName?: string;
    classGrade?: string;
    tutorWhatsApp?: string;
    tutorFacebookUrl?: string;
  }
): Promise<void> {
  const path = `invitations/${invitationId}`;
  try {
    const updatePayload: Record<string, any> = {
      status,
      updatedAt: serverTimestamp()
    };
    if (status === 'accepted') {
      if (meta?.tutorWhatsApp) updatePayload.tutorWhatsApp = meta.tutorWhatsApp;
      if (meta?.tutorFacebookUrl) updatePayload.tutorFacebookUrl = meta.tutorFacebookUrl;
    }
    await updateDoc(doc(db, 'invitations', invitationId), updatePayload);

    if (meta?.learnerId) {
      await createNotificationInFirestore({
        userId: meta.learnerId,
        title: status === 'accepted' ? 'Invitation Accepted!' : 'Invitation Declined',
        message: `${meta.tutorName || 'The tutor'} has ${status} your direct tuition invitation for ${meta.classGrade || 'your student'}.`,
        type: 'invitation',
        actionView: 'dashboard',
        targetId: invitationId
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// -------------------------------------------------------------
// Saved Tutors & Saved Tuition Opportunities
// -------------------------------------------------------------

export async function toggleTutorFavouriteInFirestore(
  userId: string,
  tutorId: string,
  shouldSave: boolean
): Promise<void> {
  const docId = `${userId}_${tutorId}`;
  const path = `tutorFavourites/${docId}`;
  try {
    if (shouldSave) {
      await setDoc(doc(db, 'tutorFavourites', docId), {
        userId,
        tutorId,
        createdAt: serverTimestamp()
      });
    } else {
      await deleteDoc(doc(db, 'tutorFavourites', docId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function toggleSavedTuitionInFirestore(
  userId: string,
  tuitionPostId: string,
  shouldSave: boolean
): Promise<void> {
  const docId = `${userId}_${tuitionPostId}`;
  const path = `savedTuitions/${docId}`;
  try {
    if (shouldSave) {
      await setDoc(doc(db, 'savedTuitions', docId), {
        userId,
        tuitionPostId,
        createdAt: serverTimestamp()
      });
    } else {
      await deleteDoc(doc(db, 'savedTuitions', docId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// -------------------------------------------------------------
// Notifications
// -------------------------------------------------------------

export async function createNotificationInFirestore(
  notif: Omit<NotificationItem, 'id' | 'time' | 'read' | 'createdAt'> & { userId: string }
): Promise<void> {
  const path = 'notifications';
  try {
    await addDoc(collection(db, path), stripUndefined({
      ...notif,
      title: (notif.title || 'Notification').slice(0, 128),
      message: (notif.message || '').slice(0, 512),
      senderId: auth.currentUser?.uid || notif.userId,
      time: 'Just now',
      read: false,
      createdAt: serverTimestamp()
    }));
  } catch (err) {
    console.warn('Non-blocking notification creation skipped:', err);
  }
}

export async function notifyAdminsInFirestore(
  notif: Omit<NotificationItem, 'id' | 'time' | 'read' | 'createdAt' | 'userId'>
): Promise<void> {
  if (!auth.currentUser) return;
  await createNotificationInFirestore({
    ...notif,
    userId: 'ADMIN'
  });
}

export async function sendAdminDirectMessageInFirestore(params: {
  userId: string;
  title?: string;
  message: string;
}): Promise<void> {
  const sender = auth.currentUser;
  if (!sender) {
    throw new Error('Please sign in with your admin account first.');
  }
  const recipientId = (params.userId || '').trim();
  if (!recipientId || recipientId === 'ADMIN') {
    throw new Error('Target user ID is missing.');
  }
  const cleanMessage = (params.message || '').trim().slice(0, 512);
  if (!cleanMessage) {
    throw new Error('Please enter a message before sending.');
  }
  const cleanTitle =
    (params.title || 'Message from FeLoW WebStaR Admin').trim().slice(0, 128) ||
    'Message from FeLoW WebStaR Admin';

  const path = 'notifications';
  try {
    await addDoc(collection(db, path), {
      userId: recipientId,
      senderId: sender.uid,
      title: cleanTitle,
      message: cleanMessage,
      time: 'Just now',
      read: false,
      type: 'system',
      actionView: 'dashboard',
      targetId: recipientId,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationAsReadInFirestore(id: string): Promise<void> {
  const path = `notifications/${id}`;
  try {
    await updateDoc(doc(db, 'notifications', id), {
      read: true
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markAllNotificationsAsReadInFirestore(
  userId: string,
  includeAdmin = false
): Promise<void> {
  const path = 'notifications';
  try {
    const queries = [
      getDocs(query(collection(db, path), where('userId', '==', userId), where('read', '==', false)))
    ];
    if (includeAdmin) {
      queries.push(
        getDocs(query(collection(db, path), where('userId', '==', 'ADMIN'), where('read', '==', false)))
      );
    }
    const snapshots = await Promise.all(queries);
    const updates = snapshots.flatMap(snap =>
      snap.docs.map(d => updateDoc(doc(db, path, d.id), { read: true }))
    );
    await Promise.all(updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// -------------------------------------------------------------
// Verifications, Reports & Storage
// -------------------------------------------------------------

export async function submitVerificationInFirestore(req: {
  tutorId: string;
  tutorName: string;
  university: string;
  verificationType: 'identity' | 'institution' | 'qualification';
  documentName: string;
  documentUrl?: string;
}): Promise<string> {
  const path = 'verificationRequests';
  try {
    const cleanDocName = (req.documentName || 'Verification document').trim().slice(0, 256);
    const cleanDocUrl = sanitizeVerificationDocField(req.documentUrl);
    const docRef = await addDoc(collection(db, path), stripUndefined({
      ...req,
      tutorName: (req.tutorName || '').trim().slice(0, 128),
      university: (req.university || '').trim().slice(0, 256),
      documentName: cleanDocName,
      documentUrl: cleanDocUrl,
      status: 'pending',
      submittedAt: new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }));

    await notifyAdminsInFirestore({
      title: 'Verification Document Submitted',
      message: `${req.tutorName || 'A tutor'} uploaded ${req.verificationType} verification (${cleanDocName}).`,
      type: 'verification',
      actionView: 'admin',
      targetId: docRef.id
    });

    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateVerificationInFirestore(
  id: string,
  status: 'approved' | 'rejected',
  reason?: string
): Promise<{ tutorId: string; verificationType: 'identity' | 'institution' | 'qualification' } | null> {
  const path = `verificationRequests/${id}`;
  try {
    const reqRef = doc(db, 'verificationRequests', id);
    const reqSnap = await getDoc(reqRef);
    const reqData = reqSnap.exists() ? reqSnap.data() : null;

    await updateDoc(reqRef, {
      status,
      rejectionReason: status === 'rejected' ? (reason || 'Document unclear or invalid.').trim().slice(0, 512) : '',
      updatedAt: serverTimestamp()
    });

    if (reqData?.tutorId && reqData?.verificationType) {
      const tutorId = String(reqData.tutorId);
      const verificationType = reqData.verificationType as 'identity' | 'institution' | 'qualification';
      const tutorRef = doc(db, 'tutorProfiles', tutorId);
      const tutorSnap = await getDoc(tutorRef);

      if (tutorSnap.exists()) {
        const tData = tutorSnap.data();
        const prevVerification = tData.verification || {
          identity: { status: 'unverified' },
          institution: { status: 'unverified' },
          qualification: { status: 'unverified' }
        };
        const badgeLabelMap: Record<'identity' | 'institution' | 'qualification', string> = {
          identity: 'Identity Verified',
          institution: 'University Verified',
          qualification: 'Qualification Verified'
        };
        const badgeLabel = badgeLabelMap[verificationType];
        const prevBadges: string[] = Array.isArray(tData.badges) ? tData.badges : [];
        const updatedVerification = {
          ...prevVerification,
          [verificationType]: {
            ...(prevVerification[verificationType] || {}),
            status: status === 'approved' ? 'verified' : 'unverified',
            ...(status === 'approved' ? { verifiedAt: new Date().toISOString() } : {})
          }
        };
        const bothVerified =
          updatedVerification.identity?.status === 'verified' &&
          updatedVerification.institution?.status === 'verified';

        let nextBadges =
          status === 'approved'
            ? Array.from(new Set([...prevBadges, badgeLabel]))
            : prevBadges.filter(b => b !== badgeLabel && b !== 'Verified');

        if (bothVerified) {
          nextBadges = Array.from(new Set([...nextBadges, 'Verified']));
        }
        nextBadges = nextBadges.slice(0, 15);

        await updateDoc(tutorRef, {
          verification: updatedVerification,
          badges: nextBadges,
          updatedAt: serverTimestamp()
        });
      }

      await createNotificationInFirestore({
        userId: tutorId,
        title: status === 'approved' ? 'Verification Approved' : 'Verification Update',
        message:
          status === 'approved'
            ? `Your ${verificationType} document (${reqData.documentName || 'document'}) has been verified and a badge was added to your profile.`
            : `Your ${verificationType} verification was declined.${reason ? ` Reason: ${reason}` : ''}`,
        type: 'verification',
        actionView: 'dashboard',
        targetId: id
      });

      return { tutorId, verificationType };
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitReportInFirestore(
  report: Omit<ReportItem, 'id' | 'submittedAt' | 'status'>
): Promise<string> {
  const path = 'reports';
  try {
    const cleanTargetTitle = (report.targetTitle || 'Reported Item').trim().slice(0, 256) || 'Reported Item';
    const cleanReason = (report.reason || 'Policy violation').trim().slice(0, 1024) || 'Policy violation';
    const docRef = await addDoc(collection(db, path), stripUndefined({
      ...report,
      targetTitle: cleanTargetTitle,
      targetId: report.targetId ? report.targetId.trim().slice(0, 128) : undefined,
      reportedBy: report.reportedBy ? report.reportedBy.trim().slice(0, 128) : undefined,
      reason: cleanReason,
      status: 'pending',
      submittedAt: new Date().toISOString().split('T')[0],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }));

    await notifyAdminsInFirestore({
      title: 'New Safety Report Submitted',
      message: `${report.reportedBy || 'A user'} reported "${cleanTargetTitle}" (${cleanReason}).`,
      type: 'system',
      actionView: 'admin',
      targetId: docRef.id
    });

    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function resolveReportInFirestore(id: string): Promise<void> {
  const path = `reports/${id}`;
  try {
    await updateDoc(doc(db, 'reports', id), {
      status: 'resolved',
      updatedAt: serverTimestamp(),
      resolvedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTutorProfileInFirestore(
  tutorId: string,
  updates: Partial<TutorProfile>
): Promise<void> {
  return saveTutorProfileInFirestore(tutorId, updates);
}

export type UploadStage = 'preparing' | 'uploading' | 'saving';

export interface UploadProgressInfo {
  progress: number;
  bytesTransferred: number;
  totalBytes: number;
  stage: UploadStage;
}

export function mapStorageError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'storage/unauthorized':
      return 'Upload permission denied by Cloud Storage rules. Verify you are signed in with a verified Google account and Firebase Storage rules are deployed.';
    case 'storage/unauthenticated':
      return 'Your login session expired. Please sign in again and retry the upload.';
    case 'storage/canceled':
      return 'Upload was cancelled or stalled due to slow connection. Please retry.';
    case 'storage/quota-exceeded':
      return 'Cloud Storage quota exceeded. Contact support or upgrade the Firebase Storage plan.';
    case 'storage/retry-limit-exceeded':
      return 'Network timeout while uploading file. Check your connection and retry.';
    case 'storage/bucket-not-found':
    case 'storage/project-not-found':
      return 'Firebase Storage bucket is not initialized yet. Enable Storage in the Firebase Console and retry.';
    case 'storage/invalid-argument':
      return 'Unsupported file format or size. Please select a valid JPG, PNG, or WebP image.';
    case 'storage/unknown':
      return 'Could not reach Cloud Storage. Ensure Firebase Storage is enabled and CORS/rules are configured.';
    default:
      return error instanceof Error ? error.message : 'File upload failed. Please try again.';
  }
}

function shouldFallbackToCompactDataUrl(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  if (
    code === 'storage/bucket-not-found' ||
    code === 'storage/project-not-found' ||
    code === 'storage/unknown' ||
    code === 'storage/unauthorized' ||
    code === 'storage/retry-limit-exceeded' ||
    code === 'storage/canceled'
  ) {
    return true;
  }
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error || '').toLowerCase();
  return /stalled|timed out|timeout|network|cors|unauthorized|permission|bucket/.test(msg);
}

async function uploadFileResumableToStorage(
  storagePath: string,
  fileOrBlob: File | Blob,
  metadata: { contentType: string; cacheControl?: string; customMetadata?: Record<string, string> },
  onProgress?: (info: UploadProgressInfo) => void
): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google before uploading files.');
  }
  if (!user.emailVerified) {
    throw new Error('Please verify your Google account email before uploading files.');
  }

  // Refresh auth token before starting multipart/resumable Storage session
  try {
    await user.getIdToken();
  } catch (tokenErr) {
    throw new Error(mapStorageError(tokenErr));
  }

  const fileRef = ref(storage, storagePath);
  const totalSize = Math.max(1, fileOrBlob.size || 1);

  return await new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(fileRef, fileOrBlob, metadata);
    let lastBytesTransferred = 0;
    let settled = false;

    const clearWatchdog = () => {
      if (stallTimer !== undefined) {
        clearTimeout(stallTimer);
        stallTimer = undefined;
      }
    };

    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    const resetStallWatchdog = (ms: number) => {
      clearWatchdog();
      stallTimer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          task.cancel();
        } catch {
          // ignore cancel errors
        }
        reject(new Error('Upload stalled due to Storage rules or network delay.'));
      }, ms);
    };

    // Fail fast (8s) if zero bytes transfer so compact database persistence runs smoothly
    resetStallWatchdog(8000);

    task.on(
      'state_changed',
      (snapshot: UploadTaskSnapshot) => {
        if (settled) return;
        if (snapshot.bytesTransferred > lastBytesTransferred) {
          lastBytesTransferred = snapshot.bytesTransferred;
          resetStallWatchdog(18000);
        }
        const rawPct = Math.round((snapshot.bytesTransferred / Math.max(1, snapshot.totalBytes || totalSize)) * 100);
        // Scale upload byte progress across 12%..92% so preparing (0..12%) & saving (92..100%) stay smooth
        const scaledPct = Math.min(92, Math.max(12, 12 + Math.round(rawPct * 0.8)));
        onProgress?.({
          progress: scaledPct,
          bytesTransferred: snapshot.bytesTransferred,
          totalBytes: snapshot.totalBytes || totalSize,
          stage: 'uploading'
        });
      },
      (storageError) => {
        if (settled) return;
        settled = true;
        clearWatchdog();
        reject(storageError);
      },
      async () => {
        if (settled) return;
        clearWatchdog();
        try {
          onProgress?.({
            progress: 95,
            bytesTransferred: totalSize,
            totalBytes: totalSize,
            stage: 'saving'
          });
          const url = await withPromiseTimeout(
            getDownloadURL(task.snapshot.ref),
            10000,
            'Cloud Storage download URL'
          );
          if (!url || !/^https?:\/\//i.test(url)) {
            throw new Error('Cloud Storage returned an invalid download URL.');
          }
          settled = true;
          resolve(url);
        } catch (urlErr) {
          settled = true;
          reject(urlErr);
        }
      }
    );
  });
}

export async function uploadDocumentToStorage(
  tutorId: string,
  file: File,
  onProgress?: (info: UploadProgressInfo) => void
): Promise<string> {
  onProgress?.({
    progress: 8,
    bytesTransferred: 0,
    totalBytes: Math.max(1, file.size),
    stage: 'preparing'
  });

  const prepared = await prepareDocumentFileForUpload(file);
  const ext = prepared.contentType === 'application/pdf' ? 'pdf' : 'jpg';
  const safeStem = (file.name || 'document')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._\-]/g, '_')
    .slice(0, 40) || 'document';
  const storagePath = `verifications/${tutorId}/${Date.now()}_${safeStem}.${ext}`;

  try {
    return await uploadFileResumableToStorage(
      storagePath,
      prepared.file,
      {
        contentType: prepared.contentType,
        customMetadata: {
          uploadedBy: tutorId,
          originalName: (file.name || 'document').slice(0, 100)
        }
      },
      onProgress
    );
  } catch (storageErr) {
    if (shouldFallbackToCompactDataUrl(storageErr)) {
      console.warn('Cloud Storage unavailable for document upload; falling back to compact verified document payload:', storageErr);
      try {
        onProgress?.({
          progress: 70,
          bytesTransferred: prepared.file.size,
          totalBytes: prepared.file.size,
          stage: 'uploading'
        });
        const compactDoc = await fileToCompactDocumentDataUrl(file);
        onProgress?.({
          progress: 95,
          bytesTransferred: prepared.file.size,
          totalBytes: prepared.file.size,
          stage: 'saving'
        });
        return compactDoc;
      } catch (fallbackErr) {
        throw new Error(
          fallbackErr instanceof Error ? fallbackErr.message : mapStorageError(storageErr)
        );
      }
    }
    throw new Error(mapStorageError(storageErr));
  }
}

export async function uploadAvatarToStorage(
  userId: string,
  file: File,
  onProgress?: (info: UploadProgressInfo) => void
): Promise<string> {
  onProgress?.({
    progress: 8,
    bytesTransferred: 0,
    totalBytes: Math.max(1, file.size),
    stage: 'preparing'
  });

  const prepared = await prepareAvatarImageFile(file);
  const ext = prepared.type === 'image/png' ? 'png' : prepared.type === 'image/webp' ? 'webp' : 'jpg';
  const storagePath = `avatars/${userId}/${Date.now()}.${ext}`;

  try {
    return await uploadFileResumableToStorage(
      storagePath,
      prepared,
      {
        contentType: prepared.type,
        cacheControl: 'public,max-age=31536000',
        customMetadata: {
          uploadedBy: userId
        }
      },
      onProgress
    );
  } catch (storageErr) {
    if (shouldFallbackToCompactDataUrl(storageErr)) {
      console.warn('Cloud Storage unavailable for avatar upload; falling back to compact compressed JPEG payload:', storageErr);
      try {
        onProgress?.({
          progress: 70,
          bytesTransferred: prepared.size,
          totalBytes: prepared.size,
          stage: 'uploading'
        });
        const compactDataUrl = await fileToCompactAvatarDataUrl(file);
        onProgress?.({
          progress: 95,
          bytesTransferred: prepared.size,
          totalBytes: prepared.size,
          stage: 'saving'
        });
        return compactDataUrl;
      } catch (fallbackErr) {
        throw new Error(
          fallbackErr instanceof Error ? fallbackErr.message : mapStorageError(storageErr)
        );
      }
    }
    throw new Error(mapStorageError(storageErr));
  }
}

export async function deleteStorageFileByUrl(uid: string, fileUrl?: string | null): Promise<void> {
  if (!uid || !fileUrl) return;
  if (!fileUrl.includes('firebasestorage.googleapis.com') && !fileUrl.includes('firebasestorage.app')) {
    return;
  }
  // Only delete avatars owned by this user
  if (!fileUrl.includes(`avatars%2F${encodeURIComponent(uid)}%2F`) && !fileUrl.includes(`avatars/${uid}/`)) {
    return;
  }
  try {
    const targetRef = ref(storage, fileUrl);
    await deleteObject(targetRef);
  } catch {
    // Non-blocking best-effort cleanup of superseded avatar
  }
}

export async function persistUserAvatarInFirestore(
  uid: string,
  photoUrl: string,
  previousPhotoUrl?: string | null
): Promise<void> {
  const cleanPhotoUrl = sanitizePublicAvatarField(photoUrl);
  if (!uid || !cleanPhotoUrl) {
    throw new Error('Could not prepare a valid image URL for profile storage.');
  }

  const userRef = doc(db, 'users', uid);
  const tutorRef = doc(db, 'tutorProfiles', uid);
  try {
    const [userSnap, tutorSnap] = await Promise.all([getDoc(userRef), getDoc(tutorRef)]);

    if (tutorSnap.exists()) {
      const tData = tutorSnap.data() || {};
      const tutorPatch: Record<string, any> = {
        avatar: cleanPhotoUrl,
        profilePhotoURL: cleanPhotoUrl,
        updatedAt: serverTimestamp()
      };
      if (!tData.uid) tutorPatch.uid = uid;
      if (typeof tData.name !== 'string' || !tData.name.trim()) {
        tutorPatch.name = (auth.currentUser?.displayName || 'Tutor').trim().slice(0, 128) || 'Tutor';
      }
      if (typeof tData.university !== 'string') tutorPatch.university = '';
      if (typeof tData.department !== 'string') tutorPatch.department = '';
      if (typeof tData.district !== 'string' || !tData.district.trim()) tutorPatch.district = 'Dhaka';
      if (!isValidExistingCreatedAt(tData.createdAt)) {
        tutorPatch.createdAt = serverTimestamp();
      }
      if (typeof tData.rating !== 'number') tutorPatch.rating = 0;
      if (typeof tData.reviewCount !== 'number') tutorPatch.reviewCount = 0;
      if (typeof tData.completedTuitionsCount !== 'number') tutorPatch.completedTuitionsCount = 0;
      if (typeof tData.isFeatured !== 'boolean') tutorPatch.isFeatured = false;
      if (!Array.isArray(tData.badges)) tutorPatch.badges = [];
      if (
        !tData.verification ||
        typeof tData.verification !== 'object' ||
        !tData.verification.identity ||
        !tData.verification.institution ||
        !tData.verification.qualification
      ) {
        tutorPatch.verification = {
          identity: tData.verification?.identity || { status: 'unverified' },
          institution: tData.verification?.institution || { status: 'unverified' },
          qualification: tData.verification?.qualification || { status: 'unverified' }
        };
      }
      // Strip any legacy non-schema keys from older documents so strict validation passes cleanly
      for (const existingKey of Object.keys(tData)) {
        if (!ALLOWED_TUTOR_PROFILE_DOC_KEYS.has(existingKey)) {
          tutorPatch[existingKey] = deleteField();
        }
      }
      await updateDoc(tutorRef, tutorPatch);
    }

    if (userSnap.exists()) {
      const uData = userSnap.data() || {};
      await updateDoc(
        userRef,
        stripUndefined({
          photoURL: cleanPhotoUrl,
          ...(uData.createdAt instanceof Timestamp ? {} : { createdAt: serverTimestamp() }),
          updatedAt: serverTimestamp()
        })
      );
    } else if (auth.currentUser?.uid === uid) {
      const isHiddenAdminLogin = isHiddenAdminEmail(auth.currentUser.email);
      await setDoc(
        userRef,
        stripUndefined({
          uid,
          name: (auth.currentUser.displayName || 'FeLoW WebStaR User').trim().slice(0, 128),
          email: (auth.currentUser.email || '').trim().slice(0, 128),
          phone: (auth.currentUser.phoneNumber || '').trim().slice(0, 32),
          whatsappNumber: (auth.currentUser.phoneNumber || '').trim().slice(0, 32),
          photoURL: cleanPhotoUrl,
          activeRole: isHiddenAdminLogin ? 'admin' : tutorSnap.exists() ? 'tutor' : 'learner',
          availableRoles: isHiddenAdminLogin ? ['admin'] : [tutorSnap.exists() ? 'tutor' : 'learner'],
          learnerSubtype: 'guardian',
          division: 'Dhaka',
          district: 'Dhaka',
          area: 'Dhanmondi',
          phoneVisibility: false,
          accountStatus: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        })
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }

  if (previousPhotoUrl && previousPhotoUrl !== cleanPhotoUrl) {
    void deleteStorageFileByUrl(uid, previousPhotoUrl);
  }
}

async function deleteDocsFromQuery(q: ReturnType<typeof query>): Promise<void> {
  try {
    const snap = await getDocs(q);
    if (snap.empty) return;
    const chunks: (typeof snap.docs)[] = [];
    for (let i = 0; i < snap.docs.length; i += 400) {
      chunks.push(snap.docs.slice(i, i + 400));
    }
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      chunk.forEach(d => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (err) {
    console.warn('Non-blocking cleanup step skipped:', err);
  }
}

export async function deleteUserAccountFromFirebase(): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first to delete your account.');
  }

  const uid = user.uid;

  // Re-authenticate proactively inside the click gesture if session is older than 4 minutes
  // so the user isn't wiped in Firestore and then blocked by auth/requires-recent-login.
  const lastSignInMs = user.metadata.lastSignInTime ? Date.parse(user.metadata.lastSignInTime) : 0;
  const isStaleSession = !lastSignInMs || Date.now() - lastSignInMs > 4 * 60 * 1000;
  if (isStaleSession) {
    try {
      await reauthenticateWithPopup(user, googleProvider);
    } catch (reauthErr: any) {
      if (reauthErr?.code === 'auth/popup-closed-by-user' || reauthErr?.code === 'auth/cancelled-popup-request') {
        throw new Error('Google verification popup was closed. Account deletion was cancelled.');
      }
      throw reauthErr;
    }
  }

  // 1. Delete user's tuition posts and their private contact subdocs
  try {
    const postsSnap = await getDocs(query(collection(db, 'tuitionPosts'), where('learnerId', '==', uid), limit(200)));
    for (const postDoc of postsSnap.docs) {
      await deleteDoc(doc(db, 'tuitionPosts', postDoc.id, 'private', 'contact')).catch(() => undefined);
      await deleteDoc(postDoc.ref).catch(() => undefined);
    }
  } catch (err) {
    console.warn('Tuition post cleanup warning:', err);
  }

  // 2. Delete user-scoped bookmarks, notifications, applications, invitations, and verifications
  await Promise.all([
    deleteDocsFromQuery(query(collection(db, 'tutorOfferPosts'), where('tutorId', '==', uid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'tutorFavourites'), where('userId', '==', uid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'savedTuitions'), where('userId', '==', uid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'notifications'), where('userId', '==', uid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'applications'), where('tutorId', '==', uid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'applications'), where('learnerId', '==', uid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'invitations'), where('tutorId', '==', uid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'invitations'), where('learnerId', '==', uid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'verificationRequests'), where('tutorId', '==', uid), limit(100))),
    deleteDocsFromQuery(query(collection(db, 'pushSubscriptions'), where('userId', '==', uid), limit(50))),
    deleteDocsFromQuery(query(collection(db, 'tutorProfiles', uid, 'reviews'), limit(200)))
  ]);

  // 2b. Clean up deduplicated audience role registration & decrement public stats atomically
  try {
    const regRef = doc(db, 'userRoleRegistrations', uid);
    const statsRef = doc(db, 'publicStats', 'marketplace');
    const [regSnap, statsSnap] = await Promise.all([getDoc(regRef), getDoc(statsRef)]);
    if (regSnap.exists()) {
      const reg = regSnap.data();
      const prevTutor = reg.isTutor === true ? 1 : 0;
      const prevGuardian = reg.learnerSubtype === 'guardian' ? 1 : 0;
      const prevStudent = reg.learnerSubtype === 'student' ? 1 : 0;
      const batch = writeBatch(db);
      batch.delete(regRef);
      if (statsSnap.exists()) {
        batch.update(statsRef, {
          tutorCount: increment(-prevTutor),
          guardianCount: increment(-prevGuardian),
          studentCount: increment(-prevStudent),
          updatedAt: serverTimestamp()
        });
      }
      await batch.commit();
    }
  } catch (statsErr) {
    console.warn('Non-blocking stats cleanup warning:', statsErr);
  }

  // 3. Delete tutor profile, tutor private contact, learner profile, and root user record
  await Promise.all([
    deleteDoc(doc(db, 'tutorProfiles', uid, 'private', 'contact')).catch(() => undefined),
    deleteDoc(doc(db, 'tutorProfiles', uid)).catch(() => undefined),
    deleteDoc(doc(db, 'learnerProfiles', uid)).catch(() => undefined),
    deleteDoc(doc(db, 'users', uid)).catch(() => undefined)
  ]);

  tutorContactCache.delete(uid);

  // 4. Delete Firebase Auth account
  try {
    await deleteUser(user);
  } catch (err: any) {
    if (err?.code === 'auth/requires-recent-login') {
      await reauthenticateWithPopup(user, googleProvider);
      await deleteUser(user);
    } else {
      throw err;
    }
  }
}

export async function adminDeleteUserAccountInFirestore(targetUid: string): Promise<void> {
  const adminUser = auth.currentUser;
  const cleanTargetUid = (targetUid || '').trim();
  if (!adminUser || !adminUser.emailVerified) {
    throw new Error('Please sign in with an admin account to delete users.');
  }
  if (!cleanTargetUid) {
    throw new Error('Invalid user account ID.');
  }
  if (cleanTargetUid === adminUser.uid) {
    throw new Error('Admin account cannot be deleted.');
  }

  const [targetUserSnap, targetTutorSnap, targetLearnerSnap] = await Promise.all([
    getDoc(doc(db, 'users', cleanTargetUid)).catch(() => null),
    getDoc(doc(db, 'tutorProfiles', cleanTargetUid)).catch(() => null),
    getDoc(doc(db, 'learnerProfiles', cleanTargetUid)).catch(() => null)
  ]);

  const targetUserData = targetUserSnap?.exists() ? targetUserSnap.data() || {} : {};
  const targetTutorData = targetTutorSnap?.exists() ? targetTutorSnap.data() || {} : {};
  const targetLearnerData = targetLearnerSnap?.exists() ? targetLearnerSnap.data() || {} : {};

  if (
    isHiddenAdminEmail(targetUserData.email) ||
    isHiddenAdminEmail(targetTutorData.email) ||
    isHiddenAdminName(targetUserData.name) ||
    isHiddenAdminName(targetTutorData.name) ||
    isHiddenAdminName(targetLearnerData.name) ||
    targetUserData.activeRole === 'admin'
  ) {
    throw new Error('The protected admin account cannot be deleted.');
  }

  // 1. Delete user's tuition posts and their private contact subdocs
  try {
    const postsSnap = await getDocs(
      query(collection(db, 'tuitionPosts'), where('learnerId', '==', cleanTargetUid), limit(200))
    );
    for (const postDoc of postsSnap.docs) {
      await deleteDoc(doc(db, 'tuitionPosts', postDoc.id, 'private', 'contact')).catch(() => undefined);
      await deleteDoc(postDoc.ref).catch(() => undefined);
    }
  } catch (err) {
    console.warn('Admin delete tuitionPosts cleanup warning:', err);
  }

  // 2. Delete all scoped records & subcollections owned by or targeting this user
  await Promise.all([
    deleteDocsFromQuery(query(collection(db, 'tutorOfferPosts'), where('tutorId', '==', cleanTargetUid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'tutorFavourites'), where('userId', '==', cleanTargetUid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'tutorFavourites'), where('tutorId', '==', cleanTargetUid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'savedTuitions'), where('userId', '==', cleanTargetUid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'notifications'), where('userId', '==', cleanTargetUid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'applications'), where('tutorId', '==', cleanTargetUid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'applications'), where('learnerId', '==', cleanTargetUid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'invitations'), where('tutorId', '==', cleanTargetUid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'invitations'), where('learnerId', '==', cleanTargetUid), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'verificationRequests'), where('tutorId', '==', cleanTargetUid), limit(100))),
    deleteDocsFromQuery(query(collection(db, 'reports'), where('reportedById', '==', cleanTargetUid), limit(100))),
    deleteDocsFromQuery(query(collection(db, 'reports'), where('targetId', '==', cleanTargetUid), limit(100))),
    deleteDocsFromQuery(query(collection(db, 'pushSubscriptions'), where('userId', '==', cleanTargetUid), limit(50))),
    deleteDocsFromQuery(query(collection(db, 'tutorProfiles', cleanTargetUid, 'reviews'), limit(200))),
    deleteDocsFromQuery(query(collection(db, 'tutorProfiles', cleanTargetUid, 'profileViews'), limit(300)))
  ]);

  // 3. Clean up role registration & decrement live publicStats counters safely
  try {
    const regRef = doc(db, 'userRoleRegistrations', cleanTargetUid);
    const statsRef = doc(db, 'publicStats', 'marketplace');
    const [regSnap, statsSnap] = await Promise.all([getDoc(regRef), getDoc(statsRef)]);
    if (regSnap.exists()) {
      const reg = regSnap.data();
      const prevTutor = reg.isTutor === true ? 1 : 0;
      const prevGuardian = reg.learnerSubtype === 'guardian' ? 1 : 0;
      const prevStudent = reg.learnerSubtype === 'student' ? 1 : 0;
      const batch = writeBatch(db);
      batch.delete(regRef);
      if (statsSnap.exists()) {
        const curStats = statsSnap.data() || {};
        batch.set(statsRef, {
          tutorCount: Math.max(0, Number(curStats.tutorCount || 0) - prevTutor),
          guardianCount: Math.max(0, Number(curStats.guardianCount || 0) - prevGuardian),
          studentCount: Math.max(0, Number(curStats.studentCount || 0) - prevStudent),
          updatedAt: serverTimestamp()
        });
      }
      await batch.commit();
    }
  } catch (statsErr) {
    console.warn('Admin delete stats cleanup warning:', statsErr);
  }

  // 4. Delete tutor profile, private contact, learner profile, and root user account document
  await Promise.all([
    deleteDoc(doc(db, 'tutorProfiles', cleanTargetUid, 'private', 'contact')).catch(() => undefined),
    deleteDoc(doc(db, 'tutorProfiles', cleanTargetUid)).catch(() => undefined),
    deleteDoc(doc(db, 'learnerProfiles', cleanTargetUid)).catch(() => undefined),
    deleteDoc(doc(db, 'users', cleanTargetUid)).catch(() => undefined)
  ]);

  tutorContactCache.delete(cleanTargetUid);
}

// -------------------------------------------------------------
// Web Push Subscription Helpers (Owner-Scoped in Firestore)
// -------------------------------------------------------------

function hashEndpointForDocId(uid: string, endpoint: string): string {
  let hash = 5381;
  for (let i = 0; i < endpoint.length; i += 1) {
    hash = ((hash << 5) + hash) ^ endpoint.charCodeAt(i);
  }
  const suffix = Math.abs(hash >>> 0).toString(36);
  return `${uid}_${suffix}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

export async function getCurrentUserIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    return await user.getIdToken();
  } catch {
    return null;
  }
}

export async function savePushSubscriptionInFirestore(
  uid: string,
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } }
): Promise<void> {
  if (!uid || !subscription?.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
    throw new Error('Invalid push subscription data.');
  }
  const subId = hashEndpointForDocId(uid, subscription.endpoint);
  const subRef = doc(db, 'pushSubscriptions', subId);
  const userAgent =
    typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 256) : undefined;

  try {
    const existingSnap = await getDoc(subRef);
    const payload: Record<string, unknown> = {
      userId: uid,
      endpoint: subscription.endpoint.slice(0, 2048),
      keys: {
        p256dh: subscription.keys.p256dh.slice(0, 256),
        auth: subscription.keys.auth.slice(0, 128)
      },
      updatedAt: serverTimestamp()
    };
    if (userAgent) payload.userAgent = userAgent;

    if (existingSnap.exists()) {
      const existingData = existingSnap.data() || {};
      if (existingData.createdAt instanceof Timestamp) {
        await updateDoc(subRef, payload);
      } else {
        await updateDoc(subRef, {
          ...payload,
          createdAt: serverTimestamp()
        });
      }
    } else {
      await setDoc(subRef, {
        ...payload,
        createdAt: serverTimestamp()
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pushSubscriptions/${subId}`);
  }
}

export async function deletePushSubscriptionFromFirestore(
  uid: string,
  endpoint: string
): Promise<void> {
  if (!uid || !endpoint) return;
  const subId = hashEndpointForDocId(uid, endpoint);
  try {
    await deleteDoc(doc(db, 'pushSubscriptions', subId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pushSubscriptions/${subId}`);
  }
}

// -------------------------------------------------------------
// Tutor Profile Views Analytics
// -------------------------------------------------------------

const recordedProfileViewsToday = new Set<string>();

function getLocalTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function recordTutorProfileViewInFirestore(
  tutorId: string,
  source = 'profile'
): Promise<void> {
  const viewer = auth.currentUser;
  const targetTutorId = (tutorId || '').trim();
  if (!viewer || !viewer.emailVerified || !targetTutorId || targetTutorId === viewer.uid) {
    return;
  }

  const todayKey = getLocalTodayKey();
  const dedupeKey = `felow_pv_${viewer.uid}_${targetTutorId}_${todayKey}`;
  if (recordedProfileViewsToday.has(dedupeKey)) {
    return;
  }
  try {
    if (typeof window !== 'undefined' && window.localStorage.getItem(dedupeKey) === '1') {
      recordedProfileViewsToday.add(dedupeKey);
      return;
    }
  } catch {
    // Ignore storage quota/privacy mode failures
  }

  // Mark optimistic dedupe immediately to avoid duplicate concurrent writes in React StrictMode
  recordedProfileViewsToday.add(dedupeKey);

  const compactDate = todayKey.replace(/-/g, '');
  const viewId = `${viewer.uid}_${compactDate}_${Date.now().toString(36)}`
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 128);
  const path = `tutorProfiles/${targetTutorId}/profileViews/${viewId}`;

  try {
    await setDoc(doc(db, 'tutorProfiles', targetTutorId, 'profileViews', viewId), {
      tutorId: targetTutorId,
      viewerId: viewer.uid,
      viewedDate: todayKey,
      source: (source || 'profile').trim().slice(0, 64) || 'profile',
      createdAt: serverTimestamp()
    });
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(dedupeKey, '1');
      }
    } catch {
      // Ignore storage write errors
    }
  } catch (error) {
    recordedProfileViewsToday.delete(dedupeKey);
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// -------------------------------------------------------------
// Public Marketplace Audience Counters (Deduplicated & Atomic)
// -------------------------------------------------------------

export async function syncMarketplaceUserRoleInFirestore(
  uid: string,
  opts: { markTutor?: boolean; learnerSubtype?: 'student' | 'guardian' }
): Promise<void> {
  if (!uid || !auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  try {
    const regRef = doc(db, 'userRoleRegistrations', uid);
    const statsRef = doc(db, 'publicStats', 'marketplace');
    const [regSnap, statsSnap] = await Promise.all([getDoc(regRef), getDoc(statsRef)]);

    const prevData = regSnap.exists() ? regSnap.data() : null;
    const prevIsTutor = prevData?.isTutor === true;
    const prevSubtype: 'student' | 'guardian' | 'none' =
      prevData?.learnerSubtype === 'student' || prevData?.learnerSubtype === 'guardian'
        ? prevData.learnerSubtype
        : 'none';

    const nextIsTutor = Boolean(prevIsTutor || opts.markTutor);
    // Mutual exclusion matching AdminDashboard: tutors are counted exclusively as tutors.
    const nextSubtype: 'student' | 'guardian' | 'none' = nextIsTutor
      ? 'none'
      : opts.learnerSubtype
        ? opts.learnerSubtype
        : prevSubtype === 'student' || prevSubtype === 'guardian'
          ? prevSubtype
          : 'guardian';

    const prevTutorInt = prevIsTutor ? 1 : 0;
    const nextTutorInt = nextIsTutor ? 1 : 0;
    const prevGuardianInt = !prevIsTutor && prevSubtype === 'guardian' ? 1 : 0;
    const nextGuardianInt = !nextIsTutor && nextSubtype === 'guardian' ? 1 : 0;
    const prevStudentInt = !prevIsTutor && prevSubtype === 'student' ? 1 : 0;
    const nextStudentInt = !nextIsTutor && nextSubtype === 'student' ? 1 : 0;

    if (
      regSnap.exists() &&
      statsSnap.exists() &&
      prevIsTutor === nextIsTutor &&
      prevSubtype === nextSubtype &&
      prevTutorInt === nextTutorInt &&
      prevGuardianInt === nextGuardianInt &&
      prevStudentInt === nextStudentInt
    ) {
      return;
    }

    const batch = writeBatch(db);
    if (regSnap.exists()) {
      batch.update(regRef, {
        isTutor: nextIsTutor,
        learnerSubtype: nextSubtype,
        updatedAt: serverTimestamp()
      });
    } else {
      batch.set(regRef, {
        uid,
        isTutor: nextIsTutor,
        learnerSubtype: nextSubtype,
        updatedAt: serverTimestamp()
      });
    }

    if (statsSnap.exists()) {
      const deltaTutor = nextTutorInt - (prevData?.isTutor === true ? 1 : 0);
      const deltaGuardian = nextGuardianInt - (prevData?.learnerSubtype === 'guardian' ? 1 : 0);
      const deltaStudent = nextStudentInt - (prevData?.learnerSubtype === 'student' ? 1 : 0);
      if (deltaTutor !== 0 || deltaGuardian !== 0 || deltaStudent !== 0) {
        batch.update(statsRef, {
          tutorCount: increment(deltaTutor),
          guardianCount: increment(deltaGuardian),
          studentCount: increment(deltaStudent),
          updatedAt: serverTimestamp()
        });
      }
    } else {
      batch.set(statsRef, {
        tutorCount: nextTutorInt,
        guardianCount: nextGuardianInt,
        studentCount: nextStudentInt,
        updatedAt: serverTimestamp()
      });
    }

    await batch.commit();
  } catch (err) {
    console.warn('Non-blocking marketplace role counter sync skipped:', err);
  }
}

export async function reconcileMarketplaceStatsInFirestore(
  stats: Omit<MarketplaceStats, 'updatedAt'>
): Promise<void> {
  if (!auth.currentUser) return;
  try {
    const cleanStats = {
      tutorCount: Math.max(0, Math.round(Number(stats.tutorCount) || 0)),
      guardianCount: Math.max(0, Math.round(Number(stats.guardianCount) || 0)),
      studentCount: Math.max(0, Math.round(Number(stats.studentCount) || 0)),
      updatedAt: serverTimestamp()
    };
    await setDoc(doc(db, 'publicStats', 'marketplace'), cleanStats);
  } catch (err) {
    console.warn('reconcileMarketplaceStatsInFirestore warning:', err);
  }
}

export async function reconcileMarketplaceDirectoryAndStatsInFirestore(
  users: UserAccount[],
  tutorProfiles: TutorProfile[],
  learnerProfiles: LearnerProfile[]
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  try {
    const hiddenAdminUids = collectHiddenAdminUids(users, tutorProfiles, learnerProfiles);
    const visibleUsers = users.filter(u => !hiddenAdminUids.has(u.id) && !isHiddenAdminAccount(u));
    const visibleTutorProfiles = tutorProfiles.filter(t => {
      const tid = t.uid || t.id;
      return !hiddenAdminUids.has(tid) && !isHiddenAdminAccount(t);
    });
    const visibleLearnerProfiles = learnerProfiles.filter(l => !hiddenAdminUids.has(l.uid));

    const existingTutorUidSet = new Set<string>();
    visibleTutorProfiles.forEach(t => {
      const tid = t.uid || t.id;
      if (tid) existingTutorUidSet.add(tid);
    });

    const missingTutorBackfills: TutorProfile[] = [];
    const pendingTutorVisibilityPatches: string[] = [];

    visibleTutorProfiles.forEach(t => {
      const tid = t.uid || t.id;
      if (tid && t.profileVisibility !== 'public' && t.profileVisibility !== 'hidden') {
        pendingTutorVisibilityPatches.push(tid);
      }
    });

    visibleUsers.forEach(u => {
      if (!u.id) return;
      const hasTutorRole =
        u.role === 'tutor' ||
        (Array.isArray(u.availableRoles) && u.availableRoles.includes('tutor'));
      if (hasTutorRole && !existingTutorUidSet.has(u.id)) {
        existingTutorUidSet.add(u.id);
        missingTutorBackfills.push({
          id: u.id,
          uid: u.id,
          name: (u.name || 'Tutor').trim().slice(0, 128) || 'Tutor',
          gender: 'Male',
          avatar: sanitizePublicAvatarField(u.avatar) || DEFAULT_PLACEHOLDER_AVATAR,
          profilePhotoURL: sanitizePublicAvatarField(u.avatar) || DEFAULT_PLACEHOLDER_AVATAR,
          headline: '',
          bio: '',
          university: u.university || '',
          degree: '',
          department: u.department || '',
          academicYear: u.academicYear || '',
          passingYear: '',
          gpa: '',
          division: u.division || 'Dhaka',
          district: u.district || 'Dhaka',
          preferredAreas: u.area ? [u.area] : [],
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
          phone: '',
          whatsappConsent: true,
          whatsappPublic: false,
          profileVisibility: 'public',
          contactVisibility: 'authenticated',
          isPublished: false,
          email: u.email || '',
          availability: 'Available Now',
          teachingStyleSummary: '',
          profileCompletion: 20,
          reviews: []
        });
      }
    });

    const allTutorProfilesForCounting = [...visibleTutorProfiles, ...missingTutorBackfills];
    const computed = computeMarketplaceAudienceCounts(
      visibleUsers,
      allTutorProfilesForCounting,
      visibleLearnerProfiles
    );
    const statsRef = doc(db, 'publicStats', 'marketplace');
    const [statsSnap, regsSnap] = await Promise.all([
      getDoc(statsRef),
      getDocs(collection(db, 'userRoleRegistrations'))
    ]);

    const currentStats = statsSnap.exists() ? statsSnap.data() || {} : null;
    const statsNeedUpdate =
      !currentStats ||
      Number(currentStats.tutorCount) !== computed.tutorCount ||
      Number(currentStats.guardianCount) !== computed.guardianCount ||
      Number(currentStats.studentCount) !== computed.studentCount;

    const existingRegMap = new Map<string, { isTutor: boolean; learnerSubtype: string }>();
    regsSnap.docs.forEach(d => {
      const data = d.data() || {};
      existingRegMap.set(d.id, {
        isTutor: data.isTutor === true,
        learnerSubtype: String(data.learnerSubtype || 'none')
      });
    });

    const desiredUidSet = new Set(computed.registrations.map(r => r.uid));
    const pendingOps: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    missingTutorBackfills.forEach(t => {
      const targetUid = t.uid || t.id;
      const safePhoto = sanitizePublicAvatarField(t.avatar);
      pendingOps.push(batch => {
        batch.set(
          doc(db, 'tutorProfiles', targetUid),
          stripUndefined({
            uid: targetUid,
            name: t.name,
            gender: 'Male',
            ...(safePhoto ? { avatar: safePhoto, profilePhotoURL: safePhoto } : {}),
            university: '',
            department: '',
            division: t.division || 'Dhaka',
            district: t.district || 'Dhaka',
            preferredAreas: t.preferredAreas || [],
            mediums: ['Bangla Medium'],
            classes: [],
            subjects: [],
            tuitionTypes: ['Home Tuition'],
            expectedSalaryMin: 5000,
            expectedSalaryMax: 10000,
            daysPerWeek: [3],
            experienceYears: 0,
            whatsappConsent: true,
            whatsappPublic: false,
            profileVisibility: 'public',
            contactVisibility: 'authenticated',
            isPublished: false,
            availability: 'Available Now',
            profileCompletion: 20,
            rating: 0,
            reviewCount: 0,
            completedTuitionsCount: 0,
            isFeatured: false,
            badges: [],
            verification: {
              identity: { status: 'unverified' },
              institution: { status: 'unverified' },
              qualification: { status: 'unverified' }
            },
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          })
        );
      });
    });

    pendingTutorVisibilityPatches.forEach(tid => {
      pendingOps.push(batch => {
        batch.update(doc(db, 'tutorProfiles', tid), {
          profileVisibility: 'public',
          updatedAt: serverTimestamp()
        });
      });
    });

    if (statsNeedUpdate) {
      pendingOps.push(batch => {
        batch.set(statsRef, {
          tutorCount: computed.tutorCount,
          guardianCount: computed.guardianCount,
          studentCount: computed.studentCount,
          updatedAt: serverTimestamp()
        });
      });
    }

    computed.registrations.forEach(entry => {
      const regRef = doc(db, 'userRoleRegistrations', entry.uid);
      const prev = existingRegMap.get(entry.uid);
      if (!prev) {
        pendingOps.push(batch => {
          batch.set(regRef, {
            uid: entry.uid,
            isTutor: entry.isTutor,
            learnerSubtype: entry.learnerSubtype,
            updatedAt: serverTimestamp()
          });
        });
      } else if (prev.isTutor !== entry.isTutor || prev.learnerSubtype !== entry.learnerSubtype) {
        pendingOps.push(batch => {
          batch.update(regRef, {
            isTutor: entry.isTutor,
            learnerSubtype: entry.learnerSubtype,
            updatedAt: serverTimestamp()
          });
        });
      }
    });

    regsSnap.docs.forEach(d => {
      if (!desiredUidSet.has(d.id)) {
        pendingOps.push(batch => {
          batch.delete(doc(db, 'userRoleRegistrations', d.id));
        });
      }
    });

    if (pendingOps.length === 0) return;

    const CHUNK_SIZE = 400;
    for (let i = 0; i < pendingOps.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      pendingOps.slice(i, i + CHUNK_SIZE).forEach(applyOp => applyOp(batch));
      await batch.commit();
    }
  } catch (err) {
    console.warn('reconcileMarketplaceDirectoryAndStatsInFirestore warning:', err);
  }
}



