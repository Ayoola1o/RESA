'use server';

import { revalidatePath } from 'next/cache';
import {
  User,
  UserRole,
  Property,
  PropertyType,
  ListingType,
  ListingStatus,
  InspectionType,
  InspectionStatus,
  InspectionRecord,
  ReportReason,
  ReportStatus,
  ListingReport,
  ApplicationType,
  ApplicationStatus,
  VerificationSubStatus,
  VerificationOverallStatus,
  DocumentType,
  DocumentStatus,
  PropertyDocument,
  UserVerificationStatus,
  PropertyMedia,
  MediaType,
  KycStatus,
  AgentVerificationLevel,
  AgentCredential,
  OwnerAgentRelationship,
  StaffRole,
  StaffStatus,
  AdminPermission,
  DataScope,
  DelegationCeiling,
  StaffAccount,
  ApprovalActionType,
  ApprovalRequest,
  AuditLog,
  AuditAction,
  UserDocument,
  UserDocumentType,
  UserDocumentStatus,
  SeekerHousingPreferences,
} from '@/types/prophunta';
import { getDb, saveDb } from '../db/store';
import { userRepository } from '../repositories/user-repository';
import { propertyRepository } from '../repositories/property-repository';
import { auditRepository } from '../repositories/audit-repository';
import { authService } from '../services/auth-service';
import { propertyService, type PropertyDraftInput } from '../services/property-service';
import { mediaService } from '../services/media-service';
import { documentService } from '../services/document-service';
import { verificationService } from '../services/verification-service';
import { inspectionService } from '../services/inspection-service';
import { enquiryService } from '../services/enquiry-service';
import { applicationService } from '../services/application-service';
import { reportService } from '../services/report-service';
import { auditService } from '../services/audit-service';
import { notificationService } from '../services/notification-service';
import { relationshipService } from '../services/relationship-service';
import { agentCredentialService } from '../services/agent-credential-service';
import { staffManagementService } from '../services/staff-management-service';
import { staffAuthorizationService } from '../services/staff-authorization-service';
import { approvalService } from '../services/approval-service';
import { verificationAssignmentService } from '../services/verification-assignment-service';

// --- AUTHENTICATION ACTIONS ---

export async function getCurrentUserAction(): Promise<User | null> {
  try {
    return await authService.getCurrentUser();
  } catch (err) {
    console.error('getCurrentUserAction failed:', err);
    return null;
  }
}

export async function loginAction(formData: FormData): Promise<{ success: boolean; user?: User; error?: string }> {
  const email = (formData.get('email') as string) || '';
  const password = (formData.get('password') as string) || '';

  if (!email || !password) {
    return { success: false, error: 'Email and password are required.' };
  }

  const res = await authService.login(email, password);
  if (res.error || !res.user) {
    return { success: false, error: res.error || 'Login failed.' };
  }

  revalidatePath('/', 'layout');
  return { success: true, user: res.user };
}

export async function registerAction(formData: FormData): Promise<{ success: boolean; user?: User; error?: string; needsEmailConfirmation?: boolean }> {
  const name = (formData.get('name') as string) || '';
  const email = (formData.get('email') as string) || '';
  const password = (formData.get('password') as string) || '';
  const phone = (formData.get('phone') as string) || '+234 800 000 0000';
  const role = ((formData.get('role') as string) || 'SEEKER') as UserRole;
  const agencyName = (formData.get('agencyName') as string) || undefined;
  const licenseNumber = (formData.get('licenseNumber') as string) || undefined;

  if (!name || !email || !password) {
    return { success: false, error: 'Name, email and password are required.' };
  }

  const res = await authService.register({
    name,
    email,
    password,
    phone,
    role,
    agencyName,
    licenseNumber,
  });

  if (res.error || (!res.user && !res.needsEmailConfirmation)) {
    return { success: false, error: res.error || 'Registration failed.' };
  }

  revalidatePath('/', 'layout');
  return { success: true, user: res.user || undefined, needsEmailConfirmation: res.needsEmailConfirmation };
}

export async function logoutAction(): Promise<{ success: boolean }> {
  await authService.logout();
  revalidatePath('/', 'layout');
  return { success: true };
}

export async function switchDemoRoleAction(role: UserRole): Promise<{ success: boolean; user?: User; error?: string }> {
  // Demo sessions are restricted to the existing administrator in development.
  const current = await authService.getCurrentUser();
  if (process.env.NODE_ENV !== 'development' || !current || !await staffAuthorizationService.hasPermission(current, 'platform.settings.manage')) {
    return { success: false, error: 'Access denied: Cannot switch to Administrator role without authorization.' };
  }
  const user = await authService.switchDemoRole(role);
  if (!user) {
    return { success: false, error: `Could not switch to role ${role}` };
  }
  revalidatePath('/', 'layout');
  return { success: true, user };
}

export async function changePasswordAction(currentPassword: string, newPassword: string) {
  const user = await authService.getCurrentUser();
  if (!user) return { success: false, error: 'Sign in to change your password.' };
  return authService.changePassword(user, currentPassword, newPassword);
}

export async function updateProfileDetailsAction(data: {
  name: string;
  phone: string;
  agencyName?: string;
  licenseNumber?: string;
  bio?: string;
}): Promise<{ success: boolean; user?: User; error?: string }> {
  try {
    const user = await authService.requireUser();
    const { userRepository } = await import('../repositories/user-repository');
    const updated = await userRepository.update(user.id, data);
    revalidatePath('/profile');
    revalidatePath('/settings');
    return { success: true, user: updated || undefined };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update profile.' };
  }
}

// --- PROPERTY ACTIONS ---

export async function getPropertiesAction(filters: {
  search?: string;
  city?: string;
  propertyType?: string;
  listingType?: string;
  minPrice?: number;
  maxPrice?: number;
  bedrooms?: number;
  verifiedOnly?: boolean;
} = {}): Promise<Property[]> {
  const properties = await propertyService.searchProperties(filters);
  return properties.filter((property) => propertyService.isPublicListing(property))
    .map((property) => ({ ...property, documents: [] }));
}

export async function getAdminPropertiesAction(): Promise<Property[]> {
  const user = await authService.requireRole(['ADMIN']);
  const permissions = (await staffAuthorizationService.getStaffContext(user))?.effectivePermissions;
  if (!permissions || !(['properties.moderate', 'verification.queue.view', 'inspections.view', 'reports.view'] as const)
    .some((permission) => permissions.has(permission))) throw new Error('Property workspace access required.');
  const properties = await propertyService.getAllProperties();
  const assignedIds = await verificationAssignmentService.getAssignedPropertyIds(user);
  const visible = assignedIds === null ? properties : properties.filter((property) => assignedIds.includes(property.id));
  return permissions.has('documents.view_metadata') ? visible : visible.map((property) => ({ ...property, documents: [] }));
}

