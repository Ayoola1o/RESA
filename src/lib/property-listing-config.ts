import type {
  ApplicationType,
  DocumentType,
  ListingCategory,
  ListingType,
  Property,
  PropertyType,
} from '../types/prophunta';

export interface ListingTypeMeta {
  value: ListingType;
  label: string;
  shortLabel: string;
  badgeLabel: string;
  priceHeading: string;
  description: string;
  defaultPriceUnit: string;
  allowedPriceUnits: { value: string; label: string }[];
  hasCautionDeposit: boolean;
  isTenancyLike: boolean;
  applicationType: ApplicationType;
  applicationCtaLabel: string;
  applicationDialogTitle: string;
}

export interface ListingCategoryMeta {
  value: ListingCategory;
  label: string;
  shortLabel: string;
  description: string;
  defaultPropertyType: PropertyType;
  defaultIntendedUse: 'Residential' | 'Commercial' | 'Mixed';
  hasBedrooms: boolean;
  hasBathrooms: boolean;
  bathroomLabel: string;
  areaLabel: string;
  areaPlaceholder: string;
  titlePlaceholder: string;
  descriptionPlaceholder: string;
  compatibleListingTypes: ListingType[];
}

export interface PropertyTypeOption {
  value: PropertyType;
  label: string;
  category: ListingCategory;
  defaultBedrooms: number;
  defaultBathrooms: number;
}

export const PRICE_UNIT_LABELS: Record<string, string> = {
  '/year': '/year',
  '/month': '/month',
  '/week': '/week',
  '/night': '/night',
  '/sqm/year': '/sqm/year',
  '/plot': '/plot',
  '/sqm': '/sqm',
  total: '',
};

export const LISTING_TYPES: ListingTypeMeta[] = [
  {
    value: 'RENT',
    label: 'For Rent (Tenancy)',
    shortLabel: 'For Rent',
    badgeLabel: 'For Rent',
    priceHeading: 'Annual Rent',
    description: 'Residential or commercial space let on an annual or monthly tenancy.',
    defaultPriceUnit: '/year',
    allowedPriceUnits: [
      { value: '/year', label: 'Per Annum (/year)' },
      { value: '/month', label: 'Per Month (/month)' },
    ],
    hasCautionDeposit: true,
    isTenancyLike: true,
    applicationType: 'RENTAL',
    applicationCtaLabel: 'Apply for Tenancy',
    applicationDialogTitle: 'Rental Expression of Interest',
  },
  {
    value: 'SALE',
    label: 'For Sale (Outright)',
    shortLabel: 'For Sale',
    badgeLabel: 'For Sale',
    priceHeading: 'Purchase Price',
    description: 'Direct title acquisition for houses, apartments, land plots, or commercial assets.',
    defaultPriceUnit: 'total',
    allowedPriceUnits: [
      { value: 'total', label: 'Total Outright Price' },
      { value: '/plot', label: 'Per Plot (/plot)' },
      { value: '/sqm', label: 'Per Square Meter (/sqm)' },
    ],
    hasCautionDeposit: false,
    isTenancyLike: false,
    applicationType: 'SALE_OFFER',
    applicationCtaLabel: 'Submit Purchase Offer',
    applicationDialogTitle: 'Submit Formal Purchase Offer',
  },
  {
    value: 'LEASE',
    label: 'Commercial / Long Lease',
    shortLabel: 'For Lease',
    badgeLabel: 'For Lease',
    priceHeading: 'Lease Rate',
    description: 'Multi-year commercial, industrial, retail, or land lease agreement.',
    defaultPriceUnit: '/year',
    allowedPriceUnits: [
      { value: '/year', label: 'Per Annum (/year)' },
      { value: '/sqm/year', label: 'Per Sqm / Year (/sqm/year)' },
      { value: '/month', label: 'Per Month (/month)' },
      { value: 'total', label: 'Total Lease Term Package' },
    ],
    hasCautionDeposit: true,
    isTenancyLike: true,
    applicationType: 'LEASE_PROPOSAL',
    applicationCtaLabel: 'Submit Lease Proposal',
    applicationDialogTitle: 'Commercial / Long-Term Lease Proposal',
  },
  {
    value: 'SHORTLET',
    label: 'Short-Let (Serviced Stay)',
    shortLabel: 'Short-Let',
    badgeLabel: 'Short-Let',
    priceHeading: 'Short-Let Rate',
    description: 'Fully furnished serviced apartments, villas, or studios for daily or weekly stays.',
    defaultPriceUnit: '/night',
    allowedPriceUnits: [
      { value: '/night', label: 'Per Night (/night)' },
      { value: '/week', label: 'Per Week (/week)' },
      { value: '/month', label: 'Per Month (/month)' },
    ],
    hasCautionDeposit: true,
    isTenancyLike: true,
    applicationType: 'SHORTLET_BOOKING',
    applicationCtaLabel: 'Request Short-Let Stay',
    applicationDialogTitle: 'Short-Let Reservation Inquiry',
  },
  {
    value: 'JOINT_VENTURE',
    label: 'Joint Venture (JV)',
    shortLabel: 'Joint Venture',
    badgeLabel: 'Joint Venture',
    priceHeading: 'Land / JV Valuation',
    description: 'Landowner and developer partnership for residential or commercial development.',
    defaultPriceUnit: 'total',
    allowedPriceUnits: [
      { value: 'total', label: 'Total Land Valuation' },
      { value: '/plot', label: 'Valuation Per Plot (/plot)' },
      { value: '/sqm', label: 'Valuation Per Sqm (/sqm)' },
    ],
    hasCautionDeposit: false,
    isTenancyLike: false,
    applicationType: 'JV_PROPOSAL',
    applicationCtaLabel: 'Submit JV Proposal',
    applicationDialogTitle: 'Submit Joint Venture Development Proposal',
  },
];

