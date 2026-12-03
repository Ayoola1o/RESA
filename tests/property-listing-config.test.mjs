import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getCategoryForPropertyType,
  getListingTypeMeta,
  getPricingLabels,
  getPropertySpecItems,
  formatPropertySpecsSummary,
  getApplicationTypeLabel,
} from '../src/lib/property-listing-config.ts';

test('property types map to categories', () => {
  assert.equal(getCategoryForPropertyType('Land'), 'LAND');
  assert.equal(getCategoryForPropertyType('Warehouse'), 'INDUSTRIAL');
  assert.equal(getCategoryForPropertyType('Office Space'), 'COMMERCIAL');
  assert.equal(getCategoryForPropertyType('Apartment'), 'RESIDENTIAL');
});

test('listing types map to application types', () => {
  assert.equal(getListingTypeMeta('LEASE').applicationType, 'LEASE_PROPOSAL');
  assert.equal(getListingTypeMeta('SHORTLET').applicationType, 'SHORTLET_BOOKING');
  assert.equal(getListingTypeMeta('JOINT_VENTURE').applicationType, 'JV_PROPOSAL');
  assert.equal(getListingTypeMeta('SALE').applicationType, 'SALE_OFFER');
});

test('caution fee only shown where applicable', () => {
  assert.equal(getPricingLabels('SALE', 'RESIDENTIAL').showCautionFee, false);
  assert.equal(getPricingLabels('JOINT_VENTURE', 'LAND').showCautionFee, false);
  assert.equal(getPricingLabels('RENT', 'RESIDENTIAL').showCautionFee, true);
  assert.equal(getPricingLabels('LEASE', 'COMMERCIAL').showCautionFee, true);
});

test('non-residential specs never show 0 beds', () => {
  for (const propertyType of ['Land', 'Warehouse', 'Shop']) {
    const summary = formatPropertySpecsSummary({ propertyType, bedrooms: 0, bathrooms: 0, sqft: 500 });
    assert.ok(!/0 Bed/i.test(summary), summary);
  }
  const items = getPropertySpecItems({ propertyType: 'Apartment', bedrooms: 3, bathrooms: 2, sqft: 100 });
  assert.ok(items.some((i) => /3/.test(i.label)));
});

test('application type label', () => {
  assert.ok(getApplicationTypeLabel('JV_PROPOSAL').length > 0);
});
