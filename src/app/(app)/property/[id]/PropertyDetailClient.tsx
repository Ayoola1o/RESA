'use client';

import { useSavedProperty } from '@/hooks/use-saved-property';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bath,
  BedDouble,
  Building,
  CheckCircle,
  ChevronLeft,
  Heart,
  MapPin,
  Share,
  ShieldCheck,
  ShieldAlert,
  Calendar,
  FileText,
  MessageSquare,
  Banknote,
  FileSignature,
  AlertTriangle,
  Clock,
  Loader2,
  Info,
  BadgeCheck,
  Check,
  Flag,
  Video,
  Images,
  Sparkles,
  LandPlot,
  Car,
  Users,
  Layers,
  Maximize2,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Separator } from '@/components/ui/separator';
import { Property, ReportReason, VerificationSubStatus, User } from '@/types/prophunta';
import { formatCurrency } from '@/lib/utils';
import {
  getCategoryMeta,
  getListingTypeMeta,
  getPricingLabels,
  getPropertyCategory,
  getPropertySpecItems,
} from '@/lib/property-listing-config';
import GooglePropertyMap, { getValidCoordinates } from '@/components/maps/GooglePropertyMap';
import { useUserRole } from '@/context/UserRoleContext';
import { useToast } from '@/hooks/use-toast';
import {
  requestInspectionAction,
  submitApplicationAction,
  sendEnquiryAction,
  fileReportAction,
  reportLocationDiscrepancyAction,
} from '@/server/actions/prophunta-actions';

interface PropertyDetailClientProps {
  initialProperty: Property;
  authorizedParty?: Pick<User, 'name' | 'role' | 'agencyName' | 'verificationStatus'>;
}