export const LISTING_CATEGORIES: ListingCategoryMeta[] = [
  {
    value: 'RESIDENTIAL',
    label: 'Residential Housing',
    shortLabel: 'Residential',
    description: 'Apartments, duplexes, detached homes, terraces, condos, and studios.',
    defaultPropertyType: 'Apartment',
    defaultIntendedUse: 'Residential',
    hasBedrooms: true,
    hasBathrooms: true,
    bathroomLabel: 'Bathrooms',
    areaLabel: 'Floor Area (sqm)',
    areaPlaceholder: 'e.g. 280',
    titlePlaceholder: 'e.g. Verified 4-Bedroom Semi-Detached Duplex with BQ in Lekki Phase 1',
    descriptionPlaceholder:
      'Highlight power supply, water treatment, estate security, road access, finishing quality, and title documentation...',
    compatibleListingTypes: ['RENT', 'SALE', 'SHORTLET', 'LEASE'],
  },
  {
    value: 'COMMERCIAL',
    label: 'Commercial & Retail',
    shortLabel: 'Commercial',
    description: 'Office spaces, retail shops, malls, showrooms, plazas, and event centers.',
    defaultPropertyType: 'Office Space',
    defaultIntendedUse: 'Commercial',
    hasBedrooms: false,
    hasBathrooms: true,
    bathroomLabel: 'Restrooms / Washrooms',
    areaLabel: 'Lettable Floor Area (sqm)',
    areaPlaceholder: 'e.g. 450',
    titlePlaceholder: 'e.g. Grade-A 450sqm Open-Plan Office Suite with Dedicated Parking in Victoria Island',
    descriptionPlaceholder:
      'Highlight lettable floor plate, foot traffic, elevator access, 3-phase power/generator, fiber connectivity, and parking capacity...',
    compatibleListingTypes: ['LEASE', 'RENT', 'SALE'],
  },
  {
    value: 'INDUSTRIAL',
    label: 'Industrial & Warehouse',
    shortLabel: 'Industrial',
    description: 'Warehouses, logistics hubs, factories, cold rooms, and storage yards.',
    defaultPropertyType: 'Warehouse',
    defaultIntendedUse: 'Commercial',
    hasBedrooms: false,
    hasBathrooms: true,
    bathroomLabel: 'Staff Washrooms',
    areaLabel: 'Warehouse / Bay Area (sqm)',
    areaPlaceholder: 'e.g. 1800',
    titlePlaceholder: 'e.g. 1,800sqm High-Clearance Industrial Warehouse with 3 Loading Bays in Ikeja Industrial',
    descriptionPlaceholder:
      'Highlight clear eave height, trailer/articulated truck access, loading docks, floor slab load rating, 3-phase power capacity, and security...',
    compatibleListingTypes: ['LEASE', 'SALE', 'RENT'],
  },
  {
    value: 'LAND',
    label: 'Land & Plots',
    shortLabel: 'Land',
    description: 'Residential plots, commercial parcels, estate serviced land, and JV acreage.',
    defaultPropertyType: 'Land',
    defaultIntendedUse: 'Residential',
    hasBedrooms: false,
    hasBathrooms: false,
    bathroomLabel: 'Washrooms',
    areaLabel: 'Total Parcel Size (sqm)',
    areaPlaceholder: 'e.g. 600',
    titlePlaceholder: 'e.g. Dry 600sqm Residential Plot with Registered C of O in Ikoyi / Ibeju-Lekki',
    descriptionPlaceholder:
      'Highlight dry land topography, survey beacon status, title root (C of O / Governor’s Consent), road network, drainage, and allocation readiness...',
    compatibleListingTypes: ['SALE', 'JOINT_VENTURE', 'LEASE'],
  },
];

