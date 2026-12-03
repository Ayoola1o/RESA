'use client';

import { getValidCoordinates } from '@/lib/maps/property-coordinates';
import {
  formatPropertySpecsSummary,
  getCategoryForPropertyType,
  getCategoryMeta,
  getFeaturesForListing,
  getListingTypeMeta,
  getPricingLabels,
  getPropertyTypeOption,
  getPropertyTypesForCategory,
  getRecommendedDocuments,
  LISTING_CATEGORIES,
  LISTING_TYPES,
} from '@/lib/property-listing-config';
import { formatCurrency } from '@/lib/utils';

import Link from 'next/link';
import { useState, useTransition, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import {
  ChevronLeft,
  ChevronRight,
  FileUp,
  Loader2,
  Sparkles,
  ShieldCheck,
  Building2,
  FileText,
  Save,
  Send,
  Image as ImageIcon,
  Video,
  Trash2,
  ArrowUp,
  ArrowDown,
  Star,
  UploadCloud,
  Plus,
  MapPin,
  Banknote,
  ClipboardCheck,
  Lock,
  Home,
  Store,
  Warehouse,
  LandPlot,
  Check,
} from 'lucide-react';
import { getGeneratedDescription } from '@/app/actions';
import { useUserRole } from '@/context/UserRoleContext';
import { useToast } from '@/hooks/use-toast';
import {
  createPropertyDraftAction,
  getAgentRelationshipsAction,
  updatePropertyDraftAction,
  getPropertyDraftAction,
  submitPropertyAction,
  addPropertyDocumentAction,
  uploadPropertyDocumentAction,
  deletePropertyDocumentAction,
  uploadPropertyMediaAction,
  addPropertyMediaRecordAction,
} from '@/server/actions/prophunta-actions';
import {
  PropertyType,
  ListingType,
  ListingCategory,
  DocumentType,
  MediaType,
  Property,
} from '@/types/prophunta';

export interface MediaFormItem {
  id: string;
  url: string;
  type: MediaType;
  caption: string;
  isPrimary: boolean;
  order: number;
  uploadStatus: 'COMPLETED' | 'UPLOADING' | 'FAILED';
  file?: File;
  fileName?: string;
  persisted?: boolean;
}

export interface DocumentFormItem {
  id: string;
  type: DocumentType;
  fileName: string;
  file?: File;
  sizeBytes?: number;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CHANGES_REQUIRED';
  persisted?: boolean;
}

const WIZARD_STEPS = [
  { id: 1, title: 'Listing Type & Info', icon: Building2, subtitle: 'Category, purpose & headline' },
  { id: 2, title: 'Location', icon: MapPin, subtitle: 'Cadastral & geographic coords' },
  { id: 3, title: 'Pricing & Terms', icon: Banknote, subtitle: 'Transparent breakdown' },
  { id: 4, title: 'Specifications', icon: Sparkles, subtitle: 'Category-specific details' },
  { id: 5, title: 'Media Walkthroughs', icon: ImageIcon, subtitle: 'Photos & video tours' },
  { id: 6, title: 'Confidential Documents', icon: FileText, subtitle: 'Title & authority proof' },
  { id: 7, title: 'Review & Checklist', icon: ClipboardCheck, subtitle: 'Compliance preview' },
  { id: 8, title: 'Submission', icon: Send, subtitle: 'Queue for verification audit' },
];

const CATEGORY_ICONS: Record<ListingCategory, typeof Home> = {
  RESIDENTIAL: Home,
  COMMERCIAL: Store,
  INDUSTRIAL: Warehouse,
  LAND: LandPlot,
};

const DOCUMENT_CATEGORIES: { type: DocumentType; label: string; desc: string }[] = [
  { type: 'GOVERNORS_CONSENT', label: "Governor's Consent", desc: 'Highest state title approval in Nigeria' },
  { type: 'CERTIFICATE_OF_OCCUPANCY', label: 'Certificate of Occupancy (C of O)', desc: 'Official 99-year state land title' },
  { type: 'DEED_OF_ASSIGNMENT', label: 'Deed of Assignment', desc: 'Transfer of ownership agreement' },
  { type: 'SURVEY_PLAN', label: 'Registered Survey Plan', desc: 'Cadastral beacons and boundary demarcation' },
  { type: 'LETTER_OF_AUTHORITY', label: 'Letter of Authority to Sell/Lease', desc: 'Mandate letter if acting as authorized agent' },
  { type: 'RECEIPT_OF_PURCHASE', label: 'Receipt of Purchase / Deed of Gift', desc: 'Proof of commercial consideration' },
  { type: 'UTILITY_BILL', label: 'Estate / Utility Bill', desc: 'Recent proof of occupation / ownership' },
  { type: 'NATIONAL_ID', label: 'Government-Issued ID of Owner', desc: 'NIN / International Passport / Drivers License' },
  { type: 'OTHER', label: 'Other Verification Evidence', desc: 'Building approvals, soil test, excision/gazette, or tax receipts' },
];

const NIGERIAN_STATES = [
  { value: 'Lagos', label: 'Lagos State' },
  { value: 'Abuja', label: 'Abuja (FCT)' },
  { value: 'Ogun', label: 'Ogun State' },
  { value: 'Rivers', label: 'Rivers State' },
  { value: 'Oyo', label: 'Oyo State' },
  { value: 'Enugu', label: 'Enugu State' },
  { value: 'Delta', label: 'Delta State' },
  { value: 'Edo', label: 'Edo State' },
  { value: 'Anambra', label: 'Anambra State' },
  { value: 'Kano', label: 'Kano State' },
  { value: 'Kaduna', label: 'Kaduna State' },
  { value: 'Akwa Ibom', label: 'Akwa Ibom State' },
];

function AddPropertyWizard() {
  const { currentUser } = useUserRole();
  const [mandates, setMandates] = useState<{ ownerId: string; ownerName: string }[]>([]);
  const [mandatesFailed, setMandatesFailed] = useState(false);
  const [principal, setPrincipal] = useState('self');

  useEffect(() => {
    if (currentUser?.role !== 'AGENT') return;
    let active = true;
    getAgentRelationshipsAction()
      .then((records) => {
        if (active) {
          setMandates(
            records.filter(
              (record) =>
                record.status === 'ACTIVE' &&
                !record.propertyIds?.length &&
                (!record.expiresAt || Date.parse(record.expiresAt) > Date.now())
            )
          );
        }
      })
      .catch(() => {
        if (active) setMandatesFailed(true);
      });
    return () => {
      active = false;
    };
  }, [currentUser?.id, currentUser?.role]);

  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const editDraftId = searchParams.get('draftId') || searchParams.get('id');

  const [currentStep, setCurrentStep] = useState(1);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(editDraftId || null);
  const [isPending, startTransition] = useTransition();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingDraft, setIsLoadingDraft] = useState(!!editDraftId);

  // Step 1: Listing Category, Listing Type & Basic Information
  const [listingCategory, setListingCategory] = useState<ListingCategory>('RESIDENTIAL');
  const [propertyType, setPropertyType] = useState<PropertyType>('Apartment');
  const [listingType, setListingType] = useState<ListingType>('RENT');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // Step 2: Location
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('');
  const [city, setCity] = useState('Lagos');
  const [state, setState] = useState('Lagos');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const hasCoordinateInput = Boolean(latitude.trim() || longitude.trim());
  const pinCoordinates = getValidCoordinates({
    latitude: latitude.trim() ? Number(latitude) : undefined,
    longitude: longitude.trim() ? Number(longitude) : undefined,
  });
  const pinReadiness = (
    <p role="status" aria-live="polite" className={`text-sm ${pinCoordinates ? 'text-emerald-700' : 'text-amber-800'}`}>
      {pinCoordinates
        ? 'Map pin ready. This listing can appear on the map after publication.'
        : hasCoordinateInput
        ? 'Map pin needs attention. Enter both latitude (−90 to 90) and longitude (−180 to 180).'
        : 'Map pin missing. Add the property coordinates to show it on the map after publication.'}
    </p>
  );

  // Step 3: Pricing, Terms & Charges
  const [price, setPrice] = useState('');
  const [priceUnit, setPriceUnit] = useState('/year');
  const [agreementFee, setAgreementFee] = useState('');
  const [cautionFee, setCautionFee] = useState('');
  const [serviceCharge, setServiceCharge] = useState('');
  const [otherCharges, setOtherCharges] = useState('');
  const [leaseTermYears, setLeaseTermYears] = useState('');
  const [jvSharingRatio, setJvSharingRatio] = useState('');

  // Step 4: Category-Aware Property Specifications
  const [bedrooms, setBedrooms] = useState('3');
  const [bathrooms, setBathrooms] = useState('3');
  const [sqft, setSqft] = useState('');
  const [intendedUse, setIntendedUse] = useState<'Residential' | 'Commercial' | 'Mixed'>('Residential');
  const [furnishingStatus, setFurnishingStatus] = useState<NonNullable<Property['furnishingStatus']> | ''>('');
  const [parkingSpaces, setParkingSpaces] = useState('');
  const [floorLevel, setFloorLevel] = useState('');
  const [plotCount, setPlotCount] = useState('');
  const [topography, setTopography] = useState<NonNullable<Property['topography']> | ''>('Dry Land');
  const [fencingStatus, setFencingStatus] = useState<NonNullable<Property['fencingStatus']> | ''>('Beaconed Only');
  const [loadingBays, setLoadingBays] = useState('');
  const [ceilingHeightMeters, setCeilingHeightMeters] = useState('');
  const [powerCapacityKva, setPowerCapacityKva] = useState('');
  const [maxGuests, setMaxGuests] = useState('');
  const [minStayNights, setMinStayNights] = useState('');
  const [customFeatureInput, setCustomFeatureInput] = useState('');
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([
    '24/7 Dedicated Power',
    'Gated Estate Security',
  ]);

  // Step 5: Media
  const [mediaList, setMediaList] = useState<MediaFormItem[]>([
    {
      id: 'med_demo_1',
      url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80',
      type: 'image',
      caption: 'Primary Property View',
      isPrimary: true,
      order: 1,
      uploadStatus: 'COMPLETED',
      fileName: 'property_primary.jpg',
    },
  ]);
  const [newMediaUrl, setNewMediaUrl] = useState('');
  const [newMediaCaption, setNewMediaCaption] = useState('');
  const [newMediaType, setNewMediaType] = useState<MediaType>('image');

  // Step 6: Documents
  const [docType, setDocType] = useState<DocumentType>('GOVERNORS_CONSENT');
  const [docFileName, setDocFileName] = useState('');
  const [docList, setDocList] = useState<DocumentFormItem[]>([
    {
      id: 'doc_pre_1',
      type: 'GOVERNORS_CONSENT',
      fileName: 'Title_Verification_Document_Ref.pdf',
      status: 'PENDING',
      sizeBytes: 1024 * 1024 * 2.4,
    },
  ]);

  const categoryMeta = getCategoryMeta(listingCategory);
  const listingTypeMeta = getListingTypeMeta(listingType);
  const pricingLabels = getPricingLabels(listingType, listingCategory);
  const availablePropertyTypes = getPropertyTypesForCategory(listingCategory);
  const contextFeatures = getFeaturesForListing(listingType, listingCategory);
  const recommendedDocs = getRecommendedDocuments(listingType, listingCategory);

  // Handlers for Category, Sub-Type & Listing Type selection so fields correlate automatically
  const handleSelectCategory = (nextCategory: ListingCategory) => {
    if (nextCategory === listingCategory) return;
    const nextCatMeta = getCategoryMeta(nextCategory);
    setListingCategory(nextCategory);
    setIntendedUse(nextCatMeta.defaultIntendedUse);

    // Ensure propertyType belongs to the newly selected category
    const nextSubTypes = getPropertyTypesForCategory(nextCategory);
    const matchingSubType = nextSubTypes.find((opt) => opt.value === propertyType) || nextSubTypes[0];
    if (matchingSubType) {
      setPropertyType(matchingSubType.value);
      setBedrooms(matchingSubType.defaultBedrooms.toString());
      setBathrooms(matchingSubType.defaultBathrooms.toString());
    }

    // Ensure listingType is compatible with the selected category
    let effectiveListingType = listingType;
    if (!nextCatMeta.compatibleListingTypes.includes(listingType)) {
      effectiveListingType = nextCatMeta.compatibleListingTypes[0];
      setListingType(effectiveListingType);
    }

    const nextListingMeta = getListingTypeMeta(effectiveListingType);
    if (!nextListingMeta.allowedPriceUnits.some((u) => u.value === priceUnit)) {
      setPriceUnit(nextListingMeta.defaultPriceUnit);
    }
    if (!nextListingMeta.hasCautionDeposit) {
      setCautionFee('');
    }

    // Update default feature selections to match the new category context
    const nextFeatures = getFeaturesForListing(effectiveListingType, nextCategory);
    setSelectedFeatures(nextFeatures.slice(0, 2));

    // Align default recommended document category
    const nextRecDocs = getRecommendedDocuments(effectiveListingType, nextCategory);
    if (nextRecDocs.types[0]) {
      setDocType(nextRecDocs.types[0]);
    }
  };

  const handleSelectPropertyType = (nextPropType: PropertyType) => {
    setPropertyType(nextPropType);
    const opt = getPropertyTypeOption(nextPropType);
    if (opt) {
      if (opt.category !== listingCategory) {
        setListingCategory(opt.category);
      }
      setBedrooms(opt.defaultBedrooms.toString());
      setBathrooms(opt.defaultBathrooms.toString());
    }
  };

  const handleSelectListingType = (nextListingType: ListingType) => {
    setListingType(nextListingType);
    const nextMeta = getListingTypeMeta(nextListingType);

    // Sync billing cycle unit to match the selected listing type
    if (!nextMeta.allowedPriceUnits.some((u) => u.value === priceUnit)) {
      setPriceUnit(nextMeta.defaultPriceUnit);
    }
    if (!nextMeta.hasCautionDeposit) {
      setCautionFee('');
    }
    if (nextListingType === 'SHORTLET' && !furnishingStatus) {
      setFurnishingStatus('Furnished');
      if (!minStayNights) setMinStayNights('2');
      if (!maxGuests) setMaxGuests('4');
    }

    // Refresh contextual feature suggestions if switching to/from Short-Let
    if (listingCategory === 'RESIDENTIAL' && (nextListingType === 'SHORTLET' || listingType === 'SHORTLET')) {
      const nextFeatures = getFeaturesForListing(nextListingType, listingCategory);
      setSelectedFeatures(nextFeatures.slice(0, 3));
    }

    const nextRecDocs = getRecommendedDocuments(nextListingType, listingCategory);
    if (nextRecDocs.types[0]) {
      setDocType(nextRecDocs.types[0]);
    }
  };

  // Load existing draft if editing
  useEffect(() => {
    if (!editDraftId) return;

    async function fetchDraft() {
      setIsLoadingDraft(true);
      try {
        const res = await getPropertyDraftAction(editDraftId!);
        if (res.success && res.property) {
          const p = res.property;
          const derivedCategory = p.listingCategory || getCategoryForPropertyType(p.propertyType);
          setListingCategory(derivedCategory);
          setTitle(p.title);
          setDescription(p.description);
          setPropertyType(p.propertyType);
          setListingType(p.listingType);
          setAddress(p.address);
          setArea(p.area);
          setCity(p.city);
          setState(p.state);
          const coordinates = getValidCoordinates(p);
          setLatitude(coordinates?.lat.toString() ?? '');
          setLongitude(coordinates?.lng.toString() ?? '');
          setPrice(p.price.toString());
          if (p.priceUnit) setPriceUnit(p.priceUnit);
          if (p.agreementFee) setAgreementFee(p.agreementFee.toString());
          if (p.cautionFee) setCautionFee(p.cautionFee.toString());
          if (p.serviceCharge) setServiceCharge(p.serviceCharge.toString());
          if (p.otherCharges) setOtherCharges(p.otherCharges.toString());
          setBedrooms((p.bedrooms ?? 0).toString());
          setBathrooms((p.bathrooms ?? 0).toString());
          if (p.sqft) setSqft(p.sqft.toString());
          if (p.intendedUse) setIntendedUse(p.intendedUse);
          if (p.furnishingStatus) setFurnishingStatus(p.furnishingStatus);
          if (p.parkingSpaces !== undefined) setParkingSpaces(p.parkingSpaces.toString());
          if (p.floorLevel) setFloorLevel(p.floorLevel);
          if (p.plotCount !== undefined) setPlotCount(p.plotCount.toString());
          if (p.topography) setTopography(p.topography);
          if (p.fencingStatus) setFencingStatus(p.fencingStatus);
          if (p.loadingBays !== undefined) setLoadingBays(p.loadingBays.toString());
          if (p.ceilingHeightMeters !== undefined) setCeilingHeightMeters(p.ceilingHeightMeters.toString());
          if (p.powerCapacityKva !== undefined) setPowerCapacityKva(p.powerCapacityKva.toString());
          if (p.maxGuests !== undefined) setMaxGuests(p.maxGuests.toString());
          if (p.minStayNights !== undefined) setMinStayNights(p.minStayNights.toString());
          if (p.leaseTermYears !== undefined) setLeaseTermYears(p.leaseTermYears.toString());
          if (p.jvSharingRatio) setJvSharingRatio(p.jvSharingRatio);
          if (p.features) setSelectedFeatures(p.features);

          if (p.media && p.media.length > 0) {
            setMediaList(
              p.media.map((m) => ({
                id: m.id,
                url: m.url,
                type: m.type,
                caption: m.caption || '',
                isPrimary: m.isPrimary,
                order: m.order,
                uploadStatus: 'COMPLETED',
                fileName: m.fileName,
                persisted: true,
              }))
            );
          }

          if (p.documents && p.documents.length > 0) {
            setDocList(
              p.documents.map((d) => ({
                id: d.id,
                type: d.documentType,
                fileName: d.fileName,
                sizeBytes: d.sizeBytes,
                status: d.status,
                persisted: true,
              }))
            );
          }

          toast({
            title: 'Draft Loaded',
            description: `Editing existing draft: "${p.title}" (${p.listingStatus})`,
          });
        }
      } catch (err) {
        console.error('Failed to load draft:', err);
      } finally {
        setIsLoadingDraft(false);
      }
    }

    fetchDraft();
  }, [editDraftId, toast]);

  // Media Handlers
  const handleMediaFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newItems: MediaFormItem[] = Array.from(files).map((file, idx) => {
      const isVid = file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name);
      return {
        id: `med_up_${Date.now()}_${idx}`,
        url: URL.createObjectURL(file),
        type: isVid ? 'video' : 'image',
        caption: file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' '),
        isPrimary: mediaList.length === 0 && idx === 0,
        order: mediaList.length + idx + 1,
        uploadStatus: 'COMPLETED',
        file,
        fileName: file.name,
      };
    });

    setMediaList((prev) => [...prev, ...newItems]);
    toast({
      title: 'Media Queued',
      description: `${files.length} file(s) attached. Stored securely on draft save/submit.`,
    });
  };

  const handleAddUrlMedia = () => {
    if (!newMediaUrl.trim()) return;
    const isVid = newMediaType === 'video' || /\.(mp4|webm|mov)$/i.test(newMediaUrl);
    const item: MediaFormItem = {
      id: `med_url_${Date.now()}`,
      url: newMediaUrl.trim(),
      type: isVid ? 'video' : 'image',
      caption: newMediaCaption.trim() || (isVid ? 'Video Walkthrough' : 'Property View'),
      isPrimary: mediaList.length === 0,
      order: mediaList.length + 1,
      uploadStatus: 'COMPLETED',
      fileName: isVid ? 'walkthrough.mp4' : 'photo.jpg',
    };
    setMediaList((prev) => [...prev, item]);
    setNewMediaUrl('');
    setNewMediaCaption('');
  };

  const handleSetPrimaryMedia = (id: string) => {
    setMediaList((prev) =>
      prev.map((m) => ({
        ...m,
        isPrimary: m.id === id,
      }))
    );
  };

  const handleMoveMedia = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= mediaList.length) return;

    const updated = [...mediaList];
    const temp = updated[index];
    updated[index] = updated[targetIdx];
    updated[targetIdx] = temp;
    updated.forEach((m, idx) => (m.order = idx + 1));
    setMediaList(updated);
  };

  const handleDeleteMedia = (id: string) => {
    setMediaList((prev) => {
      const filtered = prev.filter((m) => m.id !== id);
      if (filtered.length > 0 && !filtered.some((m) => m.isPrimary)) {
        filtered[0].isPrimary = true;
      }
      return filtered.map((m, idx) => ({ ...m, order: idx + 1 }));
    });
  };

  // Document Handlers
  const handleDocFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const newDocs: DocumentFormItem[] = Array.from(files).map((file, idx) => ({
      id: `doc_up_${Date.now()}_${idx}`,
      type: docType,
      fileName: file.name,
      file,
      sizeBytes: file.size,
      status: 'PENDING',
    }));

    setDocList((prev) => [...prev, ...newDocs]);
    toast({
      title: 'Title Document Attached',
      description: `${files.length} document(s) queued for access-controlled vault upload.`,
    });
  };

  const handleAddManualDoc = () => {
    if (!docFileName.trim()) return;
    const newDoc: DocumentFormItem = {
      id: `doc_manual_${Date.now()}`,
      type: docType,
      fileName: docFileName.trim(),
      status: 'PENDING',
      sizeBytes: 1024 * 500,
    };
    setDocList((prev) => [...prev, newDoc]);
    setDocFileName('');
    toast({
      title: 'Document Record Attached',
      description: `${docType} registered for verification officer review.`,
    });
  };

  const handleDeleteDoc = async (id: string) => {
    setDocList((prev) => prev.filter((d) => d.id !== id));
    if (activeDraftId && !id.startsWith('doc_up_') && !id.startsWith('doc_manual_')) {
      await deletePropertyDocumentAction(activeDraftId, id);
    }
  };

  const handleAddCustomFeature = () => {
    const trimmed = customFeatureInput.trim();
    if (!trimmed) return;
    if (!selectedFeatures.includes(trimmed)) {
      setSelectedFeatures((prev) => [...prev, trimmed]);
    }
    setCustomFeatureInput('');
  };

  // AI Description Generator (category & listing-type aware)
  const handleGenerateDescription = () => {
    if (!title.trim()) {
      toast({
        variant: 'destructive',
        title: 'Listing Title Required',
        description: 'Enter a headline title first so AI can tailor the description to your listing.',
      });
      return;
    }
    startTransition(async () => {
      const result = await getGeneratedDescription({
        title: title.trim(),
        propertyType,
        listingType,
        listingCategory,
        city: city || 'Lagos',
        state: state || 'Lagos',
        bedrooms: categoryMeta.hasBedrooms ? bedrooms : undefined,
        bathrooms: categoryMeta.hasBathrooms ? bathrooms : undefined,
        sqft: sqft || undefined,
        features: selectedFeatures,
      });

      const res = result as any;
      if (res.error) {
        toast({
          variant: 'destructive',
          title: 'Could Not Generate Description',
          description: typeof res.error === 'string' ? res.error : 'Please ensure title and property type are filled.',
        });
      } else if (res.data) {
        setDescription(res.data.description);
        toast({
          title: 'Description Generated',
          description: `Tailored for ${categoryMeta.shortLabel} • ${listingTypeMeta.shortLabel}.`,
        });
      }
    });
  };

  // Validation
  const validateStep = (stepNum: number): boolean => {
    if (stepNum === 1) {
      if (!title.trim()) {
        toast({ variant: 'destructive', title: 'Title Required', description: 'Please provide a descriptive listing title.' });
        return false;
      }
    } else if (stepNum === 2) {
      if (!address.trim() || !area.trim() || !city.trim() || !state.trim()) {
        toast({ variant: 'destructive', title: 'Location Incomplete', description: 'Please fill address, area/neighborhood, city, and state.' });
        return false;
      }
    } else if (stepNum === 3) {
      if (!price || Number(price) <= 0) {
        toast({ variant: 'destructive', title: 'Price Required', description: 'Please enter a valid listing price or valuation.' });
        return false;
      }
    }
    return true;
  };

  const goToNextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(prev + 1, 8));
    }
  };

  const goToPrevStep = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  // Save Draft (listingStatus: 'DRAFT') or Submit for Review (listingStatus: 'SUBMITTED')
  const handleSaveOrSubmit = async (shouldSubmitForReview: boolean) => {
    if (!title.trim() || !price || !address.trim() || !area.trim()) {
      toast({
        variant: 'destructive',
        title: 'Missing Required Fields',
        description: 'Please ensure Title, Location, and Price are provided before saving.',
      });
      return;
    }

    if (hasCoordinateInput && !pinCoordinates) {
      toast({
        variant: 'destructive',
        title: 'Check map coordinates',
        description: 'Enter both valid coordinates, or clear both fields to save without a map pin.',
      });
      return;
    }

    setIsSubmitting(true);

    try {
      let targetPropertyId = activeDraftId;

      const payload = {
        title: title.trim(),
        listingCategory,
        propertyType,
        listingType,
        description:
          description.trim() ||
          `${title.trim()} (${propertyType} • ${listingTypeMeta.shortLabel}) in ${area.trim()}, ${city}.`,
        state,
        city,
        area: area.trim(),
        address: address.trim(),
        latitude: latitude.trim() ? Number(latitude) : undefined,
        longitude: longitude.trim() ? Number(longitude) : undefined,
        price: Number(price),
        priceUnit,
        agreementFee: agreementFee ? Number(agreementFee) : 0,
        cautionFee: pricingLabels.showCautionFee && cautionFee ? Number(cautionFee) : 0,
        serviceCharge: serviceCharge ? Number(serviceCharge) : 0,
        otherCharges: otherCharges ? Number(otherCharges) : 0,
        bedrooms: categoryMeta.hasBedrooms ? Math.max(0, Number(bedrooms) || 0) : 0,
        bathrooms: categoryMeta.hasBathrooms ? Math.max(0, Number(bathrooms) || 0) : 0,
        sqft: sqft ? Number(sqft) : undefined,
        features: selectedFeatures,
        intendedUse,
        furnishingStatus: furnishingStatus || undefined,
        parkingSpaces: parkingSpaces ? Number(parkingSpaces) : undefined,
        floorLevel: floorLevel.trim() || undefined,
        plotCount: listingCategory === 'LAND' && plotCount ? Number(plotCount) : undefined,
        topography: listingCategory === 'LAND' && topography ? topography : undefined,
        fencingStatus: listingCategory === 'LAND' && fencingStatus ? fencingStatus : undefined,
        loadingBays: listingCategory === 'INDUSTRIAL' && loadingBays ? Number(loadingBays) : undefined,
        ceilingHeightMeters:
          listingCategory === 'INDUSTRIAL' && ceilingHeightMeters ? Number(ceilingHeightMeters) : undefined,
        powerCapacityKva:
          listingCategory === 'INDUSTRIAL' && powerCapacityKva ? Number(powerCapacityKva) : undefined,
        maxGuests: listingType === 'SHORTLET' && maxGuests ? Number(maxGuests) : undefined,
        minStayNights: listingType === 'SHORTLET' && minStayNights ? Number(minStayNights) : undefined,
        leaseTermYears: listingType === 'LEASE' && leaseTermYears ? Number(leaseTermYears) : undefined,
        jvSharingRatio: listingType === 'JOINT_VENTURE' && jvSharingRatio.trim() ? jvSharingRatio.trim() : undefined,
        images: [],
      };

      if (targetPropertyId) {
        const res = await updatePropertyDraftAction(targetPropertyId, payload);
        if (!res.success) {
          throw new Error(res.error || 'Failed to update draft');
        }
      } else {
        const res = await createPropertyDraftAction({
          ...payload,
          ownerId: principal === 'self' ? undefined : principal,
        });
        if (!res.success || !res.property) {
          throw new Error(res.error || 'Failed to create draft');
        }
        targetPropertyId = res.property.id;
        setActiveDraftId(targetPropertyId);
      }

      // Upload and persist media items once (never persisting temporary blob: preview URLs)
      if (targetPropertyId) {
        const nextMediaList: MediaFormItem[] = [];
        for (const m of mediaList) {
          if (m.file) {
            const formData = new FormData();
            formData.append('propertyId', targetPropertyId);
            formData.append('file', m.file);
            if (m.caption) formData.append('caption', m.caption);
            formData.append('isPrimary', m.isPrimary ? 'true' : 'false');
            const uploaded = await uploadPropertyMediaAction(formData);
            if (!uploaded.success || !uploaded.media) {
              throw new Error(uploaded.error || `Could not upload ${m.fileName || 'property media'}.`);
            }
            nextMediaList.push({
              ...m,
              id: uploaded.media.id,
              url: uploaded.media.url,
              file: undefined,
              persisted: true,
            });
          } else if (!m.persisted && m.url && !m.url.startsWith('blob:')) {
            const savedMedia = await addPropertyMediaRecordAction(targetPropertyId, {
              url: m.url,
              type: m.type,
              caption: m.caption,
              isPrimary: m.isPrimary,
              fileName: m.fileName,
            });
            if (!savedMedia.success || !savedMedia.media) {
              throw new Error(savedMedia.error || 'Could not save property media details.');
            }
            nextMediaList.push({
              ...m,
              id: savedMedia.media.id,
              url: savedMedia.media.url,
              persisted: true,
            });
          } else {
            nextMediaList.push(m);
          }
        }
        setMediaList(nextMediaList);

        // Upload and attach confidential documents once to access-controlled storage
        const nextDocList: DocumentFormItem[] = [];
        for (const d of docList) {
          if (d.file) {
            const formData = new FormData();
            formData.append('propertyId', targetPropertyId);
            formData.append('documentType', d.type);
            formData.append('file', d.file);
            const uploaded = await uploadPropertyDocumentAction(formData);
            if (!uploaded.success || !uploaded.document) {
              throw new Error(uploaded.error || `Could not upload ${d.fileName}.`);
            }
            nextDocList.push({
              ...d,
              id: uploaded.document.id,
              file: undefined,
              persisted: true,
            });
          } else if (!d.persisted && (d.id.startsWith('doc_pre_') || d.id.startsWith('doc_manual_'))) {
            const savedDocument = await addPropertyDocumentAction(targetPropertyId, d.type, d.fileName);
            if (!savedDocument.success) throw new Error(savedDocument.error || `Could not save ${d.fileName}.`);
            nextDocList.push({ ...d, persisted: true });
          } else {
            nextDocList.push(d);
          }
        }
        setDocList(nextDocList);

        if (shouldSubmitForReview) {
          const submitted = await submitPropertyAction(targetPropertyId);
          if (!submitted.success) throw new Error(submitted.error || 'The listing could not be submitted for review.');
          toast({
            title: 'Submitted for Verification Review',
            description: `"${title}" (${propertyType} • ${listingTypeMeta.shortLabel}) has been submitted for compliance audit.`,
          });
          router.push(`/property/${targetPropertyId}`);
        } else {
          toast({
            title: 'Draft Saved',
            description: `"${title}" saved as DRAFT. You can continue editing or submit for review anytime.`,
          });
          router.push('/properties');
        }
      }
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Operation Failed',
        description: err.message || 'An error occurred while saving property.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const calculatedTotalUpfront =
    (Number(price) || 0) +
    (Number(agreementFee) || 0) +
    (pricingLabels.showCautionFee ? Number(cautionFee) || 0 : 0) +
    (Number(serviceCharge) || 0) +
    (Number(otherCharges) || 0);

  const previewPropertySnapshot: Partial<Property> = {
    listingCategory,
    propertyType,
    listingType,
    bedrooms: categoryMeta.hasBedrooms ? Number(bedrooms) || 0 : 0,
    bathrooms: categoryMeta.hasBathrooms ? Number(bathrooms) || 0 : 0,
    sqft: sqft ? Number(sqft) : undefined,
    furnishingStatus: furnishingStatus || undefined,
    parkingSpaces: parkingSpaces ? Number(parkingSpaces) : undefined,
    floorLevel: floorLevel || undefined,
    plotCount: plotCount ? Number(plotCount) : undefined,
    topography: topography || undefined,
    fencingStatus: fencingStatus || undefined,
    loadingBays: loadingBays ? Number(loadingBays) : undefined,
    ceilingHeightMeters: ceilingHeightMeters ? Number(ceilingHeightMeters) : undefined,
    powerCapacityKva: powerCapacityKva ? Number(powerCapacityKva) : undefined,
    maxGuests: maxGuests ? Number(maxGuests) : undefined,
    minStayNights: minStayNights ? Number(minStayNights) : undefined,
    jvSharingRatio: jvSharingRatio || undefined,
    intendedUse,
  };

  if (isLoadingDraft) {
    return (
      <div className="max-w-4xl mx-auto py-20 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-emerald-600 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-slate-800">Loading Property Draft...</h2>
        <p className="text-sm text-slate-500 mt-1">Retrieving draft details from secure storage.</p>
      </div>
    );
  }

  const currentStepObj = WIZARD_STEPS.find((s) => s.id === currentStep)!;
  const StepIcon = currentStepObj.icon;
  const progressPercent = Math.round((currentStep / 8) * 100);

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      {/* Top Bar Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          href="/properties"
          className="flex items-center text-sm font-semibold text-slate-500 hover:text-slate-900"
        >
          <ChevronLeft className="h-4 w-4 mr-1" />
          Back to Listings
        </Link>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs border-emerald-200 bg-emerald-50 text-emerald-800 font-semibold">
            {categoryMeta.shortLabel} • {listingTypeMeta.shortLabel}
          </Badge>
          {activeDraftId && (
            <Badge variant="secondary" className="text-xs bg-slate-100 text-slate-700">
              Draft ID: {activeDraftId}
            </Badge>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => handleSaveOrSubmit(false)}
            disabled={isSubmitting}
            className="rounded-xl border-slate-300 font-semibold text-xs"
          >
            {isSubmitting ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" /> : <Save className="h-3.5 w-3.5 mr-1.5 text-slate-600" />}
            Save Draft
          </Button>
        </div>
      </div>

      {/* Wizard Progress Header */}
      <Card className="rounded-2xl border-slate-200/90 shadow-sm bg-white overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-slate-900 flex items-center justify-center text-white shadow-xs">
                <StepIcon className="h-5 w-5" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  Step {currentStep} of 8
                </span>
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">
                  {currentStepObj.title}
                </h1>
              </div>
            </div>
            <div className="text-right">
              <span className="text-xs font-bold text-slate-500">{progressPercent}% Completed</span>
            </div>
          </div>
          <Progress value={progressPercent} className="h-2 rounded-full bg-slate-100" />
        </div>

        {/* 8-Step Navigation Pill Strip */}
        <div className="flex sm:grid sm:grid-cols-8 overflow-x-auto no-scrollbar divide-x divide-slate-100 bg-slate-50/60 text-center">
          {WIZARD_STEPS.map((s) => {
            const isDone = s.id < currentStep;
            const isCurrent = s.id === currentStep;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  if (s.id < currentStep || validateStep(currentStep)) {
                    setCurrentStep(s.id);
                  }
                }}
                className={`py-2.5 px-3 sm:px-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 sm:shrink ${
                  isCurrent
                    ? 'bg-slate-900 text-white'
                    : isDone
                    ? 'text-emerald-800 bg-emerald-50/80 hover:bg-emerald-100/70'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <div>{s.id}. {s.title}</div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* STEP 1: LISTING TYPE, CATEGORY & BASIC INFORMATION */}
      {currentStep === 1 && (
        <Card className="rounded-2xl border-slate-200/90 shadow-sm bg-white p-6 space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-slate-900">Listing Category, Transaction Type & Headline</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select what you are listing and how it is offered — pricing, specifications, amenities, and verification checks will adapt automatically.
            </p>
          </div>

          <div className="space-y-6">
            {currentUser?.role === 'AGENT' && !activeDraftId && (
              <div className="space-y-1.5">
                <Label htmlFor="listing-principal" className="text-xs font-bold">List on behalf of</Label>
                <select
                  id="listing-principal"
                  className="block w-full sm:w-auto min-w-[240px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium"
                  value={principal}
                  onChange={(event) => setPrincipal(event.target.value)}
                >
                  <option value="self">Myself (Direct Asset)</option>
                  {mandates.map((mandate) => (
                    <option key={mandate.ownerId} value={mandate.ownerId}>
                      {mandate.ownerName}
                    </option>
                  ))}
                </select>
                {mandatesFailed && <p role="alert" className="text-xs text-rose-600">Could not load landlord mandates.</p>}
              </div>
            )}

            {/* 1A. Property Category Selector Cards */}
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-800">
                1. Property Asset Category <span className="text-rose-500">*</span>
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {LISTING_CATEGORIES.map((cat) => {
                  const Icon = CATEGORY_ICONS[cat.value];
                  const isSelected = listingCategory === cat.value;
                  return (
                    <button
                      key={cat.value}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectCategory(cat.value)}
                      className={`text-left p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-2 ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600 shadow-xs'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div
                          className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                            isSelected ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        {isSelected && (
                          <span className="h-5 w-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                            <Check className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900">{cat.label}</div>
                        <p className="text-[11px] text-slate-500 leading-snug mt-0.5">{cat.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 1B. Listing / Transaction Type Selector */}
            <div className="space-y-2">
              <Label className="text-xs font-bold text-slate-800">
                2. Listing / Transaction Type <span className="text-rose-500">*</span>
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {LISTING_TYPES.filter((lt) => categoryMeta.compatibleListingTypes.includes(lt.value)).map((lt) => {
                  const isSelected = listingType === lt.value;
                  return (
                    <button
                      key={lt.value}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSelectListingType(lt.value)}
                      className={`text-left p-3 rounded-xl border transition-all ${
                        isSelected
                          ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                          : 'border-slate-200 bg-slate-50/50 text-slate-800 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{lt.label}</span>
                        {isSelected && (
                          <Badge className="bg-emerald-500 text-slate-950 text-[10px] font-bold px-1.5 py-0">
                            Selected
                          </Badge>
                        )}
                      </div>
                      <p className={`text-[11px] mt-1 leading-snug ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                        {lt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 1C. Specific Property Sub-Type & Intended Use */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-bold">
                  3. Specific Property Sub-Type ({categoryMeta.shortLabel})
                </Label>
                <Select value={propertyType} onValueChange={(v: PropertyType) => handleSelectPropertyType(v)}>
                  <SelectTrigger className="rounded-xl h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availablePropertyTypes.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Zoning / Intended Use</Label>
                <Select value={intendedUse} onValueChange={(v: 'Residential' | 'Commercial' | 'Mixed') => setIntendedUse(v)}>
                  <SelectTrigger className="rounded-xl h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Residential">Residential</SelectItem>
                    <SelectItem value="Commercial">Commercial</SelectItem>
                    <SelectItem value="Mixed">Mixed-Use</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* 1D. Headline Title */}
            <div className="space-y-1.5">
              <Label htmlFor="title" className="text-xs font-bold">
                Listing Title <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="title"
                placeholder={categoryMeta.titlePlaceholder}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="rounded-xl h-11"
              />
            </div>

            {/* 1E. Description & AI Generator */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="description" className="text-xs font-bold">
                  Description & Context
                </Label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateDescription}
                  disabled={isPending}
                  className="h-8 text-xs text-emerald-700 bg-emerald-50/60 hover:bg-emerald-100/70 border-emerald-200/80 rounded-xl font-semibold gap-1.5 shadow-2xs transition-all"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                      <span>Generating with AI...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                      <span>AI Generate Description</span>
                    </>
                  )}
                </Button>
              </div>
              <Textarea
                id="description"
                placeholder={categoryMeta.descriptionPlaceholder}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={5}
                className="rounded-xl resize-none text-xs leading-relaxed"
              />
            </div>
          </div>
        </Card>
      )}

      {/* STEP 2: LOCATION */}
      {currentStep === 2 && (
        <Card className="rounded-2xl border-slate-200/90 shadow-sm bg-white p-6 space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-slate-900">Geographic & Cadastral Location</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Exact coordinates allow verification officers to authenticate ground surveys and parcel boundaries.
            </p>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="state" className="text-xs font-bold">
                  State <span className="text-rose-500">*</span>
                </Label>
                <Select value={state} onValueChange={setState}>
                  <SelectTrigger className="rounded-xl h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {NIGERIAN_STATES.map((st) => (
                      <SelectItem key={st.value} value={st.value}>
                        {st.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="city" className="text-xs font-bold">
                  City / LGA <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="city"
                  placeholder="e.g. Eti-Osa / Lekki / Ikeja / Maitama"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  required
                  className="rounded-xl h-11"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="area" className="text-xs font-bold">
                Area / Neighborhood / Industrial Layout <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="area"
                placeholder={
                  listingCategory === 'INDUSTRIAL'
                    ? 'e.g. Ikeja Industrial Estate, Agbara, Oregun, Idu Industrial'
                    : listingCategory === 'LAND'
                    ? 'e.g. Ibeju-Lekki, Epe, Ikoyi, Guzape, Katampe Extension'
                    : 'e.g. Ikoyi, Victoria Island, Lekki Phase 1, Wuse 2'
                }
                value={area}
                onChange={(e) => setArea(e.target.value)}
                required
                className="rounded-xl h-11"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="address" className="text-xs font-bold">
                Physical Street / Plot Address <span className="text-rose-500">*</span>
              </Label>
              <Input
                id="address"
                placeholder={
                  listingCategory === 'LAND'
                    ? 'e.g. Plot 14 Block B, Coastal Road Scheme, Lekki'
                    : 'e.g. 14 Admiralty Way, Lekki Phase 1'
                }
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                required
                className="rounded-xl h-11"
              />
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-emerald-600" />
                <span className="text-xs font-bold text-slate-800">
                  Cadastral Coordinates (Optional / Highly Recommended)
                </span>
              </div>
              <div id="map-pin-readiness">{pinReadiness}</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="latitude" className="text-[11px] font-semibold text-slate-600">
                    Latitude
                  </Label>
                  <Input
                    id="latitude"
                    inputMode="decimal"
                    aria-describedby="map-pin-readiness"
                    placeholder="e.g. 6.4485"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    className="rounded-xl h-10 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="longitude" className="text-[11px] font-semibold text-slate-600">
                    Longitude
                  </Label>
                  <Input
                    id="longitude"
                    inputMode="decimal"
                    aria-describedby="map-pin-readiness"
                    placeholder="e.g. 3.4735"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    className="rounded-xl h-10 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* STEP 3: PRICING, TERMS & CHARGES */}
      {currentStep === 3 && (
        <Card className="rounded-2xl border-slate-200/90 shadow-sm bg-white p-6 space-y-6">
          <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Pricing & Fee Schedule ({listingTypeMeta.shortLabel})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                PropHunta AI mandates zero hidden fees. Itemize only charges applicable to {listingTypeMeta.shortLabel.toLowerCase()} transactions.
              </p>
            </div>
            <Badge variant="outline" className="text-xs self-start sm:self-auto">
              {propertyType}
            </Badge>
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="price" className="text-xs font-bold">
                  {pricingLabels.basePriceLabel} <span className="text-rose-500">*</span>
                </Label>
                <Input
                  id="price"
                  type="number"
                  placeholder={pricingLabels.basePricePlaceholder}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  required
                  className="rounded-xl h-11 text-base font-bold tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-bold">Pricing Basis / Cycle</Label>
                <Select value={priceUnit} onValueChange={setPriceUnit}>
                  <SelectTrigger className="rounded-xl h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {listingTypeMeta.allowedPriceUnits.map((unit) => (
                      <SelectItem key={unit.value} value={unit.value}>
                        {unit.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Transaction-Type Specific Commercial Terms */}
            {listingType === 'LEASE' && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="leaseTermYears" className="text-xs font-bold">
                    Minimum Lease Tenure (Years)
                  </Label>
                  <Input
                    id="leaseTermYears"
                    type="number"
                    min={1}
                    max={99}
                    placeholder="e.g. 3 or 5"
                    value={leaseTermYears}
                    onChange={(e) => setLeaseTermYears(e.target.value)}
                    className="rounded-xl h-10 bg-white"
                  />
                </div>
                <div className="flex items-center text-xs text-slate-600">
                  Specify minimum multi-year commitment expected for commercial, industrial, or land lessees.
                </div>
              </div>
            )}

            {listingType === 'JOINT_VENTURE' && (
              <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="jvSharingRatio" className="text-xs font-bold text-emerald-950">
                    Proposed JV Sharing Ratio (Landowner : Developer)
                  </Label>
                  <Input
                    id="jvSharingRatio"
                    placeholder="e.g. 50:50 or 40:60 Equity Split"
                    value={jvSharingRatio}
                    onChange={(e) => setJvSharingRatio(e.target.value)}
                    className="rounded-xl h-10 bg-white"
                  />
                </div>
                <div className="flex items-center text-xs text-emerald-900">
                  Indicate proposed equity split or development structure for qualified developers.
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="agreementFee" className="text-xs font-bold">
                  {pricingLabels.agreementFeeLabel}
                </Label>
                <Input
                  id="agreementFee"
                  type="number"
                  placeholder={pricingLabels.agreementFeePlaceholder}
                  value={agreementFee}
                  onChange={(e) => setAgreementFee(e.target.value)}
                  className="rounded-xl h-10 tabular-nums"
                />
              </div>

              {pricingLabels.showCautionFee ? (
                <div className="space-y-1.5">
                  <Label htmlFor="cautionFee" className="text-xs font-bold">
                    {pricingLabels.cautionFeeLabel}
                  </Label>
                  <Input
                    id="cautionFee"
                    type="number"
                    placeholder={pricingLabels.cautionFeePlaceholder}
                    value={cautionFee}
                    onChange={(e) => setCautionFee(e.target.value)}
                    className="rounded-xl h-10 tabular-nums"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="serviceCharge" className="text-xs font-bold">
                    {pricingLabels.serviceChargeLabel}
                  </Label>
                  <Input
                    id="serviceCharge"
                    type="number"
                    placeholder={pricingLabels.serviceChargePlaceholder}
                    value={serviceCharge}
                    onChange={(e) => setServiceCharge(e.target.value)}
                    className="rounded-xl h-10 tabular-nums"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {pricingLabels.showCautionFee && (
                <div className="space-y-1.5">
                  <Label htmlFor="serviceCharge" className="text-xs font-bold">
                    {pricingLabels.serviceChargeLabel}
                  </Label>
                  <Input
                    id="serviceCharge"
                    type="number"
                    placeholder={pricingLabels.serviceChargePlaceholder}
                    value={serviceCharge}
                    onChange={(e) => setServiceCharge(e.target.value)}
                    className="rounded-xl h-10 tabular-nums"
                  />
                </div>
              )}

              <div className={pricingLabels.showCautionFee ? 'space-y-1.5' : 'sm:col-span-2 space-y-1.5'}>
                <Label htmlFor="otherCharges" className="text-xs font-bold">
                  {pricingLabels.otherChargesLabel}
                </Label>
                <Input
                  id="otherCharges"
                  type="number"
                  placeholder={pricingLabels.otherChargesPlaceholder}
                  value={otherCharges}
                  onChange={(e) => setOtherCharges(e.target.value)}
                  className="rounded-xl h-10 tabular-nums"
                />
              </div>
            </div>

            {/* Total Calculation Card */}
            <div className="p-4 rounded-xl bg-slate-900 text-white flex items-center justify-between shadow-xs">
              <div>
                <span className="text-xs font-bold text-white">{pricingLabels.totalOutlayLabel}</span>
                <p className="text-[11px] text-slate-300">All declared fees itemized transparently on public listing</p>
              </div>
              <div className="text-right">
                <span className="text-xl font-bold tabular-nums text-white">
                  ₦{calculatedTotalUpfront.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* STEP 4: DYNAMIC CATEGORY-AWARE SPECIFICATIONS & AMENITIES */}
      {currentStep === 4 && (
        <Card className="rounded-2xl border-slate-200/90 shadow-sm bg-white p-6 space-y-6">
          <div className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {categoryMeta.label} Specifications & Infrastructure
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Physical attributes tailored to {propertyType} ({listingTypeMeta.shortLabel}) and verified during field inspection.
              </p>
            </div>
            <Badge className="bg-slate-900 text-white text-xs self-start sm:self-auto">
              {categoryMeta.shortLabel}
            </Badge>
          </div>

          <div className="space-y-5">
            {/* RESIDENTIAL SPECS */}
            {listingCategory === 'RESIDENTIAL' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Bedrooms</Label>
                  <Select value={bedrooms} onValueChange={setBedrooms}>
                    <SelectTrigger className="rounded-xl h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">Studio (0 Bed)</SelectItem>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <SelectItem key={n} value={n.toString()}>
                          {n} {n === 1 ? 'Bedroom' : 'Bedrooms'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Bathrooms</Label>
                  <Select value={bathrooms} onValueChange={setBathrooms}>
                    <SelectTrigger className="rounded-xl h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <SelectItem key={n} value={n.toString()}>
                          {n} {n === 1 ? 'Bathroom' : 'Bathrooms'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sqft" className="text-xs font-bold">
                    {categoryMeta.areaLabel}
                  </Label>
                  <Input
                    id="sqft"
                    type="number"
                    placeholder={categoryMeta.areaPlaceholder}
                    value={sqft}
                    onChange={(e) => setSqft(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Furnishing Status</Label>
                  <Select
                    value={furnishingStatus || 'Unfurnished'}
                    onValueChange={(v: NonNullable<Property['furnishingStatus']>) => setFurnishingStatus(v)}
                  >
                    <SelectTrigger className="rounded-xl h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Unfurnished">Unfurnished</SelectItem>
                      <SelectItem value="Semi-Furnished">Semi-Furnished</SelectItem>
                      <SelectItem value="Furnished">Fully Furnished</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {listingType === 'SHORTLET' && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="maxGuests" className="text-xs font-bold">
                        Max Guests Allowed
                      </Label>
                      <Input
                        id="maxGuests"
                        type="number"
                        min={1}
                        max={30}
                        placeholder="e.g. 4"
                        value={maxGuests}
                        onChange={(e) => setMaxGuests(e.target.value)}
                        className="rounded-xl h-11"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="minStayNights" className="text-xs font-bold">
                        Minimum Stay (Nights)
                      </Label>
                      <Input
                        id="minStayNights"
                        type="number"
                        min={1}
                        max={365}
                        placeholder="e.g. 2"
                        value={minStayNights}
                        onChange={(e) => setMinStayNights(e.target.value)}
                        className="rounded-xl h-11"
                      />
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="parkingSpaces" className="text-xs font-bold">
                    Parking Spaces
                  </Label>
                  <Input
                    id="parkingSpaces"
                    type="number"
                    min={0}
                    placeholder="e.g. 2"
                    value={parkingSpaces}
                    onChange={(e) => setParkingSpaces(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>
              </div>
            )}

            {/* COMMERCIAL SPECS (Office Space, Shop, Commercial Plaza, Event Center) */}
            {listingCategory === 'COMMERCIAL' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="sqft" className="text-xs font-bold">
                    {categoryMeta.areaLabel} <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="sqft"
                    type="number"
                    placeholder={categoryMeta.areaPlaceholder}
                    value={sqft}
                    onChange={(e) => setSqft(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">{categoryMeta.bathroomLabel}</Label>
                  <Select value={bathrooms} onValueChange={setBathrooms}>
                    <SelectTrigger className="rounded-xl h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[0, 1, 2, 3, 4, 6, 8, 10, 12, 16, 20].map((n) => (
                        <SelectItem key={n} value={n.toString()}>
                          {n === 0 ? 'Shared / Mall Washrooms' : `${n} ${n === 1 ? 'Restroom' : 'Restrooms'}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Fit-Out / Condition</Label>
                  <Select
                    value={furnishingStatus || 'Shell & Core'}
                    onValueChange={(v: NonNullable<Property['furnishingStatus']>) => setFurnishingStatus(v)}
                  >
                    <SelectTrigger className="rounded-xl h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Shell & Core">Shell &amp; Core</SelectItem>
                      <SelectItem value="Unfurnished">Open-Plan Unfurnished</SelectItem>
                      <SelectItem value="Semi-Furnished">Partitioned / Semi-Fitted</SelectItem>
                      <SelectItem value="Furnished">Fully Fitted &amp; Furnished</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="parkingSpaces" className="text-xs font-bold">
                    Dedicated Parking Bays
                  </Label>
                  <Input
                    id="parkingSpaces"
                    type="number"
                    min={0}
                    placeholder="e.g. 8"
                    value={parkingSpaces}
                    onChange={(e) => setParkingSpaces(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="floorLevel" className="text-xs font-bold">
                    Floor Level / Suite Position
                  </Label>
                  <Input
                    id="floorLevel"
                    placeholder="e.g. Ground Floor, 4th Floor, Entire Building"
                    value={floorLevel}
                    onChange={(e) => setFloorLevel(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>
              </div>
            )}

            {/* INDUSTRIAL / WAREHOUSE SPECS */}
            {listingCategory === 'INDUSTRIAL' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="sqft" className="text-xs font-bold">
                    {categoryMeta.areaLabel} <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="sqft"
                    type="number"
                    placeholder={categoryMeta.areaPlaceholder}
                    value={sqft}
                    onChange={(e) => setSqft(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="loadingBays" className="text-xs font-bold">
                    Loading Bays / Docks
                  </Label>
                  <Input
                    id="loadingBays"
                    type="number"
                    min={0}
                    placeholder="e.g. 3"
                    value={loadingBays}
                    onChange={(e) => setLoadingBays(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ceilingHeightMeters" className="text-xs font-bold">
                    Clear Ceiling / Eave Height (m)
                  </Label>
                  <Input
                    id="ceilingHeightMeters"
                    type="number"
                    step="0.5"
                    placeholder="e.g. 9"
                    value={ceilingHeightMeters}
                    onChange={(e) => setCeilingHeightMeters(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="powerCapacityKva" className="text-xs font-bold">
                    Transformer / Power Capacity (kVA)
                  </Label>
                  <Input
                    id="powerCapacityKva"
                    type="number"
                    placeholder="e.g. 500"
                    value={powerCapacityKva}
                    onChange={(e) => setPowerCapacityKva(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="parkingSpaces" className="text-xs font-bold">
                    Truck / Trailer Parking Bays
                  </Label>
                  <Input
                    id="parkingSpaces"
                    type="number"
                    min={0}
                    placeholder="e.g. 6"
                    value={parkingSpaces}
                    onChange={(e) => setParkingSpaces(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">{categoryMeta.bathroomLabel}</Label>
                  <Select value={bathrooms} onValueChange={setBathrooms}>
                    <SelectTrigger className="rounded-xl h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {[0, 1, 2, 4, 6, 8, 10].map((n) => (
                        <SelectItem key={n} value={n.toString()}>
                          {n} {n === 1 ? 'Washroom' : 'Washrooms'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {/* LAND & PLOTS SPECS (No Bedrooms or Bathrooms!) */}
            {listingCategory === 'LAND' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="sqft" className="text-xs font-bold">
                    {categoryMeta.areaLabel} <span className="text-rose-500">*</span>
                  </Label>
                  <Input
                    id="sqft"
                    type="number"
                    placeholder={categoryMeta.areaPlaceholder}
                    value={sqft}
                    onChange={(e) => setSqft(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="plotCount" className="text-xs font-bold">
                    Number of Plots
                  </Label>
                  <Input
                    id="plotCount"
                    type="number"
                    min={1}
                    placeholder="e.g. 1"
                    value={plotCount}
                    onChange={(e) => setPlotCount(e.target.value)}
                    className="rounded-xl h-11"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Land Topography</Label>
                  <Select
                    value={topography || 'Dry Land'}
                    onValueChange={(v: NonNullable<Property['topography']>) => setTopography(v)}
                  >
                    <SelectTrigger className="rounded-xl h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Dry Land">100% Dry Land</SelectItem>
                      <SelectItem value="Firm / Well-Drained">Firm / Well-Drained</SelectItem>
                      <SelectItem value="Sand-Filled">Engineered Sand-Filled</SelectItem>
                      <SelectItem value="Waterfront">Waterfront / Lagoon Front</SelectItem>
                      <SelectItem value="Sloping">Elevated / Sloping Terrain</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">Fencing & Site Status</Label>
                  <Select
                    value={fencingStatus || 'Beaconed Only'}
                    onValueChange={(v: NonNullable<Property['fencingStatus']>) => setFencingStatus(v)}
                  >
                    <SelectTrigger className="rounded-xl h-11">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Serviced Estate Plot">Serviced Estate Plot</SelectItem>
                      <SelectItem value="Fenced & Gated">Fenced &amp; Gated</SelectItem>
                      <SelectItem value="Perimeter Fenced">Perimeter Fenced</SelectItem>
                      <SelectItem value="Beaconed Only">Survey Beacons Installed</SelectItem>
                      <SelectItem value="Unfenced">Bare / Unfenced Parcel</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {/* Dynamic Category Features & Custom Feature Input */}
            <div className="space-y-3 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <Label className="text-xs font-bold">
                  Verified {categoryMeta.shortLabel} Features & Infrastructure
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="Add custom feature..."
                    value={customFeatureInput}
                    onChange={(e) => setCustomFeatureInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomFeature();
                      }
                    }}
                    className="h-8 text-xs rounded-lg w-44 sm:w-52"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddCustomFeature}
                    className="h-8 text-xs rounded-lg font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5 mr-1" /> Add
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {[...new Set([...contextFeatures, ...selectedFeatures])].map((f) => {
                  const isChecked = selectedFeatures.includes(f);
                  return (
                    <div
                      key={f}
                      className={`flex items-center space-x-2.5 p-3 rounded-xl border transition-all cursor-pointer ${
                        isChecked
                          ? 'border-emerald-600 bg-emerald-50/80 font-bold text-emerald-950'
                          : 'border-slate-200 hover:border-slate-300'
                      }`}
                      onClick={() => {
                        setSelectedFeatures((prev) =>
                          isChecked ? prev.filter((item) => item !== f) : [...prev, f]
                        );
                      }}
                    >
                      <Checkbox id={`feat-${f}`} checked={isChecked} onCheckedChange={() => {}} />
                      <label htmlFor={`feat-${f}`} className="text-xs cursor-pointer select-none">
                        {f}
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* STEP 5: MEDIA WALKTHROUGHS */}
      {currentStep === 5 && (
        <Card className="rounded-2xl border-slate-200/90 shadow-sm bg-white p-6 space-y-6">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Photos & Video Walkthroughs</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {listingCategory === 'LAND'
                  ? 'Upload clear parcel boundary photos, access road views, and drone walkthroughs.'
                  : 'Attach high-resolution photos, video walkthroughs, captions, and select a primary cover image.'}
              </p>
            </div>
            <Badge variant="secondary" className="text-xs">
              {mediaList.length} Media Item{mediaList.length === 1 ? '' : 's'}
            </Badge>
          </div>

          <div className="space-y-4">
            <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center bg-slate-50/50 hover:bg-slate-50/80 transition-colors">
              <UploadCloud className="h-10 w-10 text-slate-700 mx-auto mb-2" />
              <h3 className="text-sm font-bold text-slate-800">Upload Media Files</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
                Attach property photos (.jpg, .png, .webp) and virtual video tours (.mp4, .mov, .webm).
              </p>
              <label className="cursor-pointer inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-4 py-2.5 rounded-xl shadow-xs transition-colors">
                <FileUp className="h-4 w-4" />
                Browse Device Storage
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.webp,.avif,.mp4,.webm,.mov"
                  className="hidden"
                  onChange={handleMediaFileUpload}
                />
              </label>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row gap-2">
              <Select value={newMediaType} onValueChange={(v: MediaType) => setNewMediaType(v)}>
                <SelectTrigger className="w-full sm:w-[120px] rounded-xl h-10 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="image">Photo URL</SelectItem>
                  <SelectItem value="video">Video URL</SelectItem>
                </SelectContent>
              </Select>
              <Input
                placeholder="https://..."
                value={newMediaUrl}
                onChange={(e) => setNewMediaUrl(e.target.value)}
                className="rounded-xl h-10 text-xs flex-1"
              />
              <Input
                placeholder="Optional Caption"
                value={newMediaCaption}
                onChange={(e) => setNewMediaCaption(e.target.value)}
                className="rounded-xl h-10 text-xs sm:w-[200px]"
              />
              <Button type="button" onClick={handleAddUrlMedia} className="rounded-xl h-10 text-xs font-bold">
                <Plus className="h-3.5 w-3.5 mr-1" /> Add
              </Button>
            </div>

            <div className="space-y-3">
              {mediaList.map((m, idx) => (
                <div
                  key={m.id}
                  className={`flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl border transition-all ${
                    m.isPrimary ? 'border-emerald-500 bg-emerald-50/30 shadow-xs' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-3 w-full sm:w-auto">
                    <div className="relative h-14 w-20 rounded-lg overflow-hidden bg-slate-100 shrink-0 border border-slate-200">
                      {m.type === 'video' ? (
                        <div className="h-full w-full flex items-center justify-center bg-slate-900 text-white">
                          <Video className="h-6 w-6 text-emerald-500" />
                        </div>
                      ) : (
                        <img src={m.url} alt={m.caption} className="h-full w-full object-cover" />
                      )}
                      <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] font-bold px-1 rounded">
                        #{m.order}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={m.caption}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMediaList((prev) => prev.map((item) => (item.id === m.id ? { ...item, caption: val } : item)));
                          }}
                          placeholder="Caption..."
                          className="h-7 text-xs rounded-lg font-medium"
                        />
                        {m.isPrimary && (
                          <Badge className="bg-emerald-600 text-white text-[10px] shrink-0">Primary</Badge>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1 truncate">
                        {m.type === 'video' ? 'Walkthrough Video' : 'High-Res Image'} • {m.fileName || m.url}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSetPrimaryMedia(m.id)}
                      disabled={m.isPrimary}
                      className="h-8 text-[11px] font-semibold text-emerald-700"
                    >
                      <Star className="h-3.5 w-3.5 mr-1" />
                      {m.isPrimary ? 'Primary' : 'Make Primary'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === 0}
                      onClick={() => handleMoveMedia(idx, 'up')}
                      className="h-8 w-8 text-slate-500"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={idx === mediaList.length - 1}
                      onClick={() => handleMoveMedia(idx, 'down')}
                      className="h-8 w-8 text-slate-500"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteMedia(m.id)}
                      className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      {/* STEP 6: CONFIDENTIAL DOCUMENTS */}
      {currentStep === 6 && (
        <Card className="rounded-2xl border-slate-200/90 shadow-sm bg-white p-6 space-y-6">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-emerald-600" />
                <h2 className="text-lg font-bold text-slate-900">Title & Authority Documentation</h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Stored in access-controlled confidential vault. Only Verification Officers and authorized owners can inspect.
              </p>
            </div>
            <Badge variant="secondary" className="text-xs">
              {docList.length} Document{docList.length === 1 ? '' : 's'}
            </Badge>
          </div>

          <div className="space-y-4">
            {/* Dynamic Category & Listing-Type Document Guidance */}
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-xs text-emerald-950 space-y-2">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong>
                    Recommended for {categoryMeta.shortLabel} ({listingTypeMeta.shortLabel}):
                  </strong>{' '}
                  {recommendedDocs.guidance}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 pl-6">
                {recommendedDocs.types.map((recType) => {
                  const docMeta = DOCUMENT_CATEGORIES.find((d) => d.type === recType);
                  return (
                    <button
                      key={recType}
                      type="button"
                      onClick={() => setDocType(recType)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                        docType === recType
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-100/60'
                      }`}
                    >
                      + {docMeta?.label || recType}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Document Uploader */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="sm:col-span-1 space-y-1.5">
                <Label className="text-xs font-bold">Document Category</Label>
                <Select value={docType} onValueChange={(v: DocumentType) => setDocType(v)}>
                  <SelectTrigger className="rounded-xl h-10 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_CATEGORIES.map((c) => (
                      <SelectItem key={c.type} value={c.type}>
                        {c.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <Label className="text-xs font-bold">Attach File (.pdf, .jpg, .png)</Label>
                <div className="flex gap-2">
                  <label className="flex-1 cursor-pointer flex items-center justify-center gap-2 bg-white border border-slate-300 hover:border-slate-400 text-slate-700 font-semibold text-xs px-3 py-2 rounded-xl">
                    <FileUp className="h-3.5 w-3.5 text-emerald-600" />
                    Browse Confidential File
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.webp"
                      className="hidden"
                      onChange={handleDocFileUpload}
                    />
                  </label>
                  <Input
                    placeholder="or File Reference..."
                    value={docFileName}
                    onChange={(e) => setDocFileName(e.target.value)}
                    className="h-10 text-xs rounded-xl flex-1"
                  />
                  <Button
                    type="button"
                    onClick={handleAddManualDoc}
                    className="rounded-xl h-10 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white"
                  >
                    Add
                  </Button>
                </div>
              </div>
            </div>

            {/* Document List */}
            <div className="space-y-3">
              {docList.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between p-3.5 rounded-xl border border-slate-200 bg-white"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-200">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">{d.fileName}</span>
                        <Badge
                          variant="outline"
                          className="text-[10px] font-semibold border-emerald-200 text-emerald-800 bg-emerald-50/50"
                        >
                          {d.type}
                        </Badge>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {d.sizeBytes ? `${(d.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : 'Secured in Vault'} • Access: Confidential
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteDoc(d.id)}
                      className="h-8 w-8 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      {/* STEP 7: REVIEW & PREVIEW */}
      {currentStep === 7 && (
        <Card className="rounded-2xl border-slate-200/90 shadow-sm bg-white p-6 space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-slate-900">Review & Pre-Submission Audit</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Verify that all category-specific data and legal titles are attached before queue submission.
            </p>
          </div>

          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    <Badge className="bg-slate-900 text-white font-semibold text-[10px]">
                      {categoryMeta.shortLabel}
                    </Badge>
                    <Badge variant="outline" className="text-[10px] font-bold border-slate-300 text-slate-800 bg-white">
                      {propertyType}
                    </Badge>
                    <Badge className="bg-emerald-600 text-white font-semibold text-[10px]">
                      {listingTypeMeta.shortLabel}
                    </Badge>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{title || 'Untitled Property'}</h3>
                  <p className="text-xs text-slate-500 mt-0.5 flex items-center">
                    <MapPin className="h-3.5 w-3.5 mr-1 text-emerald-600 shrink-0" />
                    {[address, area, city, state].filter(Boolean).join(', ') || 'Location pending'}
                  </p>
                </div>
                <div className="sm:text-right">
                  <span className="text-lg font-bold tabular-nums text-slate-900">
                    {formatCurrency(Number(price || 0), listingTypeMeta.badgeLabel, priceUnit)}
                  </span>
                  <p className="text-[10px] tabular-nums text-slate-500">
                    {pricingLabels.totalOutlayLabel}: ₦{calculatedTotalUpfront.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1">
                <span className="text-xs font-bold text-slate-700">{categoryMeta.shortLabel} Specs</span>
                <p className="text-xs text-slate-900 font-semibold">
                  {formatPropertySpecsSummary(previewPropertySnapshot)}
                </p>
                <p className="text-[10px] text-slate-400">
                  {selectedFeatures.length} features • {intendedUse} use
                </p>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1">
                <span className="text-xs font-bold text-slate-700">Media Gallery</span>
                <p className="text-xs text-slate-900 font-semibold">{mediaList.length} Items attached</p>
                <p className="text-[10px] text-slate-400">Primary thumbnail selected</p>
              </div>

              <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1">
                <span className="text-xs font-bold text-slate-700">Title Documentation</span>
                <p className="text-xs text-slate-900 font-semibold">{docList.length} Confidential docs</p>
                <p className="text-[10px] text-emerald-700 font-medium">Ready for officer review</p>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* STEP 8: SUBMIT */}
      {currentStep === 8 && (
        <Card className="rounded-2xl border-slate-200/90 shadow-sm bg-white p-6 space-y-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-slate-900">Submission & Verification Protocol</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Choose between keeping this {propertyType.toLowerCase()} listing in draft or dispatching to the audit queue.
            </p>
            {pinReadiness}
          </div>

          <div className="space-y-6">
            <div className="p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                <h3 className="text-sm font-bold text-emerald-950">Verification Queue Routing Protocol</h3>
              </div>
              <ul className="text-xs text-emerald-950 space-y-2 list-disc list-inside">
                <li>
                  Submitting changes listing status strictly to <strong>SUBMITTED</strong> ({categoryMeta.shortLabel} • {listingTypeMeta.shortLabel}).
                </li>
                <li>The listing is <strong>NOT automatically verified</strong> upon submission.</li>
                <li>
                  An administrator or certified verification officer will review legal title proofs, conduct GIS cross-checks, and dispatch field inspectors.
                </li>
                <li>
                  Once all 6 audit parameters pass, the property will receive the Verified Trust Badge and go live on the public marketplace.
                </li>
              </ul>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleSaveOrSubmit(false)}
                disabled={isSubmitting}
                className="h-14 rounded-2xl border-slate-300 font-bold text-sm text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-2"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Save as Draft (Status: DRAFT)
              </Button>

              <Button
                type="button"
                onClick={() => handleSaveOrSubmit(true)}
                disabled={isSubmitting}
                className="h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 font-semibold text-sm text-white shadow-xs flex items-center justify-center gap-2"
              >
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Submit for Review (Status: SUBMITTED)
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Bottom Step Navigation Controls */}
      <div className="flex items-center justify-between gap-2 pt-4">
        <Button
          type="button"
          variant="outline"
          onClick={goToPrevStep}
          disabled={currentStep === 1 || isSubmitting}
          className="rounded-xl px-3 sm:px-5 h-11 text-xs font-bold border-slate-300 min-w-0"
        >
          <ChevronLeft className="h-4 w-4 mr-0.5 sm:mr-1 shrink-0" />
          <span className="truncate">
            Previous<span className="hidden xs:inline"> Step</span>
          </span>
        </Button>

        {currentStep < 8 ? (
          <Button
            type="button"
            onClick={goToNextStep}
            className="rounded-xl px-4 sm:px-6 h-11 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white shadow-xs min-w-0"
          >
            <span className="truncate">
              Next<span className="hidden xs:inline"> Step</span>
            </span>
            <ChevronRight className="h-4 w-4 ml-0.5 sm:ml-1 shrink-0" />
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => handleSaveOrSubmit(true)}
            disabled={isSubmitting}
            className="rounded-xl px-4 sm:px-6 h-11 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs min-w-0"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1 shrink-0" />
            ) : (
              <Send className="h-4 w-4 mr-1 shrink-0" />
            )}
            <span className="truncate">
              Submit<span className="hidden xs:inline"> for Review</span>
            </span>
          </Button>
        )}
      </div>
    </div>
  );
}

export default function AddPropertyPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto py-20 text-center">
          <Loader2 className="h-10 w-10 animate-spin text-emerald-600 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-slate-800">Loading Add Property Flow...</h2>
        </div>
      }
    >
      <AddPropertyWizard />
    </Suspense>
  );
}
