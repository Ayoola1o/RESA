import { staffAuthorizationService } from './staff-authorization-service';
import crypto from 'crypto';
import { cookies } from 'next/headers';
import { User, UserRole } from '@/types/prophunta';
import { userRepository } from '../repositories/user-repository';
import { auditRepository } from '../repositories/audit-repository';
import { notificationService } from './notification-service';
import { getDb, saveDb } from '../db/store';
import { getSupabaseServerClient } from '@/lib/supabase/server';

function supabaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY));
}

function mapSupabaseProfile(authUser: { id: string; email?: string; user_metadata?: Record<string, unknown>; created_at: string }, profile: Record<string, unknown>, agent?: Record<string, unknown> | null): User {
  const metadata = authUser.user_metadata || {};
  const role = (profile.role === 'OWNER' || profile.role === 'AGENT' || profile.role === 'ADMIN' ? profile.role : 'SEEKER') as UserRole;
  const profileData = (profile.profile_data && typeof profile.profile_data === 'object' ? profile.profile_data : {}) as Record<string, unknown>;
  return {
    id: authUser.id,
    name: String(profile.name || metadata.name || authUser.email || ''),
    email: String(authUser.email || ''),
    phone: String(profile.phone || metadata.phone || ''),
    role,
    verificationStatus: (profile.verification_status as User['verificationStatus']) || 'UNVERIFIED',
    kycStatus: (profileData.kycStatus as User['kycStatus']) || 'NOT_SUBMITTED',
    kycDocumentType: profileData.kycDocumentType as User['kycDocumentType'],
    kycDocumentNumber: profileData.kycDocumentNumber as string | undefined,
    kycDocumentUrl: profileData.kycDocumentUrl as string | undefined,
    kycSubmittedAt: profileData.kycSubmittedAt as string | undefined,
    kycReviewedAt: profileData.kycReviewedAt as string | undefined,
    kycReviewedBy: profileData.kycReviewedBy as string | undefined,
    kycRejectionReason: profileData.kycRejectionReason as string | undefined,
    agencyName: String(agent?.agency_name || metadata.agencyName || '') || undefined,
    licenseNumber: String(agent?.license_number || metadata.licenseNumber || '') || undefined,
    createdAt: String(profile.created_at || authUser.created_at),
    updatedAt: String(profile.updated_at || profile.created_at || authUser.created_at),
  };
}

const SESSION_COOKIE_NAME = 'prophunta_session';
const SESSION_DURATION_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const SESSION_SECRET = process.env.SESSION_SECRET || 'prophunta_secret_hmac_auth_2026_super_secure';

function createSignedSessionToken(payload: { userId: string; role: UserRole; email: string; expiresAt: string; nonce: string }): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('hex');
  return `${data}.${signature}`;
}

function verifySignedSessionToken(token: string): { userId: string; role: UserRole; email: string; expiresAt: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [data, signature] = parts;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('hex');
    if (signature !== expected) return null;
    const payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf-8'));
    if (new Date(payload.expiresAt) < new Date()) return null;
    return payload;
  } catch {
    return null;
  }
}

