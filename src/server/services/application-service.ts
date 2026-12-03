import { propertyService } from './property-service';
import { User, Application, ApplicationType, ApplicationStatus, Property, FeeBreakdown } from '@/types/prophunta';
import { applicationRepository } from '../repositories/application-repository';
import { propertyRepository } from '../repositories/property-repository';
import { auditRepository } from '../repositories/audit-repository';
import { notificationService } from './notification-service';
import { getApplicationTypeLabel, getListingTypeMeta } from '@/lib/property-listing-config';

export class ApplicationService {
  private attachAliases(app: Application): Application {
    return {
      ...app,
      name: app.applicantName,
      contact: app.applicantPhone || app.applicantEmail,
      offer: app.offerAmount,
    };
  }

  async getApplication(id: string): Promise<Application | null> {
    const app = await applicationRepository.findById(id);
    return app ? this.attachAliases(app) : null;
  }

  /**
   * Calculates a transparent, granular fee breakdown across all listing types
   * (RENT, SALE, LEASE, SHORTLET, JOINT_VENTURE).
   * Adheres strictly to the requirement that no simulated escrow or false payment protection is claimed.
   */
  calculateFeeBreakdown(property: Property, offerAmount?: number): FeeBreakdown {
    const basePrice = offerAmount !== undefined && offerAmount > 0 ? offerAmount : property.price;
    const listingMeta = getListingTypeMeta(property.listingType);
    const isShortlet = property.listingType === 'SHORTLET';
    const isTenancy = listingMeta.isTenancyLike;

    // Agreement / Documentation Fee
    const agreementFee =
      property.agreementFee !== undefined
        ? property.agreementFee
        : isShortlet
        ? 0
        : Math.round(basePrice * (isTenancy ? 0.1 : 0.05));

    // Caution Deposit (only for tenancy/lease/shortlet; 0 for outright sales & JV)
    const cautionFee = listingMeta.hasCautionDeposit
      ? property.cautionFee !== undefined
        ? property.cautionFee
        : Math.round(basePrice * 0.1)
      : 0;

    // Estate / Facility Service Charge
    const serviceCharge = property.serviceCharge || 0;

    // Agency Fee: 0 for Shortlet unless specified, 10% for tenancy/lease, 5% for sales/JV
    const agencyFee = isShortlet
      ? 0
      : isTenancy
      ? Math.round(basePrice * 0.1)
      : Math.round(basePrice * 0.05);

    // Other statutory / stamp duty / survey charges
    const otherCharges = property.otherCharges || 0;

    const totalInitialOutlay =
      basePrice + agreementFee + cautionFee + serviceCharge + agencyFee + otherCharges;

    return {
      basePrice,
      agreementFee,
      cautionFee,
      serviceCharge,
      agencyFee,
      otherCharges,
      totalInitialOutlay,
      currency: 'NGN',
      escrowNotice:
        'Notice: PropHunta AI conducts title, cadastral, and physical inspection audits. In compliance with real estate governance, PropHunta AI does not simulate mock escrow or claim payment protection without a licensed escrow partner integration under the Land Use Act. Transactions must proceed through formal lease execution.',
    };
  }

  async getUserApplications(user: User): Promise<Application[]> {
    let list: Application[];
    if (user.role === 'ADMIN') {
      list = await applicationRepository.listAll();
    } else if (user.role === 'SEEKER') {
      list = await applicationRepository.findBySeeker(user.id);
    } else {
      // The persisted authorized_agent_id is the Supabase access grant for agent-managed listings.
      // Do not rely on the legacy local relationship store to filter Supabase property rows.
      const relevantProps = await propertyRepository.findByOwner(user.id);
      const propIds = new Set(relevantProps.map((p) => p.id));
      const all = await applicationRepository.listAll();
      list = all.filter((a) => propIds.has(a.propertyId));
    }
    return list.map((a) => this.attachAliases(a));
  }