export async function getPropertyAction(id: string): Promise<Property | null> {
  const property = await propertyService.getProperty(id);
  if (!property) return null;
  const user = await authService.getCurrentUser();
  if (user && await propertyService.canManageListing(user.id, property)) return property;
  if (user?.role === 'ADMIN') {
    const context = await staffAuthorizationService.getStaffContext(user);
    const canView = context && ['properties.moderate', 'verification.queue.view', 'inspections.view', 'reports.view']
      .some((permission) => context.effectivePermissions.has(permission as AdminPermission));
    if (canView) {
      const assigned = await verificationAssignmentService.getAssignedPropertyIds(user);
      if (assigned === null || assigned.includes(property.id)) {
        return context.effectivePermissions.has('documents.view_metadata') ? property : { ...property, documents: [] };
      }
    }
  }
  return propertyService.isPublicListing(property) ? { ...property, documents: [] } : null;
}

export async function getUserPropertiesAction(): Promise<Property[]> {
  try {
    const user = await authService.getCurrentUser();
    if (!user) return [];
    return await propertyService.getUserProperties(user.id);
  } catch (err) {
    console.error('getUserPropertiesAction failed:', err);
    return [];
  }
}

export async function createPropertyDraftAction(
  data: PropertyDraftInput
): Promise<{ success: boolean; property?: Property; error?: string }> {
  try {
    const user = await authService.requireRole(['OWNER', 'AGENT', 'ADMIN']);
    const property = await propertyService.createDraft(user, data);
    revalidatePath('/marketplace');
    revalidatePath('/properties');
    revalidatePath('/dashboard');
    return { success: true, property };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to create listing draft.' };
  }
}

export async function addPropertyDocumentAction(
  propertyId: string,
  documentType: DocumentType,
  fileName: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await propertyService.addDocument(user, propertyId, documentType, fileName);
    revalidatePath(`/property/${propertyId}`);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to upload document.' };
  }
}

export async function uploadPropertyDocumentAction(
  formData: FormData
): Promise<{ success: boolean; document?: PropertyDocument; error?: string }> {
  try {
    const user = await authService.requireUser();
    const propertyId = formData.get('propertyId') as string;
    const documentType = formData.get('documentType') as DocumentType;
    const file = formData.get('file') as File;

    if (!propertyId || !documentType || !file) {
      return { success: false, error: 'Property ID, document type, and file are required.' };
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const doc = await documentService.uploadDocument(
      user,
      propertyId,
      buffer,
      file.name,
      file.type,
      documentType
    );

    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/landlord/add-property');
    return { success: true, document: doc };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to upload confidential document.' };
  }
}

export async function deletePropertyDocumentAction(
  propertyId: string,
  documentId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await documentService.deleteDocument(user, propertyId, documentId);
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/landlord/add-property');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to delete document.' };
  }
}

export async function reviewPropertyDocumentAction(
  propertyId: string,
  documentId: string,
  status: DocumentStatus,
  reviewNotes?: string
): Promise<{ success: boolean; document?: PropertyDocument; error?: string }> {
  try {
    const admin = await authService.requireRole(['ADMIN']);
    const doc = await documentService.reviewDocument(admin, propertyId, documentId, status, reviewNotes);
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/admin');
    return { success: true, document: doc };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to audit document.' };
  }
}

export async function updatePropertyDraftAction(
  propertyId: string,
  data: any
): Promise<{ success: boolean; property?: Property; error?: string }> {
  try {
    const user = await authService.requireUser();
    const property = await propertyService.updateDraft(user, propertyId, data);
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/landlord/add-property');
    revalidatePath('/profile');
    return { success: true, property };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update draft.' };
  }
}

export async function getPropertyDraftAction(
  propertyId: string
): Promise<{ success: boolean; property?: Property; error?: string }> {
  try {
    const user = await authService.requireUser();
    const property = await propertyService.getProperty(propertyId);
    if (!property) return { success: false, error: 'Property not found.' };

    const isOwnerOrAgent = await propertyService.canManageListing(user.id, property);
    if (!isOwnerOrAgent && user.role !== 'ADMIN') {
      return { success: false, error: 'Unauthorized to view this draft.' };
    }

    if (user.role === 'ADMIN') {
      const context = await staffAuthorizationService.getStaffContext(user);
      const assigned = await verificationAssignmentService.getAssignedPropertyIds(user);
      if (!context || (assigned !== null && !assigned.includes(property.id))) {
        return { success: false, error: 'This property is outside your assigned case access.' };
      }
      if (!context.effectivePermissions.has('properties.moderate') && !context.effectivePermissions.has('verification.queue.view') && !context.effectivePermissions.has('inspections.view')) {
        return { success: false, error: 'Property review permission required.' };
      }
      const scopedProperty = context.effectivePermissions.has('documents.view_metadata') ? property : { ...property, documents: [] };
      return { success: true, property: scopedProperty };
    }

    return { success: true, property };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to retrieve draft.' };
  }
}

export async function submitPropertyAction(propertyId: string): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await propertyService.submitForReview(user, propertyId);
    revalidatePath('/marketplace');
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/dashboard');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to submit property for review.' };
  }
}

// --- VERIFICATION ACTIONS (ADMIN) ---

export async function getVerificationQueueAction() {
  const user = await authService.requireRole(['ADMIN']);
  await staffAuthorizationService.requirePermission(user, 'verification.queue.view');
  const [queue, assignedIds] = await Promise.all([verificationService.listQueue(), verificationAssignmentService.getAssignedPropertyIds(user)]);
  return assignedIds === null ? queue : queue.filter((item) => assignedIds.includes(item.propertyId));
}

export async function assignVerificationTaskAction(taskId: string, targetUserId: string | null, reason: string) {
  try {
    const actor = await authService.requireRole(['ADMIN']);
    await verificationAssignmentService.reassignTask(actor, taskId, targetUserId, reason);
    revalidatePath('/admin');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Could not update assignment.' };
  }
}

export async function reviewPropertyModerationAction(propertyId: string, outcome: 'APPROVED' | 'REJECTED' | 'CHANGES_REQUIRED', notes: string) {
  try {
    const moderator = await authService.requireRole(['ADMIN']);
    await propertyService.reviewModeration(moderator, propertyId, outcome, notes);
    revalidatePath('/');
    revalidatePath('/admin');
    revalidatePath('/marketplace');
    revalidatePath('/homes');
    revalidatePath('/properties');
    revalidatePath(`/property/${propertyId}`);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Could not review listing moderation.' };
  }
}