export const PROPERTY_TYPE_OPTIONS: PropertyTypeOption[] = [
  // Residential
  { value: 'Apartment', label: 'Apartment / Flat', category: 'RESIDENTIAL', defaultBedrooms: 3, defaultBathrooms: 3 },
  { value: 'Mini Flat', label: 'Mini Flat (1 Bedroom)', category: 'RESIDENTIAL', defaultBedrooms: 1, defaultBathrooms: 1 },
  { value: 'Self Apart', label: 'Self-Contained (Studio)', category: 'RESIDENTIAL', defaultBedrooms: 1, defaultBathrooms: 1 },
  { value: 'Single Room', label: 'Single Room', category: 'RESIDENTIAL', defaultBedrooms: 1, defaultBathrooms: 1 },
  { value: 'R&P Apart', label: 'Room & Parlour', category: 'RESIDENTIAL', defaultBedrooms: 1, defaultBathrooms: 1 },
  { value: 'House', label: 'Detached House', category: 'RESIDENTIAL', defaultBedrooms: 4, defaultBathrooms: 4 },
  { value: 'Bungalow', label: 'Bungalow', category: 'RESIDENTIAL', defaultBedrooms: 3, defaultBathrooms: 3 },
  { value: 'Duplex', label: 'Duplex', category: 'RESIDENTIAL', defaultBedrooms: 4, defaultBathrooms: 5 },
  { value: 'Semi-Detached Duplex', label: 'Semi-Detached Duplex', category: 'RESIDENTIAL', defaultBedrooms: 4, defaultBathrooms: 4 },
  { value: 'Fully Detached Duplex', label: 'Fully Detached Duplex', category: 'RESIDENTIAL', defaultBedrooms: 5, defaultBathrooms: 5 },
  { value: 'Terrace', label: 'Terrace Duplex', category: 'RESIDENTIAL', defaultBedrooms: 4, defaultBathrooms: 4 },
  { value: 'Maisonette', label: 'Maisonette', category: 'RESIDENTIAL', defaultBedrooms: 3, defaultBathrooms: 4 },
  { value: 'Condo', label: 'Penthouse / Condominium', category: 'RESIDENTIAL', defaultBedrooms: 3, defaultBathrooms: 3 },

  // Commercial
  { value: 'Office Space', label: 'Commercial Office Space', category: 'COMMERCIAL', defaultBedrooms: 0, defaultBathrooms: 2 },
  { value: 'Shop', label: 'Retail Shop / Mall Unit', category: 'COMMERCIAL', defaultBedrooms: 0, defaultBathrooms: 1 },
  { value: 'Commercial', label: 'Commercial Plaza / Building', category: 'COMMERCIAL', defaultBedrooms: 0, defaultBathrooms: 4 },
  { value: 'Event Center', label: 'Event Center / Hall', category: 'COMMERCIAL', defaultBedrooms: 0, defaultBathrooms: 4 },

  // Industrial
  { value: 'Warehouse', label: 'Industrial Warehouse / Factory', category: 'INDUSTRIAL', defaultBedrooms: 0, defaultBathrooms: 2 },

  // Land
  { value: 'Land', label: 'Bare Land / Serviced Plot', category: 'LAND', defaultBedrooms: 0, defaultBathrooms: 0 },
];