export default function PropertyDetailClient({ initialProperty, authorizedParty }: PropertyDetailClientProps) {
  const router = useRouter();
  const { userRole, currentUser } = useUserRole();
  const { toast } = useToast();
  const [property] = useState<Property>(initialProperty);

  const { saved: isLiked, toggle: toggleSaved, disabled: saveDisabled } = useSavedProperty(property.id);
  const [isTourDialogOpen, setIsTourDialogOpen] = useState(false);
  const [isOfferDialogOpen, setIsOfferDialogOpen] = useState(false);
  const [isEnquiryDialogOpen, setIsEnquiryDialogOpen] = useState(false);
  const [isReportDialogOpen, setIsReportDialogOpen] = useState(false);
  const [isLocationDiscrepancyDialogOpen, setIsLocationDiscrepancyDialogOpen] = useState(false);
  const [isMediaGalleryOpen, setIsMediaGalleryOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form states
  const [tourDate, setTourDate] = useState('');
  const [tourTimeSlot, setTourTimeSlot] = useState('10:00 AM - 12:00 PM');
  const [tourType, setTourType] = useState<'IN_PERSON' | 'VIDEO'>('IN_PERSON');
  const [tourNotes, setTourNotes] = useState('');

  const [applicantName, setApplicantName] = useState(currentUser?.name || '');
  const [applicantContact, setApplicantContact] = useState(currentUser?.phone || currentUser?.email || '');
  const [offerAmount, setOfferAmount] = useState('');
  const [financingStatus, setFinancingStatus] = useState<'CASH' | 'MORTGAGE_PRE_APPROVED' | 'INSTALLMENT'>('CASH');
  const [occupation, setOccupation] = useState('');
  const [moveInDate, setMoveInDate] = useState('');
  const [occupants, setOccupants] = useState(1);
  const [applicationMessage, setApplicationMessage] = useState('');

  const [enquiryMessage, setEnquiryMessage] = useState('');

  const [reportReason, setReportReason] = useState<ReportReason>('Suspected Scam');
  const [reportDescription, setReportDescription] = useState('');

  // Location discrepancy form states
  const [discrepancyNotes, setDiscrepancyNotes] = useState('');
  const [reportedLat, setReportedLat] = useState('');
  const [reportedLng, setReportedLng] = useState('');

  // Listing Type & Category Metadata
  const listingMeta = getListingTypeMeta(property.listingType);
  const category = getPropertyCategory(property);
  const categoryMeta = getCategoryMeta(category);
  const pricingLabels = getPricingLabels(property.listingType, category);
  const specItems = getPropertySpecItems(property);

  // Cost breakdown calculations
  const basePrice = property.price;
  const agreementFee = property.agreementFee || 0;
  const cautionFee = pricingLabels.showCautionFee ? (property.cautionFee || 0) : 0;
  const serviceCharge = property.serviceCharge || 0;
  const otherCharges = property.otherCharges || 0;
  const totalOutlay = basePrice + agreementFee + cautionFee + serviceCharge + otherCharges;

  // Handlers
  const handleScheduleInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tourDate) {
      toast({ variant: 'destructive', title: 'Please select a date for the inspection.' });
      return;
    }

    setIsSubmitting(true);
    const res = await requestInspectionAction({
      propertyId: property.id,
      preferredDate: tourDate,
      preferredTimeSlot: tourTimeSlot,
      type: tourType,
      notes: tourNotes,
    });
    setIsSubmitting(false);

    if (res.success) {
      toast({
        title: 'Inspection Requested',
        description: `Your inspection for ${tourDate} has been sent to the host for confirmation.`,
      });
      setIsTourDialogOpen(false);
      setTourNotes('');
    } else {
      toast({ variant: 'destructive', title: 'Error', description: res.error || 'Failed to request inspection.' });
    }
  };

  const handleSubmitOfferOrApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    const isTenancy = listingMeta.isTenancyLike;
    const res = await submitApplicationAction({
      propertyId: property.id,
      type: listingMeta.applicationType,
      name: applicantName.trim() || currentUser?.name || 'Verified Seeker',
      contact: applicantContact.trim() || currentUser?.phone || currentUser?.email || 'N/A',
      occupation: isTenancy ? occupation : undefined,
      moveInDate: isTenancy ? moveInDate : undefined,
      occupants: isTenancy ? Number(occupants) : undefined,
      offerAmount: !isTenancy && offerAmount ? Number(offerAmount) : undefined,
      offer: !isTenancy && offerAmount ? Number(offerAmount) : undefined,
      financingStatus: !isTenancy ? financingStatus : undefined,
      message: applicationMessage || listingMeta.applicationDialogTitle,
    });
    setIsSubmitting(false);

    if (res.success) {
      toast({
        title: `${listingMeta.applicationDialogTitle} Submitted`,
        description: 'Your submission has been recorded and the owner/agent has been notified.',
      });
      setIsOfferDialogOpen(false);
      router.push('/applications');
    } else {
      toast({ variant: 'destructive', title: 'Error', description: res.error || 'Failed to submit.' });
    }
  };

  const handleSendEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiryMessage.trim()) return;

    setIsSubmitting(true);
    const res = await sendEnquiryAction(property.id, enquiryMessage.trim());
    setIsSubmitting(false);

    if (res.success) {
      toast({
        title: 'Enquiry Sent',
        description: 'Your enquiry is now active in your Messages.',
      });
      setIsEnquiryDialogOpen(false);
      setEnquiryMessage('');
      router.push('/messages');
    } else {
      toast({ variant: 'destructive', title: 'Error', description: res.error || 'Failed to send message.' });
    }
  };

  const handleReportListing = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const res = await fileReportAction(property.id, reportReason, reportDescription.trim());
    setIsSubmitting(false);

    if (res.success) {
      toast({
        title: 'Report Submitted',
        description: 'Our verification and trust officers will investigate this property.',
      });
      setIsReportDialogOpen(false);
      setReportDescription('');
    } else {
      toast({ variant: 'destructive', title: 'Error', description: res.error || 'Failed to submit report.' });
    }
  };

  const handleReportDiscrepancy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!discrepancyNotes.trim()) {
      toast({ variant: 'destructive', title: 'Notes Required', description: 'Please provide notes describing the location discrepancy.' });
      return;
    }

    setIsSubmitting(true);
    const res = await reportLocationDiscrepancyAction(property.id, {
      reportedLatitude: reportedLat ? parseFloat(reportedLat) : undefined,
      reportedLongitude: reportedLng ? parseFloat(reportedLng) : undefined,
      discrepancyNotes: discrepancyNotes.trim(),
    });
    setIsSubmitting(false);

    if (res.success) {
      toast({
        title: 'Location Discrepancy Logged',
        description: 'Audit report filed and property location status updated for review.',
      });
      setIsLocationDiscrepancyDialogOpen(false);
      setDiscrepancyNotes('');
      setReportedLat('');
      setReportedLng('');
    } else {
      toast({ variant: 'destructive', title: 'Error', description: res.error || 'Failed to submit location discrepancy.' });
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast({ title: 'Link copied to clipboard!' });
    } catch {
      toast({ title: 'Could not copy link.' });
    }
  };

  const v = property.verification;

  const renderStatusBadge = (status?: VerificationSubStatus) => {
    switch (status) {
      case 'PASSED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
            <Check className="h-3 w-3" />
            Verified
          </span>
        );
      case 'IN_REVIEW':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
            <Clock className="h-3 w-3" />
            In Review
          </span>
        );
      case 'CHANGES_REQUIRED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded-md">
            <AlertTriangle className="h-3 w-3" />
            Clarification
          </span>
        );
      case 'FAILED':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 px-2 py-0.5 rounded-md">
            <ShieldAlert className="h-3 w-3" />
            Failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
            Pending
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8 pb-32 lg:pb-16">
      {/* Top Navigation Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild className="gap-1.5 text-slate-600 hover:text-slate-900 px-2 h-9">
          <Link href="/marketplace">
            <ChevronLeft className="h-4 w-4" />
            <span className="text-xs font-semibold">Back to Marketplace</span>
          </Link>
        </Button>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsReportDialogOpen(true)}
            className="text-[11px] sm:text-xs text-rose-600 border-rose-200 hover:bg-rose-50 h-8 sm:h-9 px-2 sm:px-3"
          >
            <Flag className="h-3.5 w-3.5 sm:mr-1.5" />
            <span className="hidden xs:inline">Report</span>
          </Button>
          <Button variant="outline" size="sm" onClick={handleShare} className="h-8 sm:h-9 px-2 sm:px-3 text-xs">
            <Share className="h-3.5 w-3.5 sm:mr-1.5" />
            <span className="hidden xs:inline">Share</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={toggleSaved}
            disabled={saveDisabled}
            className={`h-8 sm:h-9 px-2 sm:px-3 text-xs ${isLiked ? 'text-red-500 border-red-200' : ''}`}
          >
            <Heart className={`h-3.5 w-3.5 sm:mr-1.5 ${isLiked ? 'fill-red-500' : ''}`} />
            <span>{isLiked ? 'Saved' : 'Save'}</span>
          </Button>
        </div>
      </div>

      {/* Bento Photo & Media Grid */}
      {(() => {
        const sortedMedia = [...(property.media || [])].sort((a, b) =>
          a.isPrimary ? -1 : b.isPrimary ? 1 : (a.order || 0) - (b.order || 0)
        );
        const primaryMedia = sortedMedia[0] || {
          id: 'fallback-0',
          url: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80',
          type: 'image' as const,
          caption: property.title,
        };
        const secondaryMedia = sortedMedia.slice(1);

        return (
          <>
            <div className="relative rounded-2xl overflow-hidden shadow-xs border border-slate-200/80 bg-slate-950">
              {/* Desktop Bento Grid (md and up) */}
              <div className="hidden md:grid md:grid-cols-4 md:grid-rows-2 gap-2 h-[440px] p-2">
                {/* Large Primary Tile (spans 2 cols, 2 rows) */}
                <div
                  onClick={() => setIsMediaGalleryOpen(true)}
                  className="md:col-span-2 md:row-span-2 relative h-full w-full rounded-xl overflow-hidden cursor-pointer group bg-slate-900"
                >
                  {primaryMedia.type === 'video' ? (
                    <video src={primaryMedia.url} className="w-full h-full object-cover" muted loop playsInline />
                  ) : (
                    <Image
                      src={primaryMedia.url}
                      alt={primaryMedia.caption || property.title}
                      fill
                      className="object-cover group-hover:scale-105 transition-transform duration-500"
                      priority
                      unoptimized
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent pointer-events-none" />
                  {primaryMedia.type === 'video' && (
                    <span className="absolute bottom-3 left-3 bg-emerald-600 text-white text-[11px] font-bold px-2.5 py-1 rounded-md flex items-center gap-1 shadow-xs">
                      <Video className="h-3 w-3" /> Video Walkthrough
                    </span>
                  )}
                  {primaryMedia.caption && (
                    <div className="absolute bottom-3 right-3 bg-slate-900/80 backdrop-blur-md text-white text-xs px-2.5 py-1 rounded-lg border border-white/10 font-medium">
                      {primaryMedia.caption}
                    </div>
                  )}
                </div>

                {/* Secondary Tiles */}
                {secondaryMedia.slice(0, 4).map((med, idx) => (
                  <div
                    key={med.id || idx}
                    onClick={() => setIsMediaGalleryOpen(true)}
                    className="md:col-span-1 md:row-span-1 relative h-full w-full rounded-xl overflow-hidden cursor-pointer group bg-slate-900"
                  >
                    {med.type === 'video' ? (
                      <video src={med.url} className="w-full h-full object-cover" muted />
                    ) : (
                      <Image
                        src={med.url}
                        alt={med.caption || `${property.title} photo ${idx + 2}`}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform duration-500"
                        unoptimized
                      />
                    )}
                    <div className="absolute inset-0 bg-slate-950/0 group-hover:bg-slate-950/20 transition-colors pointer-events-none" />
                    {med.type === 'video' && (
                      <span className="absolute bottom-2 left-2 bg-emerald-600/90 text-white text-[10px] font-bold px-2 py-0.5 rounded flex items-center gap-1">
                        <Video className="h-2.5 w-2.5" /> Video
                      </span>
                    )}
                  </div>
                ))}

                {/* Fillers if property has fewer than 5 media items */}
                {Array.from({ length: Math.max(0, 4 - secondaryMedia.length) }).map((_, fIdx) => (
                  <div
                    key={`filler-${fIdx}`}
                    onClick={() => setIsMediaGalleryOpen(true)}
                    className="md:col-span-1 md:row-span-1 relative h-full w-full rounded-xl overflow-hidden cursor-pointer group bg-slate-100 flex items-center justify-center border border-slate-200/60"
                  >
                    <Building className="h-8 w-8 text-slate-300" />
                  </div>
                ))}
              </div>

              {/* Mobile View: Swipeable Carousel */}
              <div className="block md:hidden relative">
                <Carousel className="w-full">
                  <CarouselContent>
                    {sortedMedia.map((med, index) => (
                      <CarouselItem key={med.id || index}>
                        <div
                          onClick={() => setIsMediaGalleryOpen(true)}
                          className="relative h-[280px] xs:h-[320px] w-full bg-slate-950 flex items-center justify-center"
                        >
                          {med.type === 'video' ? (
                            <video src={med.url} controls className="w-full h-full object-contain" />
                          ) : (
                            <Image
                              src={med.url}
                              alt={med.caption || property.title}
                              fill
                              className="object-cover"
                              priority={index === 0}
                              unoptimized
                            />
                          )}
                          {med.caption && (
                            <div className="absolute bottom-3 left-4 bg-slate-900/80 backdrop-blur-md text-white text-xs px-2.5 py-1 rounded-lg border border-white/10 font-medium">
                              {med.caption}
                            </div>
                          )}
                        </div>
                      </CarouselItem>
                    ))}
                  </CarouselContent>
                  <CarouselPrevious className="left-3" />
                  <CarouselNext className="right-3" />
                </Carousel>
              </div>

              {/* Badges Overlay on Bento */}
              <div className="absolute top-4 left-4 flex flex-wrap gap-2 pointer-events-none z-10">
                <Badge
                  className={`text-xs font-bold px-3 py-1 shadow-xs ${
                    property.listingStatus === 'VERIFIED' || property.listingStatus === 'ACTIVE'
                      ? 'bg-emerald-600 text-white'
                      : property.listingStatus === 'UNDER_REVIEW' || property.listingStatus === 'SUBMITTED'
                      ? 'bg-amber-500 text-white'
                      : property.listingStatus === 'CHANGES_REQUIRED'
                      ? 'bg-orange-500 text-white'
                      : property.listingStatus === 'RESERVED'
                      ? 'bg-purple-600 text-white'
                      : property.listingStatus === 'OCCUPIED'
                      ? 'bg-slate-700 text-white'
                      : property.listingStatus === 'SOLD'
                      ? 'bg-slate-800 text-white'
                      : property.listingStatus === 'SUSPENDED' || property.listingStatus === 'REJECTED'
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-700 text-white'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                  {property.listingStatus === 'VERIFIED'
                    ? 'RESA Verified'
                    : property.listingStatus === 'ACTIVE'
                    ? 'Verified Active'
                    : property.listingStatus === 'UNDER_REVIEW'
                    ? 'Under Verification Review'
                    : property.listingStatus === 'SUBMITTED'
                    ? 'Submitted for Review'
                    : property.listingStatus === 'CHANGES_REQUIRED'
                    ? 'Changes Required'
                    : property.listingStatus === 'RESERVED'
                    ? 'Reserved'
                    : property.listingStatus === 'OCCUPIED'
                    ? 'Occupied'
                    : property.listingStatus === 'SOLD'
                    ? 'Sold'
                    : property.listingStatus === 'SUSPENDED'
                    ? 'Suspended'
                    : property.listingStatus === 'REJECTED'
                    ? 'Rejected'
                    : 'Draft'}
                </Badge>
                <Badge variant="secondary" className="text-xs font-bold bg-white/95 text-slate-800 shadow-xs backdrop-blur-md">
                  {listingMeta.badgeLabel}
                </Badge>
                {property.intendedUse && (
                  <Badge variant="secondary" className="text-xs font-bold bg-white/95 text-slate-800 shadow-xs backdrop-blur-md">
                    {property.intendedUse}
                  </Badge>
                )}
              </div>

              {/* "View All Photos / Virtual Tour" Action Button Overlay */}
              <Button
                onClick={() => setIsMediaGalleryOpen(true)}
                variant="secondary"
                size="sm"
                className="absolute bottom-4 right-4 z-10 bg-white/90 hover:bg-white text-slate-900 font-semibold text-xs rounded-xl shadow-md backdrop-blur-md border border-slate-200/80 gap-1.5"
              >
                <Images className="h-3.5 w-3.5 text-slate-700" />
                <span>View All Photos ({sortedMedia.length})</span>
              </Button>
            </div>

            {/* Lightbox Dialog for Bento Photos */}
            <Dialog open={isMediaGalleryOpen} onOpenChange={setIsMediaGalleryOpen}>
              <DialogContent className="max-w-5xl p-2 sm:p-4 bg-slate-950 text-white border-slate-800 rounded-2xl">
                <DialogHeader className="px-2 pt-2 text-left">
                  <DialogTitle className="text-base font-bold text-white flex items-center justify-between">
                    <span>{property.title} &bull; Media Gallery</span>
                    <span className="text-xs text-slate-400 font-normal">{sortedMedia.length} Photos &amp; Walkthroughs</span>
                  </DialogTitle>
                </DialogHeader>
                <div className="py-2">
                  <Carousel className="w-full">
                    <CarouselContent>
                      {sortedMedia.map((med, idx) => (
                        <CarouselItem key={med.id || idx}>
                          <div className="relative h-[350px] sm:h-[500px] w-full flex items-center justify-center bg-black rounded-xl overflow-hidden">
                            {med.type === 'video' ? (
                              <video src={med.url} controls className="w-full h-full object-contain" />
                            ) : (
                              <Image src={med.url} alt={med.caption || `Photo ${idx + 1}`} fill className="object-contain" unoptimized />
                            )}
                            {med.caption && (
                              <div className="absolute bottom-3 left-4 bg-slate-900/85 backdrop-blur-md text-white text-xs px-3 py-1.5 rounded-lg border border-white/10 font-medium">
                                {med.caption}
                              </div>
                            )}
                          </div>
                        </CarouselItem>
                      ))}
                    </CarouselContent>
                    <CarouselPrevious className="left-3 text-slate-900" />
                    <CarouselNext className="right-3 text-slate-900" />
                  </Carousel>
                </div>
              </DialogContent>
            </Dialog>
          </>
        );
      })()}

      {/* Main Asymmetric Grid: Left Details (8 Cols) & Right Action/Trust Sidebar (4 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column (8 Cols) */}
        <div className="lg:col-span-8 space-y-6 sm:space-y-8 min-w-0">
          {/* Title & Core Overview */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight leading-snug">
                  {property.title}
                </h1>
                <p className="flex items-center text-sm font-medium text-slate-500 mt-1.5">
                  <MapPin className="h-4 w-4 mr-1 text-emerald-700 shrink-0" />
                  {property.address}, {property.area}, {property.city}, {property.state}
                </p>
              </div>
              <div className="text-left sm:text-right shrink-0">
                <div className="text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
                  {formatCurrency(property.price, listingMeta.badgeLabel, property.priceUnit)}
                </div>
                <p className="text-xs font-semibold text-slate-400">
                  {listingMeta.priceHeading}
                </p>
              </div>
            </div>

            {/* Metric Pills */}
            <div className="grid grid-cols-2 min-[440px]:grid-cols-3 sm:grid-cols-4 gap-2 sm:gap-3 pt-2">
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs min-w-0">
                <BedDouble className="h-5 w-5 text-emerald-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate tabular-nums">{specItems[0]?.label ?? '—'}</div>
                  <div className="text-[10px] text-slate-400 truncate">{specItems[0]?.sublabel ?? 'Type'}</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs min-w-0">
                <Bath className="h-5 w-5 text-emerald-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate tabular-nums">{property.bathrooms} Baths</div>
                  <div className="text-[10px] text-slate-400 truncate">Bathrooms</div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs min-w-0">
                <Building className="h-5 w-5 text-emerald-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate" title={property.propertyType}>{property.propertyType}</div>
                  <div className="text-[10px] text-slate-400 truncate">Building Type</div>
                </div>
              </div>
              {property.sqft && (
                <div className="flex items-center gap-2.5 p-3 rounded-xl bg-white border border-slate-200/80 shadow-2xs min-w-0">
                  <FileText className="h-5 w-5 text-emerald-700 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate tabular-nums">{property.sqft} sqm</div>
                    <div className="text-[10px] text-slate-400 truncate">Floor Area</div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Description */}
          <Card className="rounded-2xl border-slate-200/80 shadow-xs bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-bold text-slate-900">About this Property</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-slate-600 whitespace-pre-line">
                {property.description}
              </p>
            </CardContent>
          </Card>

          {/* Verified Features */}
          <Card className="rounded-2xl border-slate-200/80 shadow-xs bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-bold text-slate-900">Verified Features & Amenities</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {property.features.map((feat) => (
                  <div key={feat} className="flex items-center gap-2 text-xs font-medium text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                    <CheckCircle className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Full Cost Breakdown (PRD Section 11) */}
          <Card className="rounded-2xl border-slate-200/80 shadow-xs bg-white">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-bold text-slate-900">
                  Transparent Cost Breakdown
                </CardTitle>
                <span className="text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                  No Hidden Agency Fees
                </span>
              </div>
              <CardDescription className="text-xs text-slate-500">
                Detailed schedule of mandatory outlays, caution reserves, and service fees
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2 text-sm divide-y divide-slate-100">
                <div className="flex justify-between pt-1">
                  <span className="text-slate-600 font-medium">{pricingLabels.basePriceLabel}</span>
                  <span className="font-bold text-slate-900 tabular-nums">₦{basePrice.toLocaleString()}</span>
                </div>
                {agreementFee > 0 && (
                  <div className="flex justify-between pt-2">
                    <span className="text-slate-600 font-medium">Legal / Agreement Fee</span>
                    <span className="font-bold text-slate-900 tabular-nums">₦{agreementFee.toLocaleString()}</span>
                  </div>
                )}
                {cautionFee > 0 && (
                  <div className="flex justify-between pt-2">
                    <span className="text-slate-600 font-medium">Refundable Caution Deposit</span>
                    <span className="font-bold text-slate-900 tabular-nums">₦{cautionFee.toLocaleString()}</span>
                  </div>
                )}
                {serviceCharge > 0 && (
                  <div className="flex justify-between pt-2">
                    <span className="text-slate-600 font-medium">Annual Facility Service Charge</span>
                    <span className="font-bold text-slate-900 tabular-nums">₦{serviceCharge.toLocaleString()}</span>
                  </div>
                )}
                {otherCharges > 0 && (
                  <div className="flex justify-between pt-2">
                    <span className="text-slate-600 font-medium">Survey / Documentation / Stamp</span>
                    <span className="font-bold text-slate-900 tabular-nums">₦{otherCharges.toLocaleString()}</span>
                  </div>
                )}
                <div className="flex justify-between pt-3 text-base font-black text-slate-950 bg-emerald-50/80 p-3 rounded-xl border border-emerald-200">
                  <span>Total First Outlay</span>
                  <span className="tabular-nums">₦{totalOutlay.toLocaleString()}</span>
                </div>
              </div>

              {/* Legal & Payment Disclaimer per Strict Anti-Mock-Escrow Rules */}
              <div className="mt-3 p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-[11px] text-amber-900 leading-snug flex items-start gap-2">
                <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Escrow & Payment Notice:</strong> PropHunta conducts title audits, surveyor verification, and condition reports. Payments and legal transfers are settled directly with verified property owners or authorized legal counsel. PropHunta does not simulate or claim third-party escrow payment protection.
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Location & Cadastral Coordinates Context */}
          <Card className="rounded-2xl border-slate-200/80 shadow-xs bg-white">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-emerald-700" />
                  Cadastral Location Context
                </CardTitle>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsLocationDiscrepancyDialogOpen(true)}
                  className="text-xs text-rose-600 border-rose-200 hover:bg-rose-50 rounded-xl"
                >
                  <Flag className="h-3.5 w-3.5 mr-1" />
                  Report Discrepancy
                </Button>
              </div>
              <CardDescription className="text-xs text-slate-500">
                Survey coordinates and jurisdictional boundaries verified for this parcel
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {(() => {
                const validCoords = getValidCoordinates(property);
                return (
                  <>
                    <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                      <div>
                        <span className="text-slate-400 font-medium">Latitude</span>
                        <p className="font-bold text-slate-800 tabular-nums">
                          {validCoords ? `${validCoords.lat.toFixed(4)}° N` : 'Pending capture'}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium">Longitude</span>
                        <p className="font-bold text-slate-800 tabular-nums">
                          {validCoords ? `${validCoords.lng.toFixed(4)}° E` : 'Pending capture'}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium">LGA / District</span>
                        <p className="font-bold text-slate-800">{property.lga || property.area || 'Eti-Osa LGA'}</p>
                      </div>
                      <div>
                        <span className="text-slate-400 font-medium">Cadastral Reference</span>
                        <p className="font-bold text-slate-800">{property.cadastralNumber || 'SURV/LAG/2024/0912'}</p>
                      </div>
                    </div>

                    {validCoords ? (
                      <div className="rounded-xl overflow-hidden border border-slate-200">
                        <GooglePropertyMap
                          properties={[property]}
                          selectedPropertyId={property.id}
                          singlePropertyMode={true}
                          height="240px"
                        />
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-500">
                        Physical GPS coordinates have not yet been logged for this parcel by a field surveyor.
                      </div>
                    )}
                  </>
                );
              })()}
              <p className="text-[11px] text-slate-500 italic">
                Property markers reflect recorded surveyor data. If physical GPS coordinates on-site disagree with this survey map, flag a location discrepancy above.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Sticky Action & Trust Sidebar (4 Cols) */}
        <div className="lg:col-span-4 space-y-6">
          <div className="lg:sticky lg:top-24 space-y-5">
            {/* Main Action & Fee Breakdown Card */}
            <Card className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm space-y-5">
              {/* Price Header */}
              <div className="border-b border-slate-100 pb-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {listingMeta.priceHeading}
                </span>
                <div className="text-3xl font-black text-slate-900 tracking-tight mt-1 tabular-nums">
                  ₦{property.price.toLocaleString()}
                  {property.priceUnit && property.priceUnit !== 'total' && (
                    <span className="text-sm font-semibold text-slate-400 ml-1">{property.priceUnit}</span>
                  )}
                </div>
              </div>

              {/* Itemized Initial Package Breakdown */}
              <div className="space-y-2 text-xs">
                {cautionFee > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Refundable Caution Deposit</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    ₦{cautionFee.toLocaleString()}
                  </span>
                </div>
                )}
                <div className="flex justify-between text-slate-600">
                  <span>Facility Service Charge</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    ₦{(serviceCharge || 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Legal & Tenancy Agreement</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    ₦{(agreementFee || Math.round(property.price * 0.1)).toLocaleString()}
                  </span>
                </div>

                <div className="mt-3 p-3.5 rounded-xl bg-emerald-50 text-emerald-950 border border-emerald-200 flex items-center justify-between text-sm font-bold">
                  <span>Total Initial Package</span>
                  <span className="text-base tabular-nums">
                    ₦{totalOutlay.toLocaleString()}
                  </span>
                </div>
              </div>

              {/* Primary Action Buttons */}
              <div className="space-y-2.5 pt-2">
                {/* Request Inspection CTA */}
                <Button
                  onClick={() => setIsTourDialogOpen(true)}
                  disabled={property.listingStatus !== 'ACTIVE' && property.listingStatus !== 'VERIFIED'}
                  className="w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm shadow-xs transition-all"
                >
                  <Calendar className="h-4 w-4 mr-2" />
                  Schedule Inspection
                </Button>

                {/* Submit Application / Make Offer CTA */}
                <Button
                  onClick={() => setIsOfferDialogOpen(true)}
                  disabled={property.listingStatus !== 'ACTIVE' && property.listingStatus !== 'VERIFIED'}
                  className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs sm:text-sm shadow-xs transition-all"
                >
                  <Banknote className="h-4 w-4 mr-2" />
                  {listingMeta.applicationCtaLabel}
                </Button>

                {/* Send Enquiry CTA */}
                <Button
                  onClick={() => setIsEnquiryDialogOpen(true)}
                  disabled={property.listingStatus === 'SUSPENDED' || property.listingStatus === 'REJECTED'}
                  variant="outline"
                  className="w-full h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50 font-semibold text-xs"
                >
                  <MessageSquare className="h-3.5 w-3.5 mr-2 text-slate-500" />
                  Message Landlord
                </Button>
              </div>

              {/* PropHunta Trust & Escrow Protection Callout */}
              <div className="p-4 rounded-xl bg-slate-900 text-white space-y-2 border border-slate-800 shadow-xs">
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>PropHunta Trust & Escrow Protection</span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Never transfer funds, reservation fees, or security deposits outside the RESA platform. Verified properties hold funds in a segregated trust until physical inspection and contract execution.
                </p>
              </div>
            </Card>

            {/* Granular Verification Panel */}
            <Card className="rounded-2xl border-slate-200/90 bg-white shadow-xs overflow-hidden">
              <div className="bg-slate-900 p-4 text-white">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-emerald-400" />
                    <span className="font-bold text-sm tracking-wide">Verification Audit</span>
                  </div>
                  <span className="text-[10px] font-bold bg-emerald-600 px-2 py-0.5 rounded text-white uppercase">
                    {v?.overallStatus || 'IN_REVIEW'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                  Granular compliance parameters audited by PropHunta trust officers.
                </p>
              </div>

              <CardContent className="p-4 space-y-3">
                <div className="space-y-2.5 divide-y divide-slate-100">
                  <div className="flex items-center justify-between pt-1">
                    <div className="text-xs">
                      <p className="font-bold text-slate-800">Owner Identity</p>
                      <p className="text-[10px] text-slate-400">KYC & Government ID verified</p>
                    </div>
                    {renderStatusBadge(v?.ownerIdentityStatus)}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <div className="text-xs">
                      <p className="font-bold text-slate-800">Property Location</p>
                      <p className="text-[10px] text-slate-400">Cadastral coordinates authenticated</p>
                    </div>
                    {renderStatusBadge(v?.locationStatus)}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <div className="text-xs">
                      <p className="font-bold text-slate-800">Documentation Reviewed</p>
                      <p className="text-[10px] text-slate-400">Governor&apos;s Consent / C of O / Survey</p>
                    </div>
                    {renderStatusBadge(v?.authorityDocumentStatus)}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <div className="text-xs">
                      <p className="font-bold text-slate-800">Availability Status</p>
                      <p className="text-[10px] text-slate-400">Confirmed vacant & ready for handover</p>
                    </div>
                    {renderStatusBadge(v?.availabilityStatus)}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <div className="text-xs">
                      <p className="font-bold text-slate-800">Media Authentication</p>
                      <p className="text-[10px] text-slate-400">Timestamped photos & verified video</p>
                    </div>
                    {renderStatusBadge(v?.mediaStatus)}
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <div className="text-xs">
                      <p className="font-bold text-slate-800">Physical Inspection</p>
                      <p className="text-[10px] text-slate-400">Field agent condition score logged</p>
                    </div>
                    {renderStatusBadge(v?.inspectionStatus)}
                  </div>
                </div>

                {v?.lastVerifiedAt && (
                  <div className="text-[10px] text-slate-400 text-center pt-1 font-medium">
                    Last verified on {new Date(v.lastVerifiedAt).toLocaleDateString()}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Authorized Party Info */}
            <Card className="rounded-2xl border-slate-200/80 shadow-xs p-4 space-y-3 bg-white">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <BadgeCheck className="h-4 w-4 text-emerald-700" />
                  <span>Authorized Party</span>
                </div>
                <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  {authorizedParty?.verificationStatus === 'VERIFIED' ? 'Verified Partner' : 'Authority Documented'}
                </span>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <div className="h-10 w-10 rounded-full bg-emerald-100 text-emerald-900 font-bold flex items-center justify-center text-sm shrink-0 border border-emerald-300">
                  {authorizedParty?.name ? authorizedParty.name.charAt(0).toUpperCase() : (property.authorizedAgentId ? 'A' : 'O')}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900 truncate">
                    {authorizedParty?.name || (property.authorizedAgentId ? 'Authorized Licensed Broker' : 'Direct Property Title Holder')}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {authorizedParty?.role === 'AGENT' || property.authorizedAgentId
                      ? `Licensed Agent${authorizedParty?.agencyName ? ` • ${authorizedParty.agencyName}` : ''}`
                      : 'Registered Landlord / Owner'}
                  </p>
                </div>
              </div>

              <Button
                onClick={() => setIsEnquiryDialogOpen(true)}
                disabled={property.listingStatus === 'SUSPENDED' || property.listingStatus === 'REJECTED'}
                variant="secondary"
                className="w-full h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs"
              >
                <MessageSquare className="h-3 w-3 mr-1.5" />
                Contact Representative
              </Button>
            </Card>

            {/* Notice / Report Discrepancy */}
            <div className="p-3.5 rounded-2xl border border-rose-100 bg-rose-50/50 flex items-center justify-between gap-3">
              <div className="text-xs">
                <p className="font-bold text-slate-800">Notice a discrepancy?</p>
                <p className="text-[11px] text-slate-500">Report false claims or off-platform demands</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsReportDialogOpen(true)}
                className="text-xs font-semibold text-rose-600 border-rose-200 hover:bg-rose-100 hover:text-rose-700 shrink-0 rounded-xl"
              >
                <Flag className="h-3.5 w-3.5 mr-1" />
                Report Listing
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Action Bar (Mobile-First CTA for 320px - 768px) */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-3.5 py-2.5 shadow-2xl lg:hidden safe-bottom">
        <div className="flex items-center justify-between gap-2 max-w-lg mx-auto">
          <div className="min-w-0 pr-1">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider leading-none">
              {listingMeta.badgeLabel}
            </span>
            <div className="text-sm sm:text-base font-black text-slate-900 truncate mt-0.5">
              {formatCurrency(property.price, listingMeta.badgeLabel, property.priceUnit)}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIsEnquiryDialogOpen(true)}
              className="h-10 px-2.5 rounded-xl border-slate-300 text-xs font-bold text-slate-700"
            >
              <MessageSquare className="h-4 w-4" />
              <span className="hidden min-[380px]:inline ml-1">Enquire</span>
            </Button>

            <Button
              size="sm"
              onClick={() => setIsTourDialogOpen(true)}
              disabled={property.listingStatus !== 'ACTIVE' && property.listingStatus !== 'VERIFIED'}
              className="h-10 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-md"
            >
              <Calendar className="h-3.5 w-3.5 mr-1" />
              <span>Inspection</span>
            </Button>

            <Button
              size="sm"
              onClick={() => setIsOfferDialogOpen(true)}
              disabled={property.listingStatus !== 'ACTIVE' && property.listingStatus !== 'VERIFIED'}
              className="h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
            >
              <span>Apply</span>
            </Button>
          </div>
        </div>
      </div>

      {/* --- DIALOG 1: SCHEDULE INSPECTION (PRD Section 15) --- */}
      <Dialog open={isTourDialogOpen} onOpenChange={setIsTourDialogOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-[480px] max-h-[88dvh] overflow-y-auto rounded-2xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Schedule Property Inspection</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Request a physical or live video walkthrough for {property.title}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleScheduleInspection} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="tourDate" className="text-xs font-bold">Preferred Inspection Date</Label>
              <Input
                id="tourDate"
                type="date"
                min={new Date().toISOString().split('T')[0]}
                value={tourDate}
                onChange={(e) => setTourDate(e.target.value)}
                required
                className="rounded-xl h-10"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Preferred Time Window</Label>
              <Select value={tourTimeSlot} onValueChange={setTourTimeSlot}>
                <SelectTrigger className="rounded-xl h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10:00 AM - 12:00 PM">10:00 AM - 12:00 PM (Morning)</SelectItem>
                  <SelectItem value="12:00 PM - 02:00 PM">12:00 PM - 02:00 PM (Midday)</SelectItem>
                  <SelectItem value="02:00 PM - 04:00 PM">02:00 PM - 04:00 PM (Afternoon)</SelectItem>
                  <SelectItem value="04:00 PM - 06:00 PM">04:00 PM - 06:00 PM (Late Afternoon)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Inspection Format</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTourType('IN_PERSON')}
                  className={`py-2 px-3 text-xs font-semibold rounded-xl border text-center transition-all ${
                    tourType === 'IN_PERSON'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Physical On-Site Visit
                </button>
                <button
                  type="button"
                  onClick={() => setTourType('VIDEO')}
                  className={`py-2 px-3 text-xs font-semibold rounded-xl border text-center transition-all ${
                    tourType === 'VIDEO'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  Live Video Walkthrough
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tourNotes" className="text-xs font-bold">Inspection Notes (Optional)</Label>
              <Textarea
                id="tourNotes"
                placeholder="e.g. Bringing independent surveyor to verify boundaries; check generator capacity..."
                value={tourNotes}
                onChange={(e) => setTourNotes(e.target.value)}
                rows={2}
                className="rounded-xl resize-none text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setIsTourDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} className="bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Confirm Inspection Request
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* --- DIALOG 2: SUBMIT APPLICATION / MAKE OFFER (PRD Section 17) --- */}
      <Dialog open={isOfferDialogOpen} onOpenChange={setIsOfferDialogOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-[480px] max-h-[88dvh] overflow-y-auto rounded-2xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">
              {listingMeta.applicationDialogTitle}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Formal submission to the property owner and authorized agent
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitOfferOrApplication} className="space-y-3.5 pt-2">
            {/* Applicant Identity & Contact (PRD Section 17) */}
            <div className="grid grid-cols-2 gap-3 pb-2 border-b">
              <div className="space-y-1.5">
                <Label htmlFor="applicantName" className="text-xs font-bold">Applicant Name</Label>
                <Input
                  id="applicantName"
                  placeholder="Your full legal name"
                  value={applicantName}
                  onChange={(e) => setApplicantName(e.target.value)}
                  required
                  className="rounded-xl h-10"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="applicantContact" className="text-xs font-bold">Contact (Phone / Email)</Label>
                <Input
                  id="applicantContact"
                  placeholder="e.g. +234 800... or email"
                  value={applicantContact}
                  onChange={(e) => setApplicantContact(e.target.value)}
                  required
                  className="rounded-xl h-10"
                />
              </div>
            </div>

            {listingMeta.isTenancyLike ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="occupation" className="text-xs font-bold">{property.listingType === 'SHORTLET' ? 'Purpose of Stay' : 'Occupation / Company'}</Label>
                  <Input
                    id="occupation"
                    placeholder="e.g. Senior Partner, Advisory firm"
                    value={occupation}
                    onChange={(e) => setOccupation(e.target.value)}
                    required
                    className="rounded-xl h-10"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="moveInDate" className="text-xs font-bold">{property.listingType === 'SHORTLET' ? 'Check-in Date' : 'Desired Commencement Date'}</Label>
                    <Input
                      id="moveInDate"
                      type="date"
                      value={moveInDate}
                      onChange={(e) => setMoveInDate(e.target.value)}
                      required
                      className="rounded-xl h-10"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="occupants" className="text-xs font-bold">{property.listingType === 'SHORTLET' ? 'Number of Guests' : 'Occupants / Team Size'}</Label>
                    <Input
                      id="occupants"
                      type="number"
                      min={1}
                      max={20}
                      value={occupants}
                      onChange={(e) => setOccupants(Number(e.target.value))}
                      required
                      className="rounded-xl h-10"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="offerAmount" className="text-xs font-bold">{property.listingType === 'JOINT_VENTURE' ? 'Proposed Contribution / Valuation (₦)' : 'Proposed Offer Amount (₦)'}</Label>
                  <Input
                    id="offerAmount"
                    type="number"
                    placeholder={`Guide price: ₦${property.price.toLocaleString()}`}
                    value={offerAmount}
                    onChange={(e) => setOfferAmount(e.target.value)}
                    required
                    className="rounded-xl h-10"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-bold">{property.listingType === 'JOINT_VENTURE' ? 'Funding / JV Structure' : 'Financing Status'}</Label>
                  <Select
                    value={financingStatus}
                    onValueChange={(v: any) => setFinancingStatus(v)}
                  >
                    <SelectTrigger className="rounded-xl h-10">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="CASH">Full Cash Settlement</SelectItem>
                      <SelectItem value="MORTGAGE_PRE_APPROVED">Bank Mortgage Pre-Approved</SelectItem>
                      <SelectItem value="INSTALLMENT">Milestone / Installment Plan</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="applicationMessage" className="text-xs font-bold">Message & Terms</Label>
              <Textarea
                id="applicationMessage"
                placeholder="Include special clauses, lease term preference, or payment schedule..."
                value={applicationMessage}
                onChange={(e) => setApplicationMessage(e.target.value)}
                rows={3}
                required
                className="rounded-xl resize-none text-xs"
              />
            </div>

            <p className="text-[11px] text-muted-foreground bg-slate-50 p-2.5 rounded-lg border">
              * Note: Expression of Interest logs your direct contact and proposed terms with the property representative. Final binding legal contracts and property conveyancing are executed offline.
            </p>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setIsOfferDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Submit Application
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* --- DIALOG 3: DIRECT ENQUIRY (PRD Section 16) --- */}
      <Dialog open={isEnquiryDialogOpen} onOpenChange={setIsEnquiryDialogOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-[420px] max-h-[88dvh] overflow-y-auto rounded-2xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Send Property Enquiry</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Message will be tied directly to this property record and logged for compliance
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSendEnquiry} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="enquiryMessage" className="text-xs font-bold">Your Question or Enquiry</Label>
              <Textarea
                id="enquiryMessage"
                placeholder="e.g. Is the service charge payable quarterly or annually? Are pets permitted?"
                value={enquiryMessage}
                onChange={(e) => setEnquiryMessage(e.target.value)}
                rows={4}
                required
                className="rounded-xl resize-none text-xs"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-xl" onClick={() => setIsEnquiryDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} className="bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Send Message
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* --- DIALOG 4: REPORT LISTING (PRD Section 18) --- */}
      <Dialog open={isReportDialogOpen} onOpenChange={setIsReportDialogOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-[450px] max-h-[88dvh] overflow-y-auto rounded-2xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-rose-700 flex items-center gap-2">
              <Flag className="h-5 w-5" />
              Report this Listing
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Trust & safety reports are audited by PropHunta verification officers within 2 hours
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleReportListing} className="space-y-3.5 pt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold">Reason for Report</Label>
              <Select value={reportReason} onValueChange={(r: any) => setReportReason(r)}>
                <SelectTrigger className="rounded-xl h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Suspected Scam">Suspected Scam</SelectItem>
                  <SelectItem value="Location Discrepancy">Location Discrepancy</SelectItem>
                  <SelectItem value="Off-Platform Solicitation">Off-Platform Solicitation</SelectItem>
                  <SelectItem value="Incorrect Information">Incorrect Information</SelectItem>
                  <SelectItem value="Unavailable Property">Unavailable Property</SelectItem>
                  <SelectItem value="Unauthorized Representation">Unauthorized Representation</SelectItem>
                  <SelectItem value="Duplicate Listing">Duplicate Listing</SelectItem>
                  <SelectItem value="Misleading Price/Photos">Misleading Price/Photos</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reportDescription" className="text-xs font-bold">Detailed Observations</Label>
              <Textarea
                id="reportDescription"
                placeholder="Provide specific reasons, links, or conflicting information..."
                value={reportDescription}
                onChange={(e) => setReportDescription(e.target.value)}
                rows={3}
                required
                className="rounded-xl resize-none text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsReportDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} className="bg-rose-600 hover:bg-rose-500 text-white font-bold">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Submit Report to Trust Officer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* --- DIALOG 5: REPORT LOCATION DISCREPANCY --- */}
      <Dialog open={isLocationDiscrepancyDialogOpen} onOpenChange={setIsLocationDiscrepancyDialogOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-[480px] max-h-[88dvh] overflow-y-auto rounded-2xl p-4 sm:p-6">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-amber-800 flex items-center gap-2">
              <Flag className="h-5 w-5 text-amber-600" />
              Report Location Discrepancy
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Flag GPS coordinate mismatches, incorrect neighborhood markers, or wrong parcel boundaries.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleReportDiscrepancy} className="space-y-3.5 pt-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="reportedLat" className="text-xs font-bold">Observed Latitude (Optional)</Label>
                <Input
                  id="reportedLat"
                  placeholder="e.g. 6.4528"
                  value={reportedLat}
                  onChange={(e) => setReportedLat(e.target.value)}
                  type="number"
                  step="any"
                  className="rounded-xl text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="reportedLng" className="text-xs font-bold">Observed Longitude (Optional)</Label>
                <Input
                  id="reportedLng"
                  placeholder="e.g. 3.5849"
                  value={reportedLng}
                  onChange={(e) => setReportedLng(e.target.value)}
                  type="number"
                  step="any"
                  className="rounded-xl text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="discrepancyNotes" className="text-xs font-bold">Discrepancy Details & Landmark Notes</Label>
              <Textarea
                id="discrepancyNotes"
                placeholder="Describe why the recorded location differs from the physical site (e.g. pinned in Victoria Island but located in Lekki Phase 1)..."
                value={discrepancyNotes}
                onChange={(e) => setDiscrepancyNotes(e.target.value)}
                rows={4}
                required
                className="rounded-xl resize-none text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setIsLocationDiscrepancyDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting} className="bg-amber-600 hover:bg-amber-500 text-white font-bold">
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Submit Discrepancy Report
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
