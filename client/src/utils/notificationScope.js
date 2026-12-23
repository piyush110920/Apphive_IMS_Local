export const NOTIF_STORAGE_KEY = 'apphive_ims_notifications_v1';
export const NOTIF_SYNC_EVENT = 'apphive_ims_notifications_updated';

function normalize(val) {
  return String(val || '').trim().toLowerCase();
}

export function normalizeRole(roleOrPortal) {
  const r = normalize(roleOrPortal);
  if (r === 'super_admin' || r === 'admin') return 'admin';
  if (r === 'sales' || r === 'user' || r === 'staff') return 'sales';
  return r || 'admin';
}

export function getSessionIdentitySet(session) {
  return new Set(
    [
      session?.username,
      session?.loginId,
      session?.salesLoginId,
      session?.empCode,
      session?.userId,
      session?.id,
    ]
      .map(normalize)
      .filter(Boolean)
  );
}

/**
 * Determines whether a notification belongs to the current portal & logged-in user.
 * Supports:
 * - targetRole: 'admin' | 'sales' | 'user' | 'all'
 * - targetUsers: array of usernames / empCodes / userIds
 * - targetUser / recipient: single username / empCode / userId
 * - createdBy: creator username (for user-owned sales/billing logs)
 * - scope: 'personal' | 'role' | 'global'
 * - adminOnly / includeAdmin: explicit admin visibility flags
 */
export function isNotificationVisibleToSession(notif, portal, session) {
  if (!notif || typeof notif !== 'object') return false;

  const activeRole = normalizeRole(session?.role || portal || 'admin');
  const userIds = getSessionIdentitySet(session);

  const explicitTargets = Array.isArray(notif.targetUsers)
    ? notif.targetUsers.map(normalize).filter(Boolean)
    : [];
  const singleTarget = normalize(notif.targetUser || notif.recipient);
  if (singleTarget) explicitTargets.push(singleTarget);

  // Explicit user-targeted alerts only show to matching user(s) (or Admin if includeAdmin)
  if (explicitTargets.length > 0) {
    const matchesUser = explicitTargets.some((t) => userIds.has(t));
    if (activeRole === 'admin') {
      return matchesUser || Boolean(notif.includeAdmin);
    }
    return matchesUser;
  }

  const rawTargetRole = normalize(notif.targetRole);

  if (activeRole === 'admin') {
    if (!rawTargetRole || rawTargetRole === 'all' || rawTargetRole === 'admin') {
      return true;
    }
    return Boolean(notif.includeAdmin);
  }

  // Non-admin (Sales / Staff) scope
  if (notif.adminOnly || rawTargetRole === 'admin') {
    return false;
  }

  if (notif.scope === 'personal') {
    const owner = normalize(notif.createdBy);
    return owner ? userIds.has(owner) : false;
  }

  if (rawTargetRole === 'sales' || rawTargetRole === 'user' || rawTargetRole === 'all') {
    if (notif.createdBy && notif.strictOwner) {
      return userIds.has(normalize(notif.createdBy));
    }
    return true;
  }

  // Legacy logs without targetRole: show only if owned by this user
  const owner = normalize(notif.createdBy);
  return owner && userIds.size > 0 ? userIds.has(owner) : false;
}

export function filterNotificationsForSession(list, portal, session) {
  if (!Array.isArray(list)) return [];
  return list.filter((item) =>
    isNotificationVisibleToSession(item, portal, session)
  );
}

export function resolveNotificationPortalPath(to, portal, fallback = '/admin/dashboard') {
  const raw = String(to || fallback).trim();
  const activePortal = normalizeRole(portal);

  if (activePortal === 'sales') {
    if (raw.startsWith('/admin/')) return raw.replace('/admin/', '/sales/');
    return raw || '/sales/dashboard';
  }

  if (raw.startsWith('/sales/')) return raw.replace('/sales/', '/admin/');
  return raw || '/admin/dashboard';
}

export function pushScopedNotification(entry) {
  try {
    const raw = localStorage.getItem(NOTIF_STORAGE_KEY);
    const current = raw ? JSON.parse(raw) : [];
    const nextItem = {
      id: entry.id || `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      read: false,
      time: entry.time || 'Just now',
      createdAt: entry.createdAt || new Date().toLocaleString('en-IN'),
      targetRole: entry.targetRole || 'all',
      targetUsers: Array.isArray(entry.targetUsers) ? entry.targetUsers : [],
      scope: entry.scope || 'role',
      ...entry,
    };
    const next = [nextItem, ...(Array.isArray(current) ? current : [])];
    localStorage.setItem(NOTIF_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIF_SYNC_EVENT, { detail: next }));
    return next;
  } catch {
    return [];
  }
}