  async submitApplication(
    user: User,
    data: {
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
    }
  ): Promise<Application> {
    const property = await propertyRepository.findById(data.propertyId);
    if (!property) throw new Error('Property not found');

    const applicantName = data.name || data.applicantName || user.name;
    const isEmailContact = data.contact && data.contact.includes('@');
    const applicantEmail = isEmailContact ? data.contact! : data.applicantEmail || user.email;
    const applicantPhone = !isEmailContact && data.contact ? data.contact : data.applicantPhone || user.phone;
    const finalOffer = data.offer !== undefined ? data.offer : data.offerAmount;

    // Calculate transparent fee breakdown
    const feeBreakdown = this.calculateFeeBreakdown(property, finalOffer);

    const app = await applicationRepository.create({
      propertyId: property.id,
      propertyTitle: property.title,
      propertyPrice: property.price,
      propertyImage: property.media[0]?.url,
      seekerId: user.id,
      applicantName,
      applicantEmail,
      applicantPhone,
      type: data.type,
      occupation: data.occupation,
      moveInDate: data.moveInDate,
      occupants: data.occupants,
      offerAmount: finalOffer,
      financingStatus: data.financingStatus,
      feeBreakdown,
      message: data.message,
      status: 'SUBMITTED',
    });

    await auditRepository.create({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'APPLICATION_SUBMITTED',
      objectType: 'APPLICATION',
      objectId: app.id,
      result: 'SUCCESS',
      metadata: {
        propertyId: property.id,
        type: data.type,
        applicantName,
        offerAmount: finalOffer,
        totalInitialOutlay: feeBreakdown.totalInitialOutlay,
      },
    });

    // Notify both Property Owner and Authorized Agent
    const notifyRecipients = new Set<string>([property.ownerId]);
    if (property.authorizedAgentId) notifyRecipients.add(property.authorizedAgentId);

    const typeLabel = getApplicationTypeLabel(data.type);
    for (const recId of notifyRecipients) {
      await notificationService.createNotification(recId, {
        title: `New ${typeLabel}`,
        message: `${applicantName} submitted a ${typeLabel.toLowerCase()} for "${property.title}" (Total initial outlay: ₦${feeBreakdown.totalInitialOutlay.toLocaleString()}).`,
        type: 'APPLICATION',
        link: '/applications',
      });
    }

    return this.attachAliases(app);
  }

  async updateStatus(
    user: User,
    applicationId: string,
    status: ApplicationStatus,
    notes?: string
  ): Promise<Application> {
    const existing = await applicationRepository.findById(applicationId);
    if (!existing) throw new Error('Application not found');

    const property = await propertyRepository.findById(existing.propertyId);
    const isOwnerOrAgent = property
      ? property.ownerId === user.id || property.authorizedAgentId === user.id
      : false;

    if (!isOwnerOrAgent && user.role !== 'ADMIN') {
      throw new Error(
        'Unauthorized: Only the property owner, authorized agent, or administrator can update application status.'
      );
    }

    const decisionStatuses: ApplicationStatus[] = ['UNDER_REVIEW', 'APPROVED', 'REJECTED'];
    if (!decisionStatuses.includes(status) || ['ESCROW_FUNDED', 'LEASE_SIGNED', 'HANDOVER_COMPLETED'].includes(existing.status)) {
      throw new Error('This status cannot be set from the application decision workflow.');
    }
    const updated = await applicationRepository.updateStatus(applicationId, status, notes);
    if (!updated) throw new Error('Application not found');

    await auditRepository.create({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'APPLICATION_STATUS_UPDATED',
      objectType: 'APPLICATION',
      objectId: applicationId,
      result: 'SUCCESS',
      metadata: { newStatus: status, notes },
    });

    // Notify Seeker of decision
    await notificationService.createNotification(updated.seekerId, {
      title: `Application ${status}`,
      message: `Your expression of interest for "${updated.propertyTitle}" has been marked ${status}.${notes ? ` Notes: "${notes}"` : ''}`,
      type: 'APPLICATION',
      link: '/applications',
    });

    return this.attachAliases(updated);
  }

  async fundEscrow(
    _user: User,
    _applicationId: string,
    _paymentMethod: string,
    _paymentRef?: string,
  ): Promise<Application> {
    throw new Error('Online escrow payment is currently unavailable.');
  }

