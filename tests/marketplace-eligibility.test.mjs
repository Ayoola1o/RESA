import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getMarketplacePublicationBlockers,
  hasApprovedAuthorityDocument,
  hasCompletedPropertyImage,
  isEligibleMarketplaceListing,
} from '../src/lib/property-publication-eligibility.ts';

const approvedProperty = () => ({
  listingStatus: 'VERIFIED',
  publishedAt: '2026-11-13T10:00:00.000Z',
  moderationStatus: 'APPROVED',
  verification: {
    overallStatus: 'PASSED', ownerIdentityStatus: 'PASSED', locationStatus: 'PASSED',
    authorityDocumentStatus: 'PASSED', availabilityStatus: 'PASSED', mediaStatus: 'PASSED', inspectionStatus: 'PASSED',
  },
  documents: [{ documentType: 'DEED_OF_ASSIGNMENT', status: 'APPROVED' }],
  media: [{ type: 'image', uploadStatus: 'COMPLETED', url: 'https://cdn.example/property.jpg' }],
});

test('eligible listings require final approval, moderation, all checks, an approved title document, and a real image', () => {
  assert.equal(isEligibleMarketplaceListing(approvedProperty()), true);
  for (const status of ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUIRED', 'REJECTED', 'SUSPENDED', 'SOLD']) {
    assert.equal(isEligibleMarketplaceListing({ ...approvedProperty(), listingStatus: status }), false, status);
  }
  assert.equal(isEligibleMarketplaceListing({ ...approvedProperty(), publishedAt: undefined }), false);
  assert.equal(isEligibleMarketplaceListing({ ...approvedProperty(), moderationStatus: 'PENDING' }), false);
  assert.equal(isEligibleMarketplaceListing({ ...approvedProperty(), documents: [{ documentType: 'SURVEY_PLAN', status: 'APPROVED' }] }), false);
  assert.equal(isEligibleMarketplaceListing({ ...approvedProperty(), media: [{ type: 'video', uploadStatus: 'COMPLETED', url: 'video.mp4' }] }), false);
  assert.equal(isEligibleMarketplaceListing({ ...approvedProperty(), media: [{ type: 'image', uploadStatus: 'COMPLETED', url: 'blob:https://example.com/1234' }] }), false);
  assert.equal(isEligibleMarketplaceListing({ ...approvedProperty(), verification: { ...approvedProperty().verification, inspectionStatus: 'PENDING' } }), false);
});

test('publication helpers report blockers accurately and clear them once all gates pass', () => {
  assert.equal(hasApprovedAuthorityDocument(approvedProperty()), true);
  assert.equal(hasCompletedPropertyImage(approvedProperty()), true);
  assert.deepEqual(getMarketplacePublicationBlockers(approvedProperty()), []);

  const submittedDraft = {
    listingStatus: 'SUBMITTED',
    moderationStatus: 'PENDING',
    verification: {
      overallStatus: 'PENDING', ownerIdentityStatus: 'PENDING', locationStatus: 'PENDING',
      authorityDocumentStatus: 'PENDING', availabilityStatus: 'PENDING', mediaStatus: 'PENDING', inspectionStatus: 'PENDING',
    },
    documents: [{ documentType: 'GOVERNORS_CONSENT', status: 'PENDING' }],
    media: [{ type: 'image', uploadStatus: 'COMPLETED', url: 'blob:http://localhost/preview' }],
  };

  const blockers = getMarketplacePublicationBlockers(submittedDraft);
  assert.ok(blockers.some((b) => b.includes('moderation')));
  assert.ok(blockers.some((b) => b.includes('authority/title document')));
  assert.ok(blockers.some((b) => b.includes('property photo')));
  assert.ok(blockers.some((b) => b.includes('Incomplete checklist items')));
  assert.ok(blockers.some((b) => b.includes('Final verification approval')));
});
