export type PublicationDocument = { documentType: string; status: string };
export type PublicationMedia = { type: string; uploadStatus?: string; url?: string };
export type PublicationProperty = {
  listingStatus: string;
  publishedAt?: string;
  moderationStatus?: string;
  verification?: {
    overallStatus: string;
    ownerIdentityStatus: string;
    locationStatus: string;
    authorityDocumentStatus: string;
    availabilityStatus: string;
    mediaStatus: string;
    inspectionStatus: string;
  };
  documents?: PublicationDocument[];
  media?: PublicationMedia[];
};

export const AUTHORITY_DOCUMENT_TYPES = new Set([
  'DEED_OF_ASSIGNMENT', 'CERTIFICATE_OF_OCCUPANCY', 'GOVERNORS_CONSENT',
  'LETTER_OF_AUTHORITY', 'RECEIPT_OF_PURCHASE',
]);
const REQUIRED_CHECKS = [
  'ownerIdentityStatus', 'locationStatus', 'authorityDocumentStatus',
  'availabilityStatus', 'mediaStatus', 'inspectionStatus',
] as const;

const REQUIRED_CHECK_LABELS: Record<(typeof REQUIRED_CHECKS)[number], string> = {
  ownerIdentityStatus: 'Owner/Host Identity',
  locationStatus: 'Location & Cadaster',
  authorityDocumentStatus: 'Authority Documents',
  availabilityStatus: 'Availability & Vacancy',
  mediaStatus: 'Media Authenticity',
  inspectionStatus: 'Physical Inspection',
};

export function hasApprovedAuthorityDocument(property: Pick<PublicationProperty, 'documents'>): boolean {
  return Boolean(
    property.documents?.some(
      (document) => document.status === 'APPROVED' && AUTHORITY_DOCUMENT_TYPES.has(document.documentType)
    )
  );
}

export function hasCompletedPropertyImage(property: Pick<PublicationProperty, 'media'>): boolean {
  return Boolean(
    property.media?.some(
      (media) =>
        media.type === 'image'
        && media.uploadStatus === 'COMPLETED'
        && Boolean(media.url)
        && !media.url!.startsWith('blob:')
    )
  );
}

export function getMarketplacePublicationBlockers(property: PublicationProperty): string[] {
  const blockers: string[] = [];
  const verification = property.verification;

  if (property.moderationStatus !== 'APPROVED') {
    blockers.push('Content moderation must be approved.');
  }
  if (!hasApprovedAuthorityDocument(property)) {
    blockers.push('At least one authority/title document must be approved.');
  }
  if (!hasCompletedPropertyImage(property)) {
    blockers.push('At least one uploaded property photo is required.');
  }
  const incompleteChecks = REQUIRED_CHECKS.filter((check) => verification?.[check] !== 'PASSED');
  if (incompleteChecks.length > 0) {
    blockers.push(
      `Incomplete checklist items: ${incompleteChecks.map((check) => REQUIRED_CHECK_LABELS[check]).join(', ')}.`
    );
  }
  if (!['VERIFIED', 'ACTIVE', 'RESERVED', 'OCCUPIED'].includes(property.listingStatus) || verification?.overallStatus !== 'PASSED') {
    blockers.push('Final verification approval has not been completed.');
  }
  if (!property.publishedAt) {
    blockers.push('Listing publication timestamp is not set.');
  }

  return blockers;
}

export function isEligibleMarketplaceListing(property: PublicationProperty): boolean {
  const verification = property.verification;
  return ['VERIFIED', 'ACTIVE', 'RESERVED', 'OCCUPIED'].includes(property.listingStatus)
    && Boolean(property.publishedAt)
    && property.moderationStatus === 'APPROVED'
    && verification?.overallStatus === 'PASSED'
    && REQUIRED_CHECKS.every((check) => verification[check] === 'PASSED')
    && hasApprovedAuthorityDocument(property)
    && hasCompletedPropertyImage(property);
}