export async function updateVerificationChecklistAction(
  propertyId: string,
  updates: {
    ownerIdentityStatus?: VerificationSubStatus;
    locationStatus?: VerificationSubStatus;
    authorityDocumentStatus?: VerificationSubStatus;
    availabilityStatus?: VerificationSubStatus;
    mediaStatus?: VerificationSubStatus;
    inspectionStatus?: VerificationSubStatus;
    overallStatus?: VerificationOverallStatus;
    reviewNotes?: string;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await authService.requireRole(['ADMIN']);
    await verificationService.updateChecklist(admin, propertyId, updates);
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/admin');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update verification checklist.' };
  }
}

export async function approveVerificationAction(
  propertyId: string,
  notes: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await authService.requireRole(['ADMIN']);
    await verificationService.approveVerification(admin, propertyId, notes);
    revalidatePath('/');
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/marketplace');
    revalidatePath('/homes');
    revalidatePath('/properties');
    revalidatePath('/dashboard');
    revalidatePath('/admin');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to approve verification.' };
  }
}

export async function rejectVerificationAction(
  propertyId: string,
  notes: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await authService.requireRole(['ADMIN']);
    await verificationService.rejectVerification(admin, propertyId, notes);
    revalidatePath('/');
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/marketplace');
    revalidatePath('/homes');
    revalidatePath('/properties');
    revalidatePath('/admin');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to reject verification.' };
  }
}

export async function requestVerificationChangesAction(
  propertyId: string,
  notes: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await authService.requireRole(['ADMIN']);
    await verificationService.requestChanges(admin, propertyId, notes);
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/properties');
    revalidatePath('/admin');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to request changes.' };
  }
}

// --- INSPECTION ACTIONS ---

export async function requestInspectionAction(data: {
  propertyId: string;
  preferredDate: string;
  preferredTimeSlot: string;
  type: InspectionType;
  notes?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await inspectionService.requestInspection(user, data);
    revalidatePath('/profile');
    revalidatePath('/dashboard');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to request inspection.' };
  }
}

export async function getUserInspectionsAction() {
  try {
    const user = await authService.getCurrentUser();
    if (!user) return [];
    if (user.role === 'ADMIN') await staffAuthorizationService.requirePermission(user, 'inspections.view');
    return await inspectionService.getUserInspections(user);
  } catch (err) {
    console.error('getUserInspectionsAction failed:', err);
    return [];
  }
}

export async function updateInspectionStatusAction(
  inspectionId: string,
  status: InspectionStatus,
  notes?: string,
  rescheduleData?: { preferredDate: string; preferredTimeSlot: string }
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await inspectionService.updateStatus(user, inspectionId, status, notes, rescheduleData);
    revalidatePath('/profile');
    revalidatePath('/dashboard');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update inspection.' };
  }
}

export async function proposeInspectionScheduleAction(
  inspectionId: string,
  proposedDate: string,
  proposedTimeSlot: string,
  notes?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await inspectionService.updateStatus(user, inspectionId, 'RESCHEDULED', notes, {
      preferredDate: proposedDate,
      preferredTimeSlot: proposedTimeSlot,
    });
    revalidatePath('/profile');
    revalidatePath('/dashboard');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to propose schedule.' };
  }
}

export async function completeInspectionAction(
  inspectionId: string,
  record: Partial<InspectionRecord>
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await inspectionService.completeInspection(user, inspectionId, record);
    revalidatePath('/profile');
    revalidatePath('/dashboard');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to submit inspection record.' };
  }
}

// --- ENQUIRY / MESSAGING ACTIONS ---

export async function sendEnquiryAction(
  propertyId: string,
  message: string
): Promise<{ success: boolean; enquiryId?: string; error?: string }> {
  try {
    const user = await authService.requireUser();
    const enquiry = await enquiryService.sendEnquiry(user, propertyId, message);
    revalidatePath('/messages');
    return { success: true, enquiryId: enquiry.id };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to send message.' };
  }
}

export async function replyEnquiryAction(
  enquiryId: string,
  text: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await enquiryService.reply(user, enquiryId, text);
    revalidatePath('/messages');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to send reply.' };
  }
}

export async function getUserEnquiriesAction() {
  try {
    const user = await authService.getCurrentUser();
    if (!user) return [];
    return await enquiryService.getUserEnquiries(user);
  } catch (err) {
    console.error('getUserEnquiriesAction failed:', err);
    return [];
  }
}

export async function getEnquiryAction(id: string) {
  const user = await authService.requireUser();
  return enquiryService.getEnquiry(user, id);
}

export async function markEnquiryAsReadAction(id: string): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await enquiryService.markAsRead(user, id);
    revalidatePath('/messages');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to mark as read' };
  }
}

// --- APPLICATION / EXPRESSION OF INTEREST ACTIONS ---

export async function submitApplicationAction(data: {
  propertyId: string;
  type: ApplicationType;
  name?: string;
  contact?: string;
  applicantName?: string;
  applicantEmail?: string;
  applicantPhone?: string;
  occupation?: string;
  moveInDate?: string;
  occupants?: number;
  offer?: number;
  offerAmount?: number;
  financingStatus?: 'CASH' | 'MORTGAGE_PRE_APPROVED' | 'INSTALLMENT';
  message: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await applicationService.submitApplication(user, data);
    revalidatePath('/profile');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to submit expression of interest.' };
  }
}

export async function getUserApplicationsAction() {
  try {
    const user = await authService.getCurrentUser();
    if (!user) return [];
    return await applicationService.getUserApplications(user);
  } catch (err) {
    console.error('getUserApplicationsAction failed:', err);
    return [];
  }
}

export async function updateApplicationStatusAction(
  applicationId: string,
  status: ApplicationStatus,
  notes?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await applicationService.updateStatus(user, applicationId, status, notes);
    revalidatePath('/profile');
    revalidatePath('/applications');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update application status.' };
  }
}

export async function getApplicationAction(applicationId: string) {
  const user = await authService.getCurrentUser();
  if (!user) return null;
  const application = await applicationService.getApplication(applicationId);
  if (!application) return null;
  if (application.seekerId === user.id) return application;
  const property = await propertyRepository.findById(application.propertyId);
  return property && await propertyService.canManageListing(user.id, property) ? application : null;
}

export async function fundEscrowAction(
  applicationId: string,
  paymentMethod: string,
  paymentRef?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await applicationService.fundEscrow(user, applicationId, paymentMethod, paymentRef);
    revalidatePath('/applications');
    revalidatePath('/profile');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fund escrow account.' };
  }
}

export async function signLeaseAgreementAction(
  applicationId: string,
  signature: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await applicationService.signLeaseAgreement(user, applicationId, signature);
    revalidatePath('/applications');
    revalidatePath('/profile');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to sign lease agreement.' };
  }
}