export const FEATURES_BY_CONTEXT: Record<ListingCategory | 'SHORTLET', string[]> = {
  RESIDENTIAL: [
    '24/7 Dedicated Power',
    'Water Treatment Plant',
    'Gated Estate Security',
    'CCTV Perimeter Monitoring',
    'Boys Quarters (BQ)',
    'Fitted Kitchen',
    'Solar Inverter Backup',
    'Adequate Parking (2+ cars)',
    'Private Swimming Pool',
    'High-Speed Fiber Optic',
    'Automated Smart Home',
    'Elevator / Lift',
  ],
  SHORTLET: [
    '24/7 Uninterrupted Power',
    'High-Speed Wi-Fi',
    'Daily Housekeeping',
    'Smart TV & Streaming',
    'Full Air Conditioning',
    'Fully Equipped Kitchen',
    'Gated Estate Security',
    '24/7 Concierge / Self Check-In',
    'Swimming Pool Access',
    'Fitness Gym Access',
    'Washing Machine / Laundry',
    'Secure On-Site Parking',
  ],
  COMMERCIAL: [
    'Dedicated Transformer / 3-Phase Power',
    'Industrial Standby Generator',
    'Dedicated Customer Parking',
    'High-Speed Fiber Readiness',
    'Elevator / Passenger Lift',
    'Fire Detection & Sprinklers',
    '24/7 Manned Security & CCTV',
    'High Foot-Traffic Frontage',
    'Central Air Conditioning',
    'Reception / Concierge Lobby',
    'Borehole & Water Treatment',
    'Wheelchair Accessible',
  ],
  INDUSTRIAL: [
    'Articulated Truck / Trailer Access',
    'Loading Bays & Docks',
    'High Clearance Ceiling (8m+)',
    '3-Phase Industrial Power',
    'Reinforced Industrial Floor Slab',
    '24/7 Perimeter Security & CCTV',
    'On-Site Administrative Office',
    'Fire Hydrant & Safety System',
    'Spacious Turning & Marshalling Yard',
    'Engineered Storm Drainage',
    'Dedicated Transformer',
    'Weighbridge / Gatehouse Control',
  ],
  LAND: [
    '100% Dry Land',
    'Registered Survey Beacons',
    'Paved / Tarred Road Access',
    'Perimeter Fence & Gatehouse',
    'Estate Electricity Grid',
    'Engineered Storm Drainage',
    'Gated Layout / Serviced Estate',
    'Corner Piece Advantage',
    'Immediate Physical Allocation',
    'Free from Government Acquisition',
    'Waterfront / Lagoon Proximity',
    'Cleared & Ready to Build',
  ],
};

export function isValidListingType(value?: string | null): value is ListingType {
  return Boolean(value && LISTING_TYPES.some((item) => item.value === value));
}

export function getListingTypeMeta(listingType?: string | null): ListingTypeMeta {
  const normalized = (listingType || 'RENT').toUpperCase();
  return LISTING_TYPES.find((item) => item.value === normalized) || LISTING_TYPES[0];
}