export class AuthService {
  async register(data: {
    name: string;
    email: string;
    password?: string;
    phone: string;
    role: UserRole;
    agencyName?: string;
    licenseNumber?: string;
  }): Promise<{ user: User | null; error?: string; needsEmailConfirmation?: boolean }> {
    // Security: Prevent public registration from granting the ADMIN role
    if (data.role === 'ADMIN') {
      return { user: null, error: 'Administrator role cannot be assigned through public registration.' };
    }

    if (!supabaseConfigured()) {
      const existing = await userRepository.findByEmail(data.email);
      if (existing) return { user: null, error: 'An account with this email already exists.' };
    }

    if (data.password && data.password.length < 6) {
      return { user: null, error: 'Password must be at least 6 characters long.' };
    }

    const assignedRole: UserRole = ['SEEKER', 'OWNER', 'AGENT'].includes(data.role) ? data.role : 'SEEKER';

    if (supabaseConfigured()) {
      const supabase = await getSupabaseServerClient();
      if (!supabase) return { user: null, error: 'Authentication is temporarily unavailable.' };
      const { data: result, error } = await supabase.auth.signUp({
        email: data.email.trim().toLowerCase(),
        password: data.password || '',
        options: {
          data: {
            name: data.name.trim(), phone: data.phone.trim(), role: assignedRole,
            agencyName: data.agencyName?.trim() || '', licenseNumber: data.licenseNumber?.trim() || '',
          }
        },
      });
      if (error) return { user: null, error: /already registered|already exists/i.test(error.message) ? 'An account with this email already exists.' : error.message };
      if (!result.user) return { user: null, error: 'Could not create your account.' };
      const user: User = {
        id: result.user.id, name: data.name.trim(), email: result.user.email || data.email.trim().toLowerCase(),
        phone: data.phone.trim(), role: assignedRole, verificationStatus: 'UNVERIFIED', kycStatus: 'NOT_SUBMITTED',
        agencyName: data.agencyName?.trim() || undefined, licenseNumber: data.licenseNumber?.trim() || undefined,
        createdAt: result.user.created_at, updatedAt: result.user.created_at,
      };
      if (result.session) {
        await auditRepository.create({ actorId: user.id, actorEmail: user.email, actorRole: user.role, action: 'USER_REGISTERED', objectType: 'USER', objectId: user.id, result: 'SUCCESS', metadata: { role: user.role, verificationStatus: 'UNVERIFIED' } });
      }
      return result.session ? { user } : { user: null, needsEmailConfirmation: true };
    }

    // Security: Do not automatically mark any user (including seekers) as KYC verified
    const user = await userRepository.create(
      {
        name: data.name.trim(),
        email: data.email.toLowerCase().trim(),
        phone: data.phone.trim(),
        role: assignedRole,
        verificationStatus: 'UNVERIFIED',
        kycStatus: 'NOT_SUBMITTED',
        agencyName: data.agencyName?.trim(),
        licenseNumber: data.licenseNumber?.trim(),
      },
      data.password || 'Password123!'
    );

    // Create session
    await this.createSession(user);

    // Audit log
    await auditRepository.create({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'USER_REGISTERED',
      objectType: 'USER',
      objectId: user.id,
      result: 'SUCCESS',
      metadata: { role: user.role, verificationStatus: 'UNVERIFIED' },
    });

    return { user };
  }