export async function confirmKeyHandoverAction(
  applicationId: string,
  notes?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await applicationService.confirmHandover(user, applicationId, notes);
    revalidatePath('/applications');
    revalidatePath('/profile');
    revalidatePath('/properties');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to confirm key handover.' };
  }
}

// --- TRUST & SAFETY / REPORT ACTIONS ---

export async function fileReportAction(
  propertyId: string,
  reason: ReportReason,
  description: string
): Promise<{ success: boolean; report?: ListingReport; error?: string }> {
  try {
    const user = await authService.requireUser();
    const report = await reportService.fileReport(user, { propertyId, reason, description });
    return { success: true, report };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to file report.' };
  }
}

export const createListingReportAction = fileReportAction;

export async function getReportsAction() {
  const admin = await authService.requireRole(['ADMIN']);
  return reportService.getAllReports(admin);
}

export async function updateReportStatusAction(
  reportId: string,
  status: ReportStatus,
  resolutionNotes?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await authService.requireRole(['ADMIN']);
    await reportService.updateReportStatus(admin, reportId, status, resolutionNotes);
    revalidatePath('/admin');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update report status.' };
  }
}

// --- AUDIT LOG ACTIONS ---

export async function moderateReportedListingAction(propertyId: string, reportId: string, action: 'suspend' | 'restore') {
  try {
    const admin = await authService.requireRole(['ADMIN']);
    if (action !== 'suspend' && action !== 'restore') throw new Error('Invalid moderation action.');
    await reportService.updateReportStatus(
      admin, reportId, action === 'suspend' ? 'SUSPENDED' : 'RESOLVED',
      action === 'suspend' ? 'Listing frozen pending investigation outcome.' : 'Listing restored following legal clearance.',
      action, propertyId,
    );
    revalidatePath('/admin');
    revalidatePath('/marketplace');
    revalidatePath('/property/' + propertyId);
    return { success: true };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : 'Failed to moderate listing.' };
  }
}

export async function getAdminAuditSnapshotAction() {
  const admin = await authService.requireRole(['ADMIN']);
  const logs = await auditService.getRecentLogs(admin);
  const counts = auditRepository.getCounts(Date.now() - 24 * 60 * 60 * 1000);
  return { logs, counts };
}

/** Verification-only identity records, deliberately omitting account and staff controls. */
export async function getVerificationOfficerUsersAction(): Promise<Pick<User,
  'id' | 'name' | 'email' | 'role' | 'verificationStatus' | 'kycStatus' |
  'kycDocumentType' | 'kycSubmittedAt' | 'kycReviewedAt' | 'kycRejectionReason' | 'createdAt' | 'updatedAt'
>[]> {
  const officer = await authService.requireRole(['ADMIN']);
  await staffAuthorizationService.requirePermission(officer, 'verification.queue.view');
  await staffAuthorizationService.requirePermission(officer, 'documents.view_sensitive');
  const assigned = await verificationAssignmentService.getAssignedUserIds(officer);
  return (await userRepository.listAll())
    .filter((user) => user.role !== 'ADMIN' && Boolean(user.kycStatus && user.kycStatus !== 'NOT_SUBMITTED') && (assigned === null || assigned.includes(user.id)))
    .map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      verificationStatus: user.verificationStatus,
      kycStatus: user.kycStatus,
      kycDocumentType: user.kycDocumentType,
      kycSubmittedAt: user.kycSubmittedAt,
      kycReviewedAt: user.kycReviewedAt,
      kycRejectionReason: user.kycRejectionReason,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    }));
}

/** Identity documents in the existing user-document store, with minimal submitter fields. */
export async function getVerificationOfficerDocumentsAction(): Promise<{
  document: UserDocument;
  user: Pick<User, 'id' | 'name' | 'email' | 'role'> | null;
}[]> {
  const officer = await authService.requireRole(['ADMIN']);
  await staffAuthorizationService.requirePermission(officer, 'verification.queue.view');
  await staffAuthorizationService.requirePermission(officer, 'documents.view_sensitive');
  const assigned = await verificationAssignmentService.getAssignedUserIds(officer);
  const records = getDb().userDocuments || [];
  const users = await userRepository.listAll();
  const usersById = new Map(users.filter((user) => user.role !== 'ADMIN' && (assigned === null || assigned.includes(user.id))).map((user) => [user.id, user]));
  const documents = process.env.NEXT_PUBLIC_SUPABASE_URL
    ? (await Promise.all([...usersById.keys()].map((userId) => documentService.listUserDocuments(officer, userId)))).flat()
    : records.filter((document) => usersById.has(document.userId) && (assigned === null || assigned.includes(document.userId)));
  return documents.map((document) => {
    const user = usersById.get(document.userId);
    return { document, user: user ? { id: user.id, name: user.name, email: user.email, role: user.role } : null };
  });
}

/** Restricts the officer's audit view to verification and document review events. */
export async function getVerificationAuditAction(limit = 100): Promise<AuditLog[]> {
  const officer = await authService.requireRole(['ADMIN']);
  await staffAuthorizationService.requirePermission(officer, 'verification.audit.view');
  const actions: AuditLog['action'][] = [
    'KYC_APPROVED', 'KYC_REJECTED', 'DOCUMENT_REVIEWED', 'VERIFICATION_UPDATED',
    'VERIFICATION_APPROVED', 'VERIFICATION_REJECTED', 'VERIFICATION_CHANGES_REQUESTED',
  ];
  const events = await Promise.all(actions.map((action) => auditRepository.query({ action }, limit)));
  return events.flat().sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp)).slice(0, limit);
}

export async function getAuditLogsAction(limit = 50) {
  const admin = await authService.requireRole(['ADMIN']);
  return auditService.getRecentLogs(admin, limit);
}

// --- MODERATION & USER MANAGEMENT ACTIONS (PRD Section 13) ---

export async function suspendPropertyAction(
  propertyId: string,
  reason?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await authService.requireRole(['ADMIN']);
    await propertyService.suspendProperty(admin, propertyId, reason);
    revalidatePath('/');
    revalidatePath('/admin');
    revalidatePath('/marketplace');
    revalidatePath('/homes');
    revalidatePath('/properties');
    revalidatePath(`/property/${propertyId}`);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to suspend property.' };
  }
}

export async function restorePropertyAction(
  propertyId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await authService.requireRole(['ADMIN']);
    await propertyService.restoreProperty(admin, propertyId);
    revalidatePath('/');
    revalidatePath('/admin');
    revalidatePath('/marketplace');
    revalidatePath('/homes');
    revalidatePath('/properties');
    revalidatePath(`/property/${propertyId}`);
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to restore property.' };
  }
}

export async function getUsersAction(): Promise<User[]> {
  const admin = await authService.requireRole(['ADMIN']);
  return authService.getAllUsers(admin);
}