export function getCategoryForPropertyType(propertyType?: string | null): ListingCategory {
  if (!propertyType) return 'RESIDENTIAL';
  const match = PROPERTY_TYPE_OPTIONS.find(
    (opt) => opt.value.toLowerCase() === propertyType.toLowerCase()
  );
  if (match) return match.category;
  const lower = propertyType.toLowerCase();
  if (lower.includes('land') || lower.includes('plot')) return 'LAND';
  if (lower.includes('warehouse') || lower.includes('factory') || lower.includes('industrial')) return 'INDUSTRIAL';
  if (lower.includes('office') || lower.includes('shop') || lower.includes('commercial') || lower.includes('event')) {
    return 'COMMERCIAL';
  }
  return 'RESIDENTIAL';
}

export function getPropertyCategory(property: Pick<Property, 'listingCategory' | 'propertyType'>): ListingCategory {
  if (property.listingCategory && LISTING_CATEGORIES.some((c) => c.value === property.listingCategory)) {
    return property.listingCategory;
  }
  return getCategoryForPropertyType(property.propertyType);
}

export function getCategoryMeta(category?: ListingCategory | null): ListingCategoryMeta {
  return LISTING_CATEGORIES.find((c) => c.value === category) || LISTING_CATEGORIES[0];
}

export function getPropertyTypesForCategory(category: ListingCategory): PropertyTypeOption[] {
  return PROPERTY_TYPE_OPTIONS.filter((opt) => opt.category === category);
}

export function getPropertyTypeOption(propertyType?: string | null): PropertyTypeOption | undefined {
  if (!propertyType) return undefined;
  return PROPERTY_TYPE_OPTIONS.find((opt) => opt.value.toLowerCase() === propertyType.toLowerCase());
}

export function getFeaturesForListing(listingType: ListingType, category: ListingCategory): string[] {
  if (listingType === 'SHORTLET' && category === 'RESIDENTIAL') {
    return FEATURES_BY_CONTEXT.SHORTLET;
  }
  return FEATURES_BY_CONTEXT[category] || FEATURES_BY_CONTEXT.RESIDENTIAL;
}

export interface PricingFieldLabels {
  basePriceLabel: string;
  basePricePlaceholder: string;
  agreementFeeLabel: string;
  agreementFeePlaceholder: string;
  showCautionFee: boolean;
  cautionFeeLabel: string;
  cautionFeePlaceholder: string;
  serviceChargeLabel: string;
  serviceChargePlaceholder: string;
  otherChargesLabel: string;
  otherChargesPlaceholder: string;
  totalOutlayLabel: string;
}

