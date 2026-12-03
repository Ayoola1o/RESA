import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveApprovalResourceType,
  isExecutableApprovalAction,
  matchesApprovalFilter,
} from '../src/lib/approval-action-rules.ts';

test('approval action types map to their exact target resource types', () => {
  assert.equal(resolveApprovalResourceType('PROPERTY_SUSPEND'), 'PROPERTY');
  assert.equal(resolveApprovalResourceType('PROPERTY_RESTORE'), 'PROPERTY');
  assert.equal(resolveApprovalResourceType('USER_SUSPENSION'), 'USER');
  assert.equal(resolveApprovalResourceType('USER_RESTORE'), 'USER');
  assert.equal(resolveApprovalResourceType('PRIVILEGED_STAFF_ROLE_CHANGE'), 'STAFF');
  assert.equal(resolveApprovalResourceType('PLATFORM_SETTINGS_CHANGE'), 'SETTINGS');
});

test('executable approval actions cover property, user, and staff mutations', () => {
  assert.equal(isExecutableApprovalAction('PROPERTY_SUSPEND'), true);
  assert.equal(isExecutableApprovalAction('PROPERTY_RESTORE'), true);
  assert.equal(isExecutableApprovalAction('USER_SUSPENSION'), true);
  assert.equal(isExecutableApprovalAction('USER_RESTORE'), true);
  assert.equal(isExecutableApprovalAction('PRIVILEGED_STAFF_ROLE_CHANGE'), true);
  assert.equal(isExecutableApprovalAction('PLATFORM_SETTINGS_CHANGE'), false);
});

test('APPROVED filter includes both APPROVED and EXECUTED dual-custody requests', () => {
  assert.equal(matchesApprovalFilter('EXECUTED', 'APPROVED'), true);
  assert.equal(matchesApprovalFilter('APPROVED', 'APPROVED'), true);
  assert.equal(matchesApprovalFilter('PENDING', 'APPROVED'), false);
  assert.equal(matchesApprovalFilter('REJECTED', 'APPROVED'), false);
  assert.equal(matchesApprovalFilter('EXECUTED', 'ALL'), true);
});