export async function updateUserStatusAction(
  userId: string,
  status: UserVerificationStatus
): Promise<{ success: boolean; error?: string }> {
  try {
    const admin = await authService.requireRole(['ADMIN']);
    await authService.updateUserVerificationStatus(admin, userId, status);
    revalidatePath('/admin');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update user status.' };
  }
}

// --- PROPERTY MEDIA ACTIONS (PRD Section 7) ---

export async function uploadPropertyMediaAction(
  formData: FormData
): Promise<{ success: boolean; media?: PropertyMedia; error?: string }> {
  try {
    const user = await authService.requireUser();
    const propertyId = (formData.get('propertyId') as string) || '';
    const file = formData.get('file') as File | null;
    const caption = (formData.get('caption') as string) || undefined;
    const isPrimary = formData.get('isPrimary') === 'true';

    if (!propertyId) {
      return { success: false, error: 'Property ID is required.' };
    }
    if (!file) {
      return { success: false, error: 'Media file is required.' };
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const media = await mediaService.uploadMedia(
      user,
      propertyId,
      buffer,
      file.name,
      file.type,
      caption,
      isPrimary
    );

    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/landlord/add-property');
    revalidatePath('/marketplace');
    return { success: true, media };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to upload property media.' };
  }
}

export async function addPropertyMediaRecordAction(
  propertyId: string,
  data: {
    url: string;
    type?: MediaType;
    caption?: string;
    isPrimary?: boolean;
    fileName?: string;
  }
): Promise<{ success: boolean; media?: PropertyMedia; error?: string }> {
  try {
    const user = await authService.requireUser();
    const media = await mediaService.addMediaRecord(user, propertyId, data);
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/landlord/add-property');
    return { success: true, media };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to add media record.' };
  }
}

export async function updatePropertyMediaAction(
  propertyId: string,
  mediaId: string,
  updates: {
    caption?: string;
    isPrimary?: boolean;
    order?: number;
  }
): Promise<{ success: boolean; media?: PropertyMedia; error?: string }> {
  try {
    const user = await authService.requireUser();
    const media = await mediaService.updateMedia(user, propertyId, mediaId, updates);
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/landlord/add-property');
    return { success: true, media };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update media.' };
  }
}

export async function deletePropertyMediaAction(
  propertyId: string,
  mediaId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await mediaService.deleteMedia(user, propertyId, mediaId);
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/landlord/add-property');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to delete media.' };
  }
}

export async function reorderPropertyMediaAction(
  propertyId: string,
  orderedIds: string[]
): Promise<{ success: boolean; media?: PropertyMedia[]; error?: string }> {
  try {
    const user = await authService.requireUser();
    const media = await mediaService.reorderMedia(user, propertyId, orderedIds);
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/landlord/add-property');
    return { success: true, media };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to reorder media.' };
  }
}

export async function transitionPropertyStatusAction(
  propertyId: string,
  newStatus: ListingStatus,
  reason?: string
): Promise<{ success: boolean; property?: Property; error?: string }> {
  try {
    const user = await authService.requireUser();
    const property = await propertyService.transitionListingStatus(user, propertyId, newStatus, reason);
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/marketplace');
    revalidatePath('/profile');
    revalidatePath('/admin');
    return { success: true, property };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update property status.' };
  }
}

// --- NOTIFICATION ACTIONS (PRD Section 16) ---

export async function getUserNotificationsAction() {
  try {
    const user = await authService.getCurrentUser();
    if (!user) return [];
    return await notificationService.getUserNotifications(user);
  } catch (err) {
    console.error('getUserNotificationsAction failed:', err);
    return [];
  }
}

export async function markNotificationAsReadAction(notificationId: string) {
  try {
    const user = await authService.getCurrentUser();
    if (!user) return null;
    return await notificationService.markAsRead(user, notificationId);
  } catch (err) {
    console.error('markNotificationAsReadAction failed:', err);
    return null;
  }
}

export async function markAllNotificationsAsReadAction() {
  try {
    const user = await authService.getCurrentUser();
    if (!user) return { success: false };
    await notificationService.markAllAsRead(user);
    return { success: true };
  } catch (err) {
    console.error('markAllNotificationsAsReadAction failed:', err);
    return { success: false };
  }
}

export async function getUnreadNotificationCountAction() {
  try {
    const user = await authService.getCurrentUser();
    if (!user) return 0;
    return await notificationService.getUnreadCount(user);
  } catch (err) {
    console.error('getUnreadNotificationCountAction failed:', err);
    return 0;
  }
}

// --- PHASE 2: KYC & IDENTITY GOVERNANCE ACTIONS ---

export async function submitKycAction(data: {
  documentType: 'NIN' | 'PASSPORT' | 'DRIVERS_LICENSE' | 'VOTERS_CARD';
  documentNumber: string;
  documentUrl?: string;
}) {
  try {
    const user = await authService.requireUser();
    const updated = await authService.submitKyc(user, data);
    revalidatePath('/profile');
    revalidatePath('/dashboard');
    return { success: true, user: updated };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to submit KYC.' };
  }
}

export async function reviewKycAction(
  targetUserId: string,
  outcome: 'VERIFIED' | 'REJECTED' | 'CHANGES_REQUIRED',
  notes?: string
) {
  try {
    const reviewer = await authService.requireUser();
    await verificationAssignmentService.assertUserAssigned(reviewer, targetUserId);
    const updated = await authService.reviewKyc(reviewer, targetUserId, outcome, notes);
    revalidatePath('/admin');
    return { success: true, user: updated };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to review KYC.' };
  }
}

export async function updateUserRoleAction(targetUserId: string, newRole: UserRole) {
  try {
    const actor = await authService.requireUser();
    const updated = await authService.updateUserRole(actor, targetUserId, newRole);
    revalidatePath('/admin');
    return { success: true, user: updated };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update user role.' };
  }
}

// --- PHASE 2: OWNER-AGENT RELATIONSHIP ACTIONS ---

export async function inviteAgentAction(data: {
  agentEmail: string;
  mandateType: 'EXCLUSIVE' | 'NON_EXCLUSIVE' | 'JOINT' | 'SUB_AGENT';
  commissionRate?: string;
  scope?: string;
  propertyIds?: string[];
  expiresAt?: string;
  notes?: string;
}) {
  try {
    const owner = await authService.requireUser();
    const relationship = await relationshipService.inviteAgent(owner, data);
    revalidatePath('/dashboard');
    return { success: true, relationship };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to send agent invitation.' };
  }
}

export async function respondToInvitationAction(
  relationshipId: string,
  action: 'ACCEPT' | 'REJECT',
  notes?: string
) {
  try {
    const agent = await authService.requireUser();
    const relationship = await relationshipService.respondToInvitation(agent, relationshipId, action, notes);
    revalidatePath('/dashboard');
    return { success: true, relationship };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to respond to invitation.' };
  }
}

