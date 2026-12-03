import { PropertyVerification } from '@/types/prophunta';
import { getDb, saveDb } from '../db/store';
import { getSupabaseAdminClient } from '@/lib/supabase/admin';

function verificationClient() {
  const client = getSupabaseAdminClient();
  if (!client && process.env.NODE_ENV === 'production' && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    throw new Error('Supabase server credentials are missing; refusing to use temporary local verification storage.');
  }
  return client;
}

function rowToVerification(row: Record<string, any>): PropertyVerification {
  return {
    verificationId: row.verification_id,
    propertyId: row.property_id,
    reviewerId: row.reviewer_id || undefined,
    ownerIdentityStatus: row.owner_identity_status,
    locationStatus: row.location_status,
    authorityDocumentStatus: row.authority_document_status,
    availabilityStatus: row.availability_status,
    mediaStatus: row.media_status,
    inspectionStatus: row.inspection_status,
    overallStatus: row.overall_status,
    reviewNotes: row.review_notes || undefined,
    reviewedAt: row.reviewed_at || undefined,
    lastVerifiedAt: row.last_verified_at || undefined,
    trustDisclaimer: row.trust_disclaimer || undefined,
  };
}

function verificationToRow(verification: PropertyVerification) {
  return {
    property_id: verification.propertyId,
    verification_id: verification.verificationId,
    reviewer_id: verification.reviewerId || null,
    owner_identity_status: verification.ownerIdentityStatus,
    location_status: verification.locationStatus,
    authority_document_status: verification.authorityDocumentStatus,
    availability_status: verification.availabilityStatus,
    media_status: verification.mediaStatus,
    inspection_status: verification.inspectionStatus,
    overall_status: verification.overallStatus,
    review_notes: verification.reviewNotes || null,
    reviewed_at: verification.reviewedAt || null,
    last_verified_at: verification.lastVerifiedAt || null,
    trust_disclaimer: verification.trustDisclaimer || null,
    updated_at: new Date().toISOString(),
  };
}

export class VerificationRepository {
  async findByPropertyId(propertyId: string): Promise<PropertyVerification | null> {
    const client = verificationClient();
    if (client) {
      const { data, error } = await client
        .from('property_verifications')
        .select('*')
        .eq('property_id', propertyId)
        .maybeSingle();
      if (error) throw new Error(`Could not load property verification: ${error.message}`);
      return data ? rowToVerification(data) : null;
    }

    const db = getDb();
    const prop = db.properties.find((p) => p.id === propertyId);
    return prop?.verification || null;
  }

  async upsert(verification: PropertyVerification): Promise<PropertyVerification> {
    const client = verificationClient();
    if (client) {
      const { error } = await client
        .from('property_verifications')
        .upsert(verificationToRow(verification), { onConflict: 'property_id' });
      if (error) throw new Error(`Could not save property verification: ${error.message}`);

      // Passing checklist data is only a recommendation. The final approval
      // service owns the publication transition after all other gates pass.
      const nextListingStatus =
        verification.overallStatus === 'FAILED'
          ? 'REJECTED'
          : verification.overallStatus === 'CHANGES_REQUIRED'
          ? 'CHANGES_REQUIRED'
          : verification.overallStatus === 'IN_REVIEW'
          ? 'UNDER_REVIEW'
          : null;

      if (nextListingStatus) {
        const { error: statusError } = await client
          .from('properties')
          .update({ listing_status: nextListingStatus, updated_at: new Date().toISOString() })
          .eq('id', verification.propertyId);
        if (statusError) throw new Error(`Could not sync property status: ${statusError.message}`);
      }

      return verification;
    }

    const db = getDb();
    const propIdx = db.properties.findIndex((p) => p.id === verification.propertyId);

    if (propIdx !== -1) {
      db.properties[propIdx].verification = verification;
      // Passing checklist data is only a recommendation. The final approval
      // service owns the publication transition after all other gates pass.
      if (verification.overallStatus === 'FAILED') {
        db.properties[propIdx].listingStatus = 'REJECTED';
      } else if (verification.overallStatus === 'CHANGES_REQUIRED') {
        db.properties[propIdx].listingStatus = 'CHANGES_REQUIRED';
      } else if (verification.overallStatus === 'IN_REVIEW') {
        db.properties[propIdx].listingStatus = 'UNDER_REVIEW';
      }

      db.properties[propIdx].updatedAt = new Date().toISOString();
      saveDb(db);
    }

    return verification;
  }

  async listPending(): Promise<{ propertyId: string; title: string; verification?: PropertyVerification }[]> {
    const client = verificationClient();
    if (client) {
      const { data: rows, error } = await client
        .from('properties')
        .select('id, title')
        .in('listing_status', ['SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUIRED'])
        .order('updated_at', { ascending: false });
      if (error) throw new Error(`Could not load verification queue: ${error.message}`);
      if (!rows?.length) return [];

      const ids = rows.map((row) => row.id as string);
      const { data: verifications, error: verError } = await client
        .from('property_verifications')
        .select('*')
        .in('property_id', ids);
      if (verError) throw new Error(`Could not load verification records: ${verError.message}`);

      const verMap = new Map((verifications || []).map((row) => [row.property_id as string, rowToVerification(row)]));
      return rows.map((row) => ({
        propertyId: row.id as string,
        title: row.title as string,
        verification: verMap.get(row.id as string),
      }));
    }

    const db = getDb();
    return db.properties
      .filter(
        (p) =>
          p.listingStatus === 'SUBMITTED' ||
          p.listingStatus === 'UNDER_REVIEW' ||
          p.listingStatus === 'CHANGES_REQUIRED'
      )
      .map((p) => ({
        propertyId: p.id,
        title: p.title,
        verification: p.verification,
      }));
  }
}

export const verificationRepository = new VerificationRepository();
