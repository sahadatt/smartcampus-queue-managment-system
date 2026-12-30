export const PERMISSIONS = Object.freeze({
  QUEUE_READ: 'queue:read',
  QUEUE_CALL_NEXT: 'queue:call_next',
  QUEUE_PREV: 'queue:prev',
  QUEUE_PREVIEW_FORWARD: 'queue:preview_forward',
  QUEUE_RESET: 'queue:reset',
  TOKEN_ISSUE: 'token:issue',
  TOKEN_UPDATE: 'token:update',
  TOKEN_DELETE: 'token:delete',
  COUNTER_CONTROL: 'counter:control',
  HISTORY_READ: 'history:read',
  PROFILE_READ: 'profile:read',
  PROFILE_UPDATE: 'profile:update',
  SETTINGS_UPDATE: 'settings:update',
  QR_VIEW: 'qr:view'
});

const ALL_PERMISSIONS = Object.freeze(Object.values(PERMISSIONS));

const ROLE_PERMISSIONS = Object.freeze({
  none: Object.freeze([]),
  Viewer: Object.freeze([
    PERMISSIONS.QUEUE_READ,
    PERMISSIONS.HISTORY_READ,
    PERMISSIONS.PROFILE_READ,
    PERMISSIONS.QR_VIEW
  ]),
  Operator: Object.freeze([
    PERMISSIONS.QUEUE_READ,
    PERMISSIONS.QUEUE_CALL_NEXT,
    PERMISSIONS.QUEUE_PREV,
    PERMISSIONS.QUEUE_PREVIEW_FORWARD,
    PERMISSIONS.TOKEN_ISSUE,
    PERMISSIONS.TOKEN_UPDATE,
    PERMISSIONS.COUNTER_CONTROL,
    PERMISSIONS.HISTORY_READ,
    PERMISSIONS.PROFILE_READ,
    PERMISSIONS.PROFILE_UPDATE,
    PERMISSIONS.QR_VIEW
  ]),
  'Counter Administrator': ALL_PERMISSIONS,
  'Super Admin': ALL_PERMISSIONS
});

export const VALID_ROLES = Object.freeze(Object.keys(ROLE_PERMISSIONS));

export function getRolePermissions(role) {
  const key = String(role || '').trim();
  if (!key || !Object.prototype.hasOwnProperty.call(ROLE_PERMISSIONS, key)) {
    return [];
  }
  return [...ROLE_PERMISSIONS[key]];
}

export function hasPermission(user, permission) {
  if (!user || !permission) return false;
  const perms = getRolePermissions(user.role);
  return perms.includes(permission);
}