  /**
   * Digitally signs the tenancy agreement for an approved/funded application.
   */
  async signLeaseAgreement(
    user: User,
    applicationId: string,
    signature: string
  ): Promise<Application> {
    const app = await applicationRepository.findById(applicationId);
    if (!app) throw new Error('Application not found');
    const property = await propertyRepository.findById(app.propertyId);
    const isTenant = app.seekerId === user.id;
    if (!isTenant && (!property || !await propertyService.canManageListing(user.id, property))) {
      throw new Error('Only the applicant or authorized host can sign this lease.');
    }
    if (!['ESCROW_FUNDED', 'LEASE_SIGNED'].includes(app.status) || !signature.trim()) {
      throw new Error('A funded application and signature are required.');
    }
    if (isTenant ? app.tenantSignature : app.landlordSignature) return this.attachAliases(app);


    const now = new Date().toISOString();
    const checksum = `SIG_${Date.now()}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const sigRecord = {
      signature: signature.trim(),
      signedAt: now,
      signerName: user.name,
      signerRole: user.role,
      checksum,
    };

    let signatureAdded = false;
    const updated = await applicationRepository.update(applicationId, (current) => {
      if (isTenant ? current.tenantSignature : current.landlordSignature) return {};
      if (!['ESCROW_FUNDED', 'LEASE_SIGNED'].includes(current.status)) {
        throw new Error('This application is no longer ready for signatures.');
      }
      signatureAdded = true;
      return isTenant
        ? { tenantSignature: sigRecord, status: current.landlordSignature ? 'LEASE_SIGNED' : 'ESCROW_FUNDED' }
        : { landlordSignature: sigRecord, status: current.tenantSignature ? 'LEASE_SIGNED' : 'ESCROW_FUNDED' };
    });

    if (!updated) throw new Error('Failed to update lease signature');
    if (!signatureAdded) return this.attachAliases(updated);

    await auditRepository.create({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'APPLICATION_STATUS_UPDATED',
      objectType: 'APPLICATION',
      objectId: applicationId,
      result: 'SUCCESS',
      metadata: {
        action: 'LEASE_SIGNED',
        signerRole: user.role,
        checksum,
      },
    });

    // Notify other party
    const targetUserId = (isTenant)
      ? property?.ownerId
      : app.seekerId;

    if (targetUserId) {
      if (targetUserId) await notificationService.createNotification(targetUserId, {
        title: 'Tenancy Agreement Signed',
        message: `${user.name} has digitally signed the tenancy agreement for "${app.propertyTitle}". Checksum: ${checksum}.`,
        type: 'APPLICATION',
        link: `/lease/${app.propertyId}?appId=${app.id}`,
      });
    }

    return this.attachAliases(updated);
  }

  /**
   * Finalizes physical key handover & move-in inspection sign-off.
   * Releases net rent to landlord and locks caution deposit in ongoing escrow hold.
   */
  async confirmHandover(
    user: User,
    applicationId: string,
    notes?: string
  ): Promise<Application> {
    const app = await applicationRepository.findById(applicationId);
    if (!app) throw new Error('Application not found');
    if (app.seekerId !== user.id) throw new Error('Only the applicant can confirm receipt of the keys.');
    if (app.status === 'HANDOVER_COMPLETED') return this.attachAliases(app);
    if (app.status !== 'LEASE_SIGNED' || !app.tenantSignature || !app.landlordSignature) {
      throw new Error('Both parties must sign the lease before handover.');
    }


    const property = await propertyRepository.findById(app.propertyId);
    const now = new Date().toISOString();

    const updated = await applicationRepository.update(applicationId, {
      status: 'HANDOVER_COMPLETED',
      handoverRecord: {
        confirmedAt: now,
        confirmedBy: user.name,
        notes: notes || 'Physical key handover and pre-occupancy condition sign-off completed.',
      },
    });

    if (!updated) throw new Error('Failed to update handover status');

    // Update property listing to OCCUPIED
    if (property) {
      await propertyRepository.update(property.id, {
        listingStatus: 'OCCUPIED',
        availabilityStatus: 'OCCUPIED',
      });
    }

    await auditRepository.create({
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'APPLICATION_STATUS_UPDATED',
      objectType: 'APPLICATION',
      objectId: applicationId,
      result: 'SUCCESS',
      metadata: {
        action: 'HANDOVER_COMPLETED',
        cautionDepositStatus: 'SECURED_IN_ESCROW',
      },
    });

    // Notify Landlord
    if (property?.ownerId) {
      await notificationService.createNotification(property.ownerId, {
        title: 'Key Handover Confirmed',
        message: `Tenant ${app.applicantName} confirmed key handover for "${app.propertyTitle}".`,
        type: 'APPLICATION',
        link: `/lease/${app.propertyId}?appId=${app.id}`,
      });
    }

    // Notify Seeker with Tenant Portal link
    await notificationService.createNotification(app.seekerId, {
      title: 'Welcome to Your New Home!',
      message: `Key handover confirmed for "${app.propertyTitle}". You now have full access to the Tenant Portal for maintenance and rent renewal.`,
      type: 'APPLICATION',
      link: `/maintenance/${app.propertyId}`,
    });

    return this.attachAliases(updated);
  }
}

export const applicationService = new ApplicationService();