  async login(email: string, plainPassword: string): Promise<{ user: User | null; error?: string }> {
    if (supabaseConfigured()) {
      const supabase = await getSupabaseServerClient();
      if (!supabase) return { user: null, error: 'Authentication is temporarily unavailable.' };
      const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: plainPassword });
      if (error || !data.user) return { user: null, error: 'Invalid email or password.' };
      const { data: profile, error: profileError } = await supabase.from('profiles').select('*').eq('id', data.user.id).maybeSingle();
      if (profileError || !profile) {
        await supabase.auth.signOut();
        return { user: null, error: 'Your account profile is not ready. Please contact support.' };
      }
      const { data: agent } = profile.role === 'AGENT' ? await supabase.from('agent_profiles').select('agency_name,license_number').eq('user_id', data.user.id).maybeSingle() : { data: null };
      const user = mapSupabaseProfile(data.user, profile as Record<string, unknown>, agent as Record<string, unknown> | null);
      if (user.verificationStatus === 'SUSPENDED' || (user.role === 'ADMIN' && !await staffAuthorizationService.getStaffContext(user))) {
        await supabase.auth.signOut();
        return { user: null, error: 'This account is inactive or not authorized for staff access.' };
      }
      await auditRepository.create({ actorId: user.id, actorEmail: user.email, actorRole: user.role, action: 'USER_LOGIN', objectType: 'USER', objectId: user.id, result: 'SUCCESS' });
      return { user };
    }

    const user = await userRepository.findByEmail(email);
    if (!user) {
      return { user: null, error: 'Invalid email or password.' };
    }

    const isValid = user.verificationStatus !== 'SUSPENDED'
      && !(user.role === 'ADMIN' && plainPassword === 'TemporaryStaffPass123!')
      && await userRepository.verifyPassword(user.id, plainPassword)
      && (user.role !== 'ADMIN' || Boolean(await staffAuthorizationService.getStaffContext(user)));
    if (!isValid) {
      await auditRepository.create({
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: 'USER_LOGIN',
        objectType: 'USER',
        objectId: user.id,
        result: 'FAILURE',
        metadata: { reason: 'Incorrect password' },
      });
      return { user: null, error: 'Invalid email or password.' };
    }

    await this.createSession(user);

    await auditRepository.create({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'USER_LOGIN',
      objectType: 'USER',
      objectId: user.id,
      result: 'SUCCESS',
    });

    return { user };
  }

  async changePassword(user: User, currentPassword: string, newPassword: string): Promise<{ success: boolean; error?: string }> {
    if (user.role === 'ADMIN' && (newPassword.length < 16 || newPassword === 'TemporaryStaffPass123!')) {
      return { success: false, error: 'Choose a unique staff password of at least 16 characters.' };
    }
    if (newPassword.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters.' };
    }
    if (supabaseConfigured()) {
      const supabase = await getSupabaseServerClient();
      if (!supabase) return { success: false, error: 'Authentication is temporarily unavailable.' };
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) return { success: false, error: error.message };
      await auditRepository.create({ actorId: user.id, actorEmail: user.email, actorRole: user.role, action: 'USER_PASSWORD_RESET', objectType: 'USER', objectId: user.id, result: 'SUCCESS' });
      return { success: true };
    }
    if (!await userRepository.verifyPassword(user.id, currentPassword)) {
      return { success: false, error: 'The current password is incorrect.' };
    }
    await userRepository.updatePassword(user.id, newPassword);
    this.revokeSessions(user.id);
    await this.createSession(user);
    await auditRepository.create({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'USER_PASSWORD_RESET',
      objectType: 'USER',
      objectId: user.id,
      result: 'SUCCESS',
    });
    return { success: true };
  }

  async logout(): Promise<void> {
    if (supabaseConfigured()) {
      const supabase = await getSupabaseServerClient();
      await supabase?.auth.signOut();
    }
    try {
      const cookieStore = await cookies();
      const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      if (token) {
        const db = getDb();
        delete db.sessions[token];
        saveDb(db);
      }
      cookieStore.delete(SESSION_COOKIE_NAME);
    } catch {
      // Non-request scope
    }
  }

  async createSession(user: User): Promise<string> {
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
    const token = createSignedSessionToken({
      userId: user.id,
      role: user.role,
      email: user.email,
      expiresAt,
      nonce: crypto.randomUUID(),
    });

    const db = getDb();
    db.sessions[token] = {
      userId: user.id,
      role: user.role,
      expiresAt,
    };
    saveDb(db);

    try {
      const cookieStore = await cookies();
      cookieStore.set(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge: 14 * 24 * 60 * 60,
      });
    } catch {
      // Non-request scope
    }

    return token;
  }

  /**
   * Derive current user and role strictly from the authenticated session
   */
  async getCurrentUser(): Promise<User | null> {
    if (supabaseConfigured()) {
      const supabase = await getSupabaseServerClient();
      if (!supabase) return null;
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) return null;
      const { data: profile, error } = await supabase.from('profiles').select('*').eq('id', authData.user.id).maybeSingle();
      if (error || !profile) return null;
      const { data: agent } = profile.role === 'AGENT' ? await supabase.from('agent_profiles').select('agency_name,license_number').eq('user_id', authData.user.id).maybeSingle() : { data: null };
      const user = mapSupabaseProfile(authData.user, profile as Record<string, unknown>, agent as Record<string, unknown> | null);
      if (user.verificationStatus === 'SUSPENDED' || (user.role === 'ADMIN' && !await staffAuthorizationService.getStaffContext(user))) return null;
      return user;
    }
    let token: string | undefined;
    try {
      const cookieStore = await cookies();
      token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    } catch {
      // Non-request scope
    }

    if (!token) {
      return null;
    }

    const db = getDb();
    const session = db.sessions[token];
    if (!session) {
      return null;
    }

    // Check expiration
    if (new Date(session.expiresAt) < new Date()) {
      delete db.sessions[token];
      saveDb(db);
      return null;
    }

    const verified = token.includes('.') ? verifySignedSessionToken(token) : null;
    if (token.includes('.') && verified?.userId !== session.userId) return null;
    const user = await userRepository.findById(session.userId);
    if (!user || user.verificationStatus === 'SUSPENDED') return null;
    if (user.role === 'ADMIN') {
      if (await userRepository.verifyPassword(user.id, 'TemporaryStaffPass123!')) return null;
      if (!await staffAuthorizationService.getStaffContext(user)) return null;
    }
    return user;
  }

  private revokeSessions(userId: string) {
    const db = getDb();
    for (const [token, session] of Object.entries(db.sessions)) {
      if (session.userId === userId) delete db.sessions[token];
    }
    saveDb(db);
  }

  async switchDemoRole(targetRole: UserRole): Promise<User | null> {
    const db = getDb();
    const targetUser = db.users.find((u) => u.role === targetRole);
    if (!targetUser) return null;

    await this.createSession(targetUser);

    await auditRepository.create({
      actorId: targetUser.id,
      actorEmail: targetUser.email,
      actorRole: targetRole,
      action: 'USER_ROLE_CHANGED',
      objectType: 'USER',
      objectId: targetUser.id,
      result: 'SUCCESS',
      metadata: { newRole: targetRole },
    });

    return targetUser;
  }

  async requireUser(): Promise<User> {
    const user = await this.getCurrentUser();
    if (!user) {
      throw new Error('Authentication required: Active session not found.');
    }
    return user;
  }

  async requireRole(allowedRoles: UserRole[]): Promise<User> {
    const user = await this.requireUser();
    if (!allowedRoles.includes(user.role)) {
      throw new Error(`Forbidden: Access requires one of [${allowedRoles.join(', ')}] role.`);
    }
    return user;
  }

  /**
   * Enforce identity KYC verification eligibility before protected operations
   */
  async requireKycVerified(user: User): Promise<User> {
    if (user.role === 'ADMIN') {
      return user; // Admins have platform governance bypass
    }
    if (user.verificationStatus !== 'VERIFIED' || user.kycStatus !== 'VERIFIED') {
      throw new Error(
        'Identity KYC verification required: Please complete identity verification before performing protected actions.'
      );
    }
    return user;
  }

  /**
   * Submit KYC identity documents for verification review
   */
  async submitKyc(
    user: User,
    data: {
      documentType: 'NIN' | 'PASSPORT' | 'DRIVERS_LICENSE' | 'VOTERS_CARD';
      documentNumber: string;
      documentUrl?: string;
    }
  ): Promise<User> {
    const now = new Date().toISOString();
    const updated = await userRepository.update(user.id, {
      kycStatus: 'PENDING',
      verificationStatus: 'PENDING',
      kycDocumentType: data.documentType,
      kycDocumentNumber: data.documentNumber.trim(),
      kycDocumentUrl: data.documentUrl || `/secure-vault/kyc/${user.id}/${data.documentType.toLowerCase()}.pdf`,
      kycSubmittedAt: now,
    });
    if (!updated) throw new Error('User not found');

    await auditRepository.create({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'KYC_SUBMITTED',
      objectType: 'USER',
      objectId: user.id,
      result: 'SUCCESS',
      metadata: { documentType: data.documentType, documentNumber: data.documentNumber },
    });

    const { verificationAssignmentService } = await import('./verification-assignment-service');
    await verificationAssignmentService.createUserIdentityTask(user.id, user);

    return updated;
  }

  /**
   * Admin workflow for reviewing user KYC submissions
   */
  async reviewKyc(
    adminUser: User,
    targetUserId: string,
    outcome: 'VERIFIED' | 'REJECTED' | 'CHANGES_REQUIRED',
    notes?: string
  ): Promise<User> {
    if (adminUser.role !== 'ADMIN') {
      throw new Error('Only Administrators can review KYC identity submissions.');
    }

    await staffAuthorizationService.requirePermission(
      adminUser,
      outcome === 'VERIFIED' ? 'verification.approve' : 'verification.reject'
    );
    const { verificationAssignmentService } = await import('./verification-assignment-service');
    await verificationAssignmentService.assertUserAssigned(adminUser, targetUserId);
    if (outcome !== 'VERIFIED' && !notes?.trim()) throw new Error('A reason is required when rejecting identity verification or requesting changes.');

    const now = new Date().toISOString();
    const targetUser = await userRepository.findById(targetUserId);
    if (!targetUser) throw new Error('Target user not found');

    const verificationStatus = outcome === 'VERIFIED' ? 'VERIFIED' : 'UNVERIFIED';

    const updated = await userRepository.update(targetUserId, {
      kycStatus: outcome,
      verificationStatus,
      kycReviewedAt: now,
      kycReviewedBy: adminUser.id,
      kycRejectionReason: outcome !== 'VERIFIED' ? notes : undefined,
    });
    if (!updated) throw new Error('Failed to update KYC status');
    await verificationAssignmentService.completeUserIdentityTask(adminUser, targetUserId, notes?.trim() || `Identity review marked ${outcome}.`);

    await auditRepository.create({
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.role,
      action: outcome === 'VERIFIED' ? 'KYC_APPROVED' : 'KYC_REJECTED',
      objectType: 'USER',
      objectId: targetUserId,
      result: 'SUCCESS',
      metadata: { outcome, notes },
    });
    await notificationService.createNotification(targetUserId, {
      title: outcome === 'VERIFIED' ? 'Identity verified' : outcome === 'REJECTED' ? 'Identity verification rejected' : 'Identity changes requested',
      message: outcome === 'VERIFIED' ? 'Your identity verification has been approved.' : notes?.trim() || 'Please update your identity submission.',
      type: 'VERIFICATION', link: '/profile',
    });

    return updated;
  }

  async getAllUsers(adminUser: User): Promise<User[]> {
    const context = await staffAuthorizationService.requirePermission(adminUser, 'users.view_limited');
    const users = await userRepository.listAll();
    if (context.activeRoles.includes('SUPER_ADMIN')) return users;
    return users.filter((user) => user.role !== 'ADMIN').map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      verificationStatus: user.verificationStatus,
      kycStatus: user.kycStatus,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      profilePhoto: user.profilePhoto,
      location: user.location,
      agencyName: user.agencyName,
      licenseNumber: user.licenseNumber,
    }));
  }

  async updateUserVerificationStatus(
    adminUser: User,
    targetUserId: string,
    status: import('@/types/prophunta').UserVerificationStatus
  ): Promise<User> {
    await staffAuthorizationService.requirePermission(adminUser, 'users.suspend', { resourceId: targetUserId });
    const target = await userRepository.findById(targetUserId);
    if (!target || target.role === 'ADMIN') throw new Error('Manage staff status through Staff & RBAC.');
    const restoredStatus = target.kycStatus === 'VERIFIED' ? 'VERIFIED' : 'UNVERIFIED';
    if (status !== 'SUSPENDED' && (target.verificationStatus !== 'SUSPENDED' || status !== restoredStatus)) {
      throw new Error('Only suspended accounts can be reactivated at their existing verification level.');
    }
    const updated = await userRepository.update(targetUserId, { verificationStatus: status });
    if (!updated) throw new Error('User not found');
    if (status === 'SUSPENDED') this.revokeSessions(targetUserId);

    await auditRepository.create({
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.role,
      action: status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_STATUS_UPDATED',
      objectType: 'USER',
      objectId: targetUserId,
      result: 'SUCCESS',
      metadata: { newStatus: status },
    });

    return updated;
  }

  async updateUserRole(adminUser: User, targetUserId: string, newRole: UserRole): Promise<User> {
    const context = await staffAuthorizationService.getStaffContext(adminUser);
    if (!context || !context.activeRoles.includes('SUPER_ADMIN')) {
      throw new Error('Forbidden: Only Super Administrators can modify user account roles.');
    }
    if (newRole === 'ADMIN') {
      throw new Error('Forbidden: Staff accounts must be provisioned through Staff & RBAC management.');
    }
    const target = await userRepository.findById(targetUserId);
    if (!target) throw new Error('User not found');
    if (target.role === 'ADMIN') {
      throw new Error('Forbidden: Staff account roles must be managed through Staff & RBAC.');
    }
    const updated = await userRepository.update(targetUserId, { role: newRole });
    if (!updated) throw new Error('User not found');

    await auditRepository.create({
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      actorRole: adminUser.role,
      action: 'USER_ROLE_CHANGED',
      objectType: 'USER',
      objectId: targetUserId,
      result: 'SUCCESS',
      metadata: { previousRole: target.role, newRole },
    });

    return updated;
  }
}

export const authService = new AuthService();
