import type { ApprovalActionType, ApprovalStatus } from '@/types/admin-governance';

export type ApprovalTargetResourceType = 'PROPERTY' | 'USER' | 'STAFF' | 'SETTINGS';

export const EXECUTABLE_APPROVAL_ACTIONS: readonly ApprovalActionType[] = [
  'PROPERTY_SUSPEND',
  'PROPERTY_RESTORE',
  'USER_SUSPENSION',
  'USER_RESTORE',
  'PRIVILEGED_STAFF_ROLE_CHANGE',
];

export function resolveApprovalResourceType(actionType: ApprovalActionType): ApprovalTargetResourceType {
  switch (actionType) {
    case 'PROPERTY_SUSPEND':
    case 'PROPERTY_RESTORE':
      return 'PROPERTY';
    case 'USER_SUSPENSION':
    case 'USER_RESTORE':
      return 'USER';
    case 'PRIVILEGED_STAFF_ROLE_CHANGE':
      return 'STAFF';
    case 'PLATFORM_SETTINGS_CHANGE':
    case 'EMERGENCY_OVERRIDE':
      return 'SETTINGS';
  }
}

export function isExecutableApprovalAction(actionType: ApprovalActionType): boolean {
  return EXECUTABLE_APPROVAL_ACTIONS.includes(actionType);
}

export function matchesApprovalFilter(
  status: ApprovalStatus,
  filter: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'APPROVED') return status === 'APPROVED' || status === 'EXECUTED';
  return status === filter;
}