export function getPricingLabels(listingType: ListingType, category: ListingCategory): PricingFieldLabels {
  if (listingType === 'SHORTLET') {
    return {
      basePriceLabel: 'Short-Let Rate (₦)',
      basePricePlaceholder: 'e.g. 120000',
      agreementFeeLabel: 'Booking / Cleaning Documentation Fee (₦)',
      agreementFeePlaceholder: 'e.g. 25000 (one-time cleaning/admin)',
      showCautionFee: true,
      cautionFeeLabel: 'Refundable Caution / Damage Deposit (₦)',
      cautionFeePlaceholder: 'e.g. 50000 (refunded at check-out)',
      serviceChargeLabel: 'Utility / Service Fee (₦)',
      serviceChargePlaceholder: 'e.g. 0 (if all-inclusive)',
      otherChargesLabel: 'Other Surcharges (₦)',
      otherChargesPlaceholder: 'e.g. 0',
      totalOutlayLabel: 'Total Initial Booking Outlay',
    };
  }

  if (listingType === 'SALE') {
    return {
      basePriceLabel: category === 'LAND' ? 'Land Sale Price (₦)' : 'Outright Purchase Price (₦)',
      basePricePlaceholder: category === 'LAND' ? 'e.g. 45000000' : 'e.g. 180000000',
      agreementFeeLabel: 'Legal & Deed of Assignment Fee (₦)',
      agreementFeePlaceholder: 'e.g. 5% statutory legal documentation',
      showCautionFee: false,
      cautionFeeLabel: 'Caution Deposit (₦)',
      cautionFeePlaceholder: '0',
      serviceChargeLabel:
        category === 'LAND' ? 'Estate Infrastructure / Service Levy (₦)' : 'Annual Facility Service Charge (₦)',
      serviceChargePlaceholder:
        category === 'LAND' ? 'e.g. 2500000 (infrastructure development)' : 'e.g. 1500000 (estate dues)',
      otherChargesLabel: 'Registered Survey / Perfection / Other Charges (₦)',
      otherChargesPlaceholder: 'e.g. 1500000 (Survey plan & registration)',
      totalOutlayLabel: 'Total Estimated Acquisition Outlay',
    };
  }

  if (listingType === 'JOINT_VENTURE') {
    return {
      basePriceLabel: 'Land / Asset JV Valuation (₦)',
      basePricePlaceholder: 'e.g. 500000000',
      agreementFeeLabel: 'JV Legal Structuring Fee (₦)',
      agreementFeePlaceholder: 'e.g. 10000000',
      showCautionFee: false,
      cautionFeeLabel: 'Caution Deposit (₦)',
      cautionFeePlaceholder: '0',
      serviceChargeLabel: 'Premium / Facilitators Levy (₦)',
      serviceChargePlaceholder: 'e.g. 0 (if zero-premium JV)',
      otherChargesLabel: 'Survey / Title Verification Charges (₦)',
      otherChargesPlaceholder: 'e.g. 2000000',
      totalOutlayLabel: 'Total Declared Valuation & Fees',
    };
  }

  if (listingType === 'LEASE') {
    return {
      basePriceLabel: 'Commercial / Annual Lease Rate (₦)',
      basePricePlaceholder: 'e.g. 35000000',
      agreementFeeLabel: 'Lease Legal & Documentation Fee (₦)',
      agreementFeePlaceholder: 'e.g. 3500000',
      showCautionFee: true,
      cautionFeeLabel: 'Refundable Security / Fit-Out Deposit (₦)',
      cautionFeePlaceholder: 'e.g. 2500000',
      serviceChargeLabel: 'Annual Common Area / Facility Charge (₦)',
      serviceChargePlaceholder: 'e.g. 5000000 (power, security, elevators)',
      otherChargesLabel: 'Stamp Duty & Statutory Levies (₦)',
      otherChargesPlaceholder: 'e.g. 500000',
      totalOutlayLabel: 'Total Initial Lease Outlay',
    };
  }

  // Default: RENT
  return {
    basePriceLabel: 'Base Rent (₦)',
    basePricePlaceholder: 'e.g. 15000000',
    agreementFeeLabel: 'Legal & Tenancy Agreement Fee (₦)',
    agreementFeePlaceholder: 'e.g. 1500000 (standard 10%)',
    showCautionFee: true,
    cautionFeeLabel: 'Refundable Caution Deposit (₦)',
    cautionFeePlaceholder: 'e.g. 1000000',
    serviceChargeLabel: 'Annual Service Charge (₦)',
    serviceChargePlaceholder: 'e.g. 2500000 (power, water, security)',
    otherChargesLabel: 'Other Surcharges (₦)',
    otherChargesPlaceholder: 'e.g. 250000',
    totalOutlayLabel: 'Total Initial Outlay for Seeker',
  };
}

