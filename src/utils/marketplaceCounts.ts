import { LearnerProfile, TutorProfile, UserAccount } from '../types';
import { collectHiddenAdminUids, isHiddenAdminAccount } from './adminVisibility';

export interface MarketplaceRoleRegistrationEntry {
  uid: string;
  isTutor: boolean;
  learnerSubtype: 'student' | 'guardian' | 'none';
}

export interface ComputedMarketplaceAudienceCounts {
  tutorCount: number;
  guardianCount: number;
  studentCount: number;
  totalAccounts: number;
  registrations: MarketplaceRoleRegistrationEntry[];
}

export function computeMarketplaceAudienceCounts(
  users: UserAccount[],
  tutorProfiles: TutorProfile[],
  learnerProfiles: LearnerProfile[]
): ComputedMarketplaceAudienceCounts {
  const hiddenAdminUids = collectHiddenAdminUids(users, tutorProfiles, learnerProfiles);
  const uidSet = new Set<string>();
  const userMap = new Map<string, UserAccount>();
  const tutorMap = new Map<string, TutorProfile>();
  const learnerMap = new Map<string, LearnerProfile>();

  users.forEach(u => {
    if (!u.id || hiddenAdminUids.has(u.id) || isHiddenAdminAccount(u)) return;
    uidSet.add(u.id);
    userMap.set(u.id, u);
  });

  tutorProfiles.forEach(t => {
    const uid = t.uid || t.id;
    if (!uid || hiddenAdminUids.has(uid) || isHiddenAdminAccount(t)) return;
    uidSet.add(uid);
    tutorMap.set(uid, t);
  });

  learnerProfiles.forEach(l => {
    if (!l.uid || hiddenAdminUids.has(l.uid)) return;
    uidSet.add(l.uid);
    learnerMap.set(l.uid, l);
  });

  let tutorCount = 0;
  let guardianCount = 0;
  let studentCount = 0;
  const registrations: MarketplaceRoleRegistrationEntry[] = [];

  uidSet.forEach(uid => {
    const user = userMap.get(uid);
    const tutor = tutorMap.get(uid);
    const learner = learnerMap.get(uid);

    const isTutor = Boolean(tutor || user?.role === 'tutor');
    if (isTutor) {
      tutorCount += 1;
      registrations.push({
        uid,
        isTutor: true,
        learnerSubtype: 'none'
      });
      return;
    }

    const subtype: 'student' | 'guardian' =
      (learner?.learnerType || user?.learnerSubtype) === 'student' ? 'student' : 'guardian';
    if (subtype === 'student') {
      studentCount += 1;
    } else {
      guardianCount += 1;
    }
    registrations.push({
      uid,
      isTutor: false,
      learnerSubtype: subtype
    });
  });

  return {
    tutorCount,
    guardianCount,
    studentCount,
    totalAccounts: uidSet.size,
    registrations
  };
}