export async function revokeRelationshipAction(relationshipId: string, reason?: string) {
  try {
    const actor = await authService.requireUser();
    const relationship = await relationshipService.revokeRelationship(actor, relationshipId, reason);
    revalidatePath('/dashboard');
    return { success: true, relationship };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to revoke mandate.' };
  }
}

export async function getOwnerRelationshipsAction() {
  const owner = await authService.requireRole(['OWNER']);
  return relationshipService.getOwnerRelationships(owner.id);
}

export async function getAgentRelationshipsAction() {
  const agent = await authService.requireRole(['AGENT']);
  return relationshipService.getAgentRelationships(agent.id);
}

// --- PHASE 2: AGENT CREDENTIAL & VERIFICATION LEVEL ACTIONS ---

export async function submitAgentCredentialAction(data: {
  level: AgentVerificationLevel;
  credentialType: AgentCredential['credentialType'];
  title: string;
  issuingAuthority: string;
  registrationNumber: string;
  documentUrl?: string;
  fileReference?: string;
  issuedAt?: string;
  expiresAt?: string;
}) {
  try {
    const agent = await authService.requireUser();
    const credential = await agentCredentialService.submitCredential(agent, data);
    revalidatePath('/dashboard');
    return { success: true, credential };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to submit agent credential.' };
  }
}

export async function reviewAgentCredentialAction(
  credentialId: string,
  status: 'VERIFIED' | 'REJECTED' | 'EXPIRED',
  reviewNotes?: string
) {
  try {
    const reviewer = await authService.requireUser();
    await staffAuthorizationService.requirePermission(reviewer, 'documents.review');
    const result = await agentCredentialService.reviewCredential(reviewer, credentialId, status, reviewNotes);
    revalidatePath('/admin');
    revalidatePath('/dashboard');
    return { success: true, ...result };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to review credential.' };
  }
}

export async function getAgentCredentialsAction(agentId?: string) {
  const user = await authService.requireUser();
  const targetId = agentId || user.id;
  if (targetId !== user.id) await staffAuthorizationService.requirePermission(user, 'documents.review');
  return agentCredentialService.getAgentCredentials(targetId);
}

export async function getAgentLevelExplanationAction(level?: AgentVerificationLevel) {
  const user = await authService.requireUser();
  const targetLevel = level || user.agentVerificationLevel || 'LEVEL_0_UNVERIFIED';
  return agentCredentialService.getVerificationLevelExplanation(targetLevel);
}

// --- PHASE 2: INSPECTION ESCALATION ACTIONS ---

export async function escalateInspectionAction(
  inspectionId: string,
  reason: string,
  discrepancyDetails: string
) {
  try {
    const reporter = await authService.requireUser();
    const result = await inspectionService.escalateInspection(reporter, inspectionId, reason, discrepancyDetails);
    revalidatePath('/admin');
    return { success: true, ...result };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to escalate inspection.' };
  }
}

export async function resolveInspectionEscalationAction(
  inspectionId: string,
  resolutionNotes: string
) {
  try {
    const reviewer = await authService.requireUser();
    const updated = await inspectionService.resolveEscalation(reviewer, inspectionId, resolutionNotes);
    revalidatePath('/admin');
    return { success: true, inspection: updated };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to resolve inspection escalation.' };
  }
}

// --- PHASE 3: AGENT ACTIVITY, LOCATION DISCREPANCY, & FEE BREAKDOWN ACTIONS ---

export async function getAgentActivityForOwnerAction(propertyId?: string) {
  try {
    const owner = await authService.requireUser();
    const activities = await relationshipService.getAgentActivityForOwner(owner, propertyId);
    return { success: true, activities };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to fetch agent activities.' };
  }
}

export async function reportLocationDiscrepancyAction(
  propertyId: string,
  data: {
    reportedLatitude?: number;
    reportedLongitude?: number;
    discrepancyNotes: string;
  }
) {
  try {
    const reporter = await authService.requireUser();
    const result = await propertyService.reportLocationDiscrepancy(reporter, propertyId, data);
    revalidatePath(`/property/${propertyId}`);
    revalidatePath('/admin');
    return { success: true, ...result };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to report location discrepancy.' };
  }
}

export async function calculateFeeBreakdownAction(
  propertyId: string,
  offerAmount?: number
) {
  try {
    const property = await propertyService.getPropertyById(propertyId);
    if (!property) {
      return { success: false, error: 'Property not found.' };
    }
    const feeBreakdown = applicationService.calculateFeeBreakdown(property, offerAmount);
    return { success: true, feeBreakdown };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to calculate fee breakdown.' };
  }
}

// --- STAGE 4: STAFF & ACCESS MANAGEMENT ACTIONS ---

export async function getCurrentStaffContextAction(): Promise<{
  success: boolean;
  context?: {
    staffAccount: StaffAccount;
    effectivePermissions: AdminPermission[];
    activeRoles: StaffRole[];
    scope: DataScope;
  } | null;
  error?: string;
}> {
  try {
    const user = await authService.getCurrentUser();
    if (!user || user.role !== 'ADMIN') {
      return { success: true, context: null };
    }
    const ctx = await staffAuthorizationService.getStaffContext(user);
    if (!ctx) return { success: true, context: null };
    return {
      success: true,
      context: {
        staffAccount: ctx.staffAccount,
        effectivePermissions: Array.from(ctx.effectivePermissions),
        activeRoles: ctx.activeRoles,
        scope: ctx.scope,
      },
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to retrieve staff context.' };
  }
}

export async function getStaffDirectoryAction(): Promise<{ success: boolean; staff?: StaffAccount[]; error?: string }> {
  try {
    const user = await authService.requireUser();
    const staff = await staffManagementService.listStaff(user);
    return { success: true, staff };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to retrieve staff directory.' };
  }
}

export async function inviteStaffAction(data: {
  name: string;
  email: string;
  phone?: string;
  roles: StaffRole[];
  scope?: DataScope;
  delegation?: DelegationCeiling;
  initialPassword: string;
}): Promise<{ success: boolean; staff?: StaffAccount; error?: string }> {
  try {
    const user = await authService.requireUser();
    if (typeof data.initialPassword !== 'string') return { success: false, error: 'A unique initial password is required.' };
    const staff = await staffManagementService.inviteStaff(user, data);
    revalidatePath('/admin');
    return { success: true, staff };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to onboard staff member.' };
  }
}

export async function updateStaffRolesAction(
  staffId: string,
  newRoles: StaffRole[]
): Promise<{ success: boolean; staff?: StaffAccount; error?: string }> {
  try {
    const user = await authService.requireUser();
    const staff = await staffManagementService.updateStaffRoles(user, staffId, newRoles);
    revalidatePath('/admin');
    return { success: true, staff };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update staff roles.' };
  }
}

export async function grantCustomPermissionAction(
  staffId: string,
  permission: AdminPermission,
  reason: string,
  durationHours: number,
  scope?: DataScope
): Promise<{ success: boolean; grant?: any; error?: string }> {
  try {
    const user = await authService.requireUser();
    const grant = await staffManagementService.grantCustomPermission(user, staffId, {
      permission,
      reason,
      durationHours,
      scope,
    });
    revalidatePath('/admin');
    return { success: true, grant };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to grant custom permission.' };
  }
}

export async function revokeCustomPermissionAction(
  staffId: string,
  grantId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const user = await authService.requireUser();
    await staffManagementService.revokeCustomPermission(user, staffId, grantId);
    revalidatePath('/admin');
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to revoke custom permission.' };
  }
}