export function getRecommendedDocuments(
  listingType: ListingType,
  category: ListingCategory
): { types: DocumentType[]; guidance: string } {
  if (category === 'LAND' || listingType === 'JOINT_VENTURE') {
    return {
      types: ['SURVEY_PLAN', 'CERTIFICATE_OF_OCCUPANCY', 'GOVERNORS_CONSENT', 'DEED_OF_ASSIGNMENT'],
      guidance:
        'For Land & Joint Venture listings, attach a Registered Survey Plan alongside root of title (C of O, Governor’s Consent, or Deed of Assignment) so cadastral officers can verify parcel beacons.',
    };
  }
  if (listingType === 'SALE') {
    return {
      types: ['GOVERNORS_CONSENT', 'CERTIFICATE_OF_OCCUPANCY', 'DEED_OF_ASSIGNMENT', 'SURVEY_PLAN', 'RECEIPT_OF_PURCHASE'],
      guidance:
        'For Outright Sales, upload verifiable title proof (Governor’s Consent, C of O, or Registered Deed of Assignment) and Survey Plan.',
    };
  }
  if (listingType === 'SHORTLET') {
    return {
      types: ['LETTER_OF_AUTHORITY', 'DEED_OF_ASSIGNMENT', 'UTILITY_BILL', 'NATIONAL_ID'],
      guidance:
        'For Short-Let listings, attach proof of ownership or short-let management authority letter plus a recent estate/utility bill.',
    };
  }
  if (category === 'COMMERCIAL' || category === 'INDUSTRIAL' || listingType === 'LEASE') {
    return {
      types: ['CERTIFICATE_OF_OCCUPANCY', 'DEED_OF_ASSIGNMENT', 'LETTER_OF_AUTHORITY', 'UTILITY_BILL'],
      guidance:
        'For Commercial & Industrial leases, attach commercial title/ownership proof or a signed Mandate / Letter of Authority to Lease.',
    };
  }
  return {
    types: ['DEED_OF_ASSIGNMENT', 'CERTIFICATE_OF_OCCUPANCY', 'LETTER_OF_AUTHORITY', 'UTILITY_BILL'],
    guidance:
      'For Rental listings, attach proof of ownership (Deed / C of O / Receipt) or a signed Landlord Letter of Authority.',
  };
}

export function getApplicationTypeLabel(type?: ApplicationType | string): string {
  switch (type) {
    case 'RENTAL':
      return 'Rental Tenancy';
    case 'SALE_OFFER':
      return 'Purchase Offer';
    case 'LEASE_PROPOSAL':
      return 'Lease Proposal';
    case 'SHORTLET_BOOKING':
      return 'Short-Let Booking';
    case 'JV_PROPOSAL':
      return 'JV Proposal';
    default:
      return 'Application';
  }
}

export interface SpecBadgeItem {
  key: string;
  label: string;
  sublabel: string;
}

/**
 * Produces category-accurate specification pills/items for cards, detail views, and review screens
 * so non-apartment listings (Land, Warehouses, Offices, Shops, Short-Lets) never display awkward "0 Beds • 0 Baths".
 */
