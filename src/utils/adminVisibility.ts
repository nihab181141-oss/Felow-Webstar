export const HIDDEN_ADMIN_EMAIL = 'nihabalmahjabin@gmail.com';
export const HIDDEN_ADMIN_NAME = 'nihab al mahjabin';

export function isHiddenAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === HIDDEN_ADMIN_EMAIL;
}

export function isHiddenAdminName(name?: string | null): boolean {
  return (name || '').trim().toLowerCase() === HIDDEN_ADMIN_NAME;
}

export function isHiddenAdminAccount(candidate?: {
  email?: string | null;
  name?: string | null;
  role?: string | null;
  activeRole?: string | null;
} | null): boolean {
  if (!candidate) return false;
  if (isHiddenAdminEmail(candidate.email)) return true;
  if (isHiddenAdminName(candidate.name)) return true;
  if (candidate.role === 'admin' || candidate.activeRole === 'admin') return true;
  return false;
}

export function collectHiddenAdminUids(
  users: Array<{ id?: string; uid?: string; email?: string | null; name?: string | null; role?: string | null; activeRole?: string | null }> = [],
  tutors: Array<{ id?: string; uid?: string; email?: string | null; name?: string | null }> = [],
  learners: Array<{ uid?: string; name?: string | null }> = []
): Set<string> {
  const hidden = new Set<string>();
  for (const u of users) {
    if (isHiddenAdminAccount(u)) {
      if (u.id) hidden.add(u.id);
      if (u.uid) hidden.add(u.uid);
    }
  }
  for (const t of tutors) {
    if (isHiddenAdminAccount(t)) {
      if (t.id) hidden.add(t.id);
      if (t.uid) hidden.add(t.uid);
    }
  }
  for (const l of learners) {
    if (isHiddenAdminName(l.name) && l.uid) {
      hidden.add(l.uid);
    }
  }
  return hidden;
}