export async function updateStaffStatusAction(
  staffId: string,
  newStatus: StaffStatus,
  reason?: string
): Promise<{ success: boolean; staff?: StaffAccount; error?: string }> {
  try {
    const user = await authService.requireUser();
    const staff = await staffManagementService.updateStaffStatus(user, staffId, newStatus, reason);
    revalidatePath('/admin');
    return { success: true, staff };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update staff status.' };
  }
}

export async function previewStaffPermissionsAction(
  staffId: string
): Promise<{ success: boolean; preview?: any; error?: string }> {
  try {
    const user = await authService.requireUser();
    const preview = await staffManagementService.previewEffectivePermissions(user, staffId);
    return { success: true, preview };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to preview staff permissions.' };
  }
}

// --- STAGE 5: FOUR-EYES APPROVAL QUEUE ACTIONS ---

export async function submitApprovalRequestAction(data: {
  actionType: ApprovalActionType;
  targetResourceType: 'PROPERTY' | 'USER' | 'STAFF' | 'SETTINGS';
  targetResourceId: string;
  proposedPayload: Record<string, any>;
  reason: string;
  supportingEvidence?: string;
}): Promise<{ success: boolean; request?: ApprovalRequest; error?: string }> {
  try {
    const user = await authService.requireUser();
    const request = await approvalService.submitApprovalRequest(user, data);
    revalidatePath('/admin');
    return { success: true, request };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to submit approval request.' };
  }
}

export async function getPendingApprovalsAction(): Promise<{ success: boolean; requests?: ApprovalRequest[]; error?: string }> {
  try {
    const user = await authService.requireUser();
    const requests = await approvalService.listPendingApprovals(user);
    return { success: true, requests };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to load pending approvals.' };
  }
}

export async function getAllApprovalsAction(): Promise<{ success: boolean; requests?: ApprovalRequest[]; error?: string }> {
  try {
    const user = await authService.requireUser();
    const requests = await approvalService.listAllApprovals(user);
    return { success: true, requests };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to load approval audit history.' };
  }
}

export async function decideApprovalAction(
  approvalId: string,
  decision: 'APPROVE' | 'REJECT',
  decisionNotes?: string
): Promise<{ success: boolean; request?: ApprovalRequest; error?: string }> {
  try {
    const user = await authService.requireUser();
    const request = await approvalService.decideApproval(user, approvalId, decision, decisionNotes);
    revalidatePath('/admin');
    revalidatePath('/marketplace');
    return { success: true, request };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to decide approval request.' };
  }
}

export async function cancelApprovalRequestAction(
  approvalId: string
): Promise<{ success: boolean; request?: ApprovalRequest; error?: string }> {
  try {
    const user = await authService.requireUser();
    const request = await approvalService.cancelApprovalRequest(user, approvalId);
    revalidatePath('/admin');
    return { success: true, request };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to cancel approval request.' };
  }
}

export async function executeEmergencyOverrideAction(data: {
  actionType: ApprovalActionType;
  targetResourceType: 'PROPERTY' | 'USER' | 'STAFF' | 'SETTINGS';
  targetResourceId: string;
  proposedPayload: Record<string, any>;
  incidentReference: string;
  mandatoryJustification: string;
}): Promise<{ success: boolean; request?: ApprovalRequest; error?: string }> {
  try {
    const user = await authService.requireUser();
    const request = await approvalService.executeEmergencyOverride(user, data);
    revalidatePath('/admin');
    return { success: true, request };
  } catch (err: any) {
    return { success: false, error: err.message || 'Emergency override execution failed.' };
  }
}

// --- AUDIT GOVERNANCE ACTIONS (PHASE 6) ---

export async function queryAuditLogsAction(
  filters?: {
    action?: AuditAction;
    objectType?: AuditLog['objectType'];
    objectId?: string;
    actorId?: string;
    startDate?: string;
    endDate?: string;
    correlationId?: string;
  },
  limit = 100
): Promise<{ success: boolean; logs?: AuditLog[]; error?: string }> {
  try {
    const user = await authService.requireUser();
    const logs = await auditService.listAuditLogs(user, filters, limit);
    return { success: true, logs };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to retrieve audit logs.' };
  }
}

export async function verifyAuditTrailIntegrityAction(): Promise<{
  success: boolean;
  verification?: {
    isValid: boolean;
    totalLogs: number;
    brokenAtIndex?: number;
    error?: string;
  };
  error?: string;
}> {
  try {
    const user = await authService.requireUser();
    const verification = await auditService.verifyAuditTrailIntegrity(user);
    revalidatePath('/admin');
    return { success: true, verification };
  } catch (err: any) {
    return { success: false, error: err.message || 'Audit trail integrity verification failed.' };
  }
}

export async function exportAuditLogsAction(
  format: 'json' | 'csv',
  filters?: {
    action?: AuditAction;
    objectType?: AuditLog['objectType'];
    objectId?: string;
    actorId?: string;
    startDate?: string;
    endDate?: string;
  }
): Promise<{
  success: boolean;
  exportData?: {
    fileName: string;
    mimeType: string;
    content: string;
    recordCount: number;
  };
  error?: string;
}> {
  try {
    const user = await authService.requireUser();
    const exportData = await auditService.exportAuditLogs(user, format, filters);
    revalidatePath('/admin');
    return { success: true, exportData };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to export audit logs.' };
  }
}

// --- USER CREDENTIAL DOCUMENTS, SAVED PROPERTIES & VERIFICATION OVERVIEW ACTIONS ---

export async function getUserDocumentsAction(targetUserId?: string): Promise<{
  success: boolean;
  documents?: UserDocument[];
  error?: string;
}> {
  try {
    const user = await authService.requireUser();
    if (targetUserId && targetUserId !== user.id) {
      await staffAuthorizationService.requirePermission(user, 'documents.view_metadata', { resourceId: targetUserId });
    }
    const documents = await documentService.listUserDocuments(user, targetUserId);
    return { success: true, documents };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to retrieve documents.' };
  }
}