export function getPropertySpecItems(property: Partial<Property>): SpecBadgeItem[] {
  const category = getPropertyCategory({
    listingCategory: property.listingCategory,
    propertyType: (property.propertyType || 'Apartment') as PropertyType,
  });

  const items: SpecBadgeItem[] = [];

  if (category === 'LAND') {
    if (property.plotCount && property.plotCount > 0) {
      items.push({
        key: 'plots',
        label: `${property.plotCount} ${property.plotCount === 1 ? 'Plot' : 'Plots'}`,
        sublabel: 'Parcel Count',
      });
    }
    if (property.sqft && property.sqft > 0) {
      items.push({
        key: 'area',
        label: `${property.sqft.toLocaleString()} sqm`,
        sublabel: 'Land Area',
      });
    }
    if (property.topography) {
      items.push({
        key: 'topography',
        label: property.topography,
        sublabel: 'Topography',
      });
    }
    if (property.fencingStatus) {
      items.push({
        key: 'fencing',
        label: property.fencingStatus,
        sublabel: 'Site Status',
      });
    }
    if (property.jvSharingRatio && property.listingType === 'JOINT_VENTURE') {
      items.push({
        key: 'jv',
        label: property.jvSharingRatio,
        sublabel: 'JV Ratio',
      });
    }
    if (items.length === 0) {
      items.push({
        key: 'type',
        label: property.intendedUse ? `${property.intendedUse} Land` : 'Titled Land',
        sublabel: 'Classification',
      });
    }
    return items.slice(0, 4);
  }

  if (category === 'INDUSTRIAL') {
    if (property.sqft && property.sqft > 0) {
      items.push({
        key: 'area',
        label: `${property.sqft.toLocaleString()} sqm`,
        sublabel: 'Warehouse Area',
      });
    }
    if (property.loadingBays && property.loadingBays > 0) {
      items.push({
        key: 'bays',
        label: `${property.loadingBays} ${property.loadingBays === 1 ? 'Bay' : 'Bays'}`,
        sublabel: 'Loading Docks',
      });
    }
    if (property.ceilingHeightMeters && property.ceilingHeightMeters > 0) {
      items.push({
        key: 'height',
        label: `${property.ceilingHeightMeters}m Height`,
        sublabel: 'Clearance',
      });
    }
    if (property.powerCapacityKva && property.powerCapacityKva > 0) {
      items.push({
        key: 'power',
        label: `${property.powerCapacityKva} kVA`,
        sublabel: 'Power Capacity',
      });
    } else if (property.parkingSpaces && property.parkingSpaces > 0) {
      items.push({
        key: 'parking',
        label: `${property.parkingSpaces} Spaces`,
        sublabel: 'Truck / Car Bays',
      });
    }
    if (items.length === 0) {
      items.push({
        key: 'type',
        label: property.propertyType || 'Warehouse',
        sublabel: 'Industrial Facility',
      });
    }
    return items.slice(0, 4);
  }

  if (category === 'COMMERCIAL') {
    if (property.sqft && property.sqft > 0) {
      items.push({
        key: 'area',
        label: `${property.sqft.toLocaleString()} sqm`,
        sublabel: 'Lettable Area',
      });
    }
    if (property.bathrooms && property.bathrooms > 0) {
      items.push({
        key: 'restrooms',
        label: `${property.bathrooms} ${property.bathrooms === 1 ? 'Restroom' : 'Restrooms'}`,
        sublabel: 'Washrooms',
      });
    }
    if (property.parkingSpaces && property.parkingSpaces > 0) {
      items.push({
        key: 'parking',
        label: `${property.parkingSpaces} Parking`,
        sublabel: 'Car Spaces',
      });
    }
    if (property.furnishingStatus) {
      items.push({
        key: 'fitout',
        label: property.furnishingStatus,
        sublabel: 'Fit-Out',
      });
    } else if (property.floorLevel) {
      items.push({
        key: 'floor',
        label: property.floorLevel,
        sublabel: 'Floor Level',
      });
    }
    if (items.length === 0) {
      items.push({
        key: 'type',
        label: property.propertyType || 'Commercial',
        sublabel: 'Commercial Space',
      });
    }
    return items.slice(0, 4);
  }

  // RESIDENTIAL (including SHORTLET)
  if (property.bedrooms !== undefined) {
    items.push({
      key: 'beds',
      label: property.bedrooms === 0 ? 'Studio' : `${property.bedrooms} ${property.bedrooms === 1 ? 'Bed' : 'Beds'}`,
      sublabel: 'Bedrooms',
    });
  }
  if (property.bathrooms !== undefined && property.bathrooms > 0) {
    items.push({
      key: 'baths',
      label: `${property.bathrooms} ${property.bathrooms === 1 ? 'Bath' : 'Baths'}`,
      sublabel: 'Bathrooms',
    });
  }
  if (property.listingType === 'SHORTLET' && property.maxGuests && property.maxGuests > 0) {
    items.push({
      key: 'guests',
      label: `Up to ${property.maxGuests} Guests`,
      sublabel: 'Occupancy',
    });
  } else if (property.sqft && property.sqft > 0) {
    items.push({
      key: 'area',
      label: `${property.sqft.toLocaleString()} sqm`,
      sublabel: 'Floor Area',
    });
  }
  if (property.furnishingStatus) {
    items.push({
      key: 'furnishing',
      label: property.furnishingStatus,
      sublabel: 'Furnishing',
    });
  } else if (property.propertyType) {
    items.push({
      key: 'type',
      label: property.propertyType,
      sublabel: 'Building Type',
    });
  }
  return items.slice(0, 4);
}

export function formatPropertySpecsSummary(property: Partial<Property>): string {
  return getPropertySpecItems(property)
    .map((item) => item.label)
    .join(' • ');
}