export async function uploadUserDocumentAction(formData: FormData): Promise<{
  success: boolean;
  document?: UserDocument;
  error?: string;
}> {
  try {
    const user = await authService.requireUser();
    const file = formData.get('file') as File | null;
    const documentType = (formData.get('documentType') as UserDocumentType) || 'OTHER';
    const title = (formData.get('title') as string) || file?.name || 'Untitled Document';

    if (!file || typeof file.arrayBuffer !== 'function') {
      return { success: false, error: 'Please choose a valid file to upload.' };
    }

    const arrayBuf = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);

    const doc = await documentService.uploadUserDocument(
      user,
      buffer,
      file.name,
      file.type || 'application/pdf',
      documentType,
      title
    );

    revalidatePath('/profile');
    return { success: true, document: doc };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to upload document.' };
  }
}

export async function deleteUserDocumentAction(documentId: string): Promise<{
  success: boolean;
  error?: string;
}> {
  try {
    const user = await authService.requireUser();
    const success = await documentService.deleteUserDocument(user, documentId);
    revalidatePath('/profile');
    return { success };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to delete document.' };
  }
}

export async function reviewUserDocumentAction(
  documentId: string,
  status: Extract<UserDocumentStatus, 'UNDER_REVIEW' | 'VERIFIED' | 'REJECTED'>,
  reviewNotes?: string
): Promise<{ success: boolean; document?: UserDocument; error?: string }> {
  try {
    const admin = await authService.requireRole(['ADMIN']);
    const document = await documentService.reviewUserDocument(admin, documentId, status, reviewNotes);
    revalidatePath('/admin');
    revalidatePath('/profile');
    return { success: true, document };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to review verification document.' };
  }
}

export async function getSavedPropertyIdsAction(): Promise<{
  success: boolean;
  propertyIds: string[];
}> {
  try {
    const user = await authService.getCurrentUser();
    if (!user) {
      return { success: true, propertyIds: [] };
    }
    const db = getDb();
    const ids = db.savedPropertyIds?.[user.id] || [];
    return { success: true, propertyIds: ids };
  } catch {
    return { success: false, propertyIds: [] };
  }
}

export async function getSavedPropertiesAction(): Promise<{
  success: boolean;
  properties: Property[];
}> {
  try {
    const user = await authService.getCurrentUser();
    if (!user) {
      return { success: true, properties: [] };
    }
    const db = getDb();
    const ids = db.savedPropertyIds?.[user.id] || [];
    if (ids.length === 0) {
      return { success: true, properties: [] };
    }
    const allProps: Property[] = db.properties || [];
    const saved = allProps.filter((property) => ids.includes(property.id) && propertyService.isPublicListing(property))
      .map((property) => ({ ...property, documents: [] }));
    return { success: true, properties: saved };
  } catch {
    return { success: false, properties: [] };
  }
}

export async function toggleSavedPropertyAction(propertyId: string, desiredState?: boolean): Promise<{
  success: boolean;
  isSaved?: boolean;
  count?: number;
  error?: string;
}> {
  try {
    const user = await authService.requireUser();
    const db = getDb();
    if (!db.savedPropertyIds) {
      db.savedPropertyIds = {};
    }
    let userSaved = db.savedPropertyIds[user.id] || [];
    const isSaved = userSaved.includes(propertyId);
    const nextState = desiredState ?? !isSaved;

    if (!nextState) {
      userSaved = userSaved.filter((id) => id !== propertyId);
    } else if (!isSaved) {
      const listing = await propertyRepository.findById(propertyId);
      if (!listing || !propertyService.isPublicListing(listing)) throw new Error('Listing not found.');
      userSaved = [...(db.savedPropertyIds[user.id] || []).filter((id) => id !== propertyId), propertyId];
    }

    db.savedPropertyIds[user.id] = userSaved;
    saveDb(db);

    revalidatePath('/saved');
    revalidatePath('/profile');

    return { success: true, isSaved: nextState, count: userSaved.length };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to update saved properties.' };
  }
}

export async function getSeekerPreferencesAction(): Promise<{
  success: boolean;
  preferences?: SeekerHousingPreferences;
}> {
  try {
    const user = await authService.getCurrentUser();
    if (!user) {
      return { success: true };
    }
    const db = getDb();
    const pref = db.seekerPreferences?.[user.id];
    return { success: true, preferences: pref };
  } catch {
    return { success: true };
  }
}

export async function saveSeekerPreferencesAction(data: {
  targetLocations: string[];
  minBudget: string;
  maxBudget: string;
  propertyType: string;
  bedrooms: string;
  timeline: string;
}): Promise<{
  success: boolean;
  preferences?: SeekerHousingPreferences;
  error?: string;
}> {
  try {
    const user = await authService.requireUser();
    const db = getDb();
    if (!db.seekerPreferences) {
      db.seekerPreferences = {};
    }

    const now = new Date().toISOString();
    const pref: SeekerHousingPreferences = {
      userId: user.id,
      targetLocations: data.targetLocations,
      minBudget: data.minBudget,
      maxBudget: data.maxBudget,
      propertyType: data.propertyType,
      bedrooms: data.bedrooms,
      timeline: data.timeline,
      updatedAt: now,
    };

    db.seekerPreferences[user.id] = pref;
    saveDb(db);

    revalidatePath('/profile');
    return { success: true, preferences: pref };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to save housing preferences.' };
  }
}

export async function getUserVerificationOverviewAction(): Promise<{
  success: boolean;
  data?: {
    user: User;
    documents: UserDocument[];
    savedCount: number;
    inspectionCount: number;
    applicationCount: number;
    propertyCount: number;
  };
  error?: string;
}> {
  try {
    const user = await authService.requireUser();
    const db = getDb();

    const freshUser = (await userRepository.findById(user.id)) || user;
    const documents = await documentService.listUserDocuments(freshUser);
    const savedIds = db.savedPropertyIds?.[freshUser.id] || [];
    const inspections = (db.inspections || []).filter((i) => i.seekerId === freshUser.id);
    const applications = (db.applications || []).filter((a) => a.seekerId === freshUser.id);
    const properties = (db.properties || []).filter(
      (p) => p.ownerId === freshUser.id || p.authorizedAgentId === freshUser.id
    );

    return {
      success: true,
      data: {
        user: freshUser,
        documents,
        savedCount: savedIds.length,
        inspectionCount: inspections.length,
        applicationCount: applications.length,
        propertyCount: properties.length,
      },
    };
  } catch (err: any) {
    return { success: false, error: err.message || 'Failed to retrieve profile overview.' };
  }
}


