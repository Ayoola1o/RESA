'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useUserRole } from '@/context/UserRoleContext';
import SeekerDashboard from '@/components/dashboards/SeekerDashboard';
import OwnerDashboard from '@/components/dashboards/OwnerDashboard';
import AgentDashboard from '@/components/dashboards/AgentDashboard';
import AdminDashboard from '@/components/dashboards/AdminDashboard';
import {
  Property,
  InspectionRequest,
  Application,
  PropertyEnquiry,
  ListingReport,
  AuditLog,
  User as UserType,
} from '@/types/prophunta';
import {
  getPropertiesAction,
  getAdminPropertiesAction,
  getUserPropertiesAction,
  getUserInspectionsAction,
  getUserApplicationsAction,
  getUserEnquiriesAction,
  getReportsAction,
  getAuditLogsAction,
  getUsersAction,
} from '@/server/actions/prophunta-actions';

export default function DashboardPage() {
  const { currentUser, role } = useUserRole();
  const activeRole = role;
  const isListingManager = activeRole === 'AGENT' || activeRole === 'OWNER';
  const verificationStatus = currentUser?.verificationStatus;
  const userName = currentUser?.name ? currentUser.name.split(' ')[0] : 'User';

  const [properties, setProperties] = useState<Property[]>([]);
  const [userProperties, setUserProperties] = useState<Property[]>([]);
  const [inspections, setInspections] = useState<InspectionRequest[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [enquiries, setEnquiries] = useState<PropertyEnquiry[]>([]);
  const [reports, setReports] = useState<ListingReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [allUsers, setAllUsers] = useState<UserType[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function loadData() {
      setLoading(true);
      setLoadFailed(false);
      try {
        const [allProps, userProps, inspData, appData, enqData] = await Promise.all([
          (isListingManager
            ? []
            : activeRole === 'ADMIN'
              ? getAdminPropertiesAction().catch(() => [])
              : getPropertiesAction()),
          (currentUser && isListingManager ? getUserPropertiesAction() : []),
          (currentUser ? getUserInspectionsAction() : []),
          (currentUser ? getUserApplicationsAction() : []),
          (currentUser ? getUserEnquiriesAction() : []),
        ]);

        if (!mounted) return;
        setProperties(allProps || []);
        setUserProperties(userProps || []);
        setInspections(inspData || []);
        setApplications(appData || []);
        setEnquiries(enqData || []);

        // Load admin specific data if admin role
        if (activeRole === 'ADMIN') {
          const [repData, auditData, usersData] = await Promise.all([
            getReportsAction().catch(() => []),
            getAuditLogsAction().catch(() => []),
            getUsersAction().catch(() => []),
          ]);
          if (mounted) {
            setReports(repData || []);
            setAuditLogs(auditData || []);
            setAllUsers(usersData || []);
          }
        }
      } catch (err) {
        if (mounted) setLoadFailed(true);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadData();
    return () => {
      mounted = false;
    };
  }, [currentUser?.id, activeRole, isListingManager]);

  if (loadFailed) {
    return <p role="alert">Dashboard records could not be loaded. Refresh the page to try again.</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Read-Only Authenticated Dashboard Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight font-headline">
              Welcome back, {userName}
            </h1>
            <Badge className="bg-lime-600 text-white font-bold text-xs shadow-2xs">
              {activeRole === 'SEEKER'
                ? 'Property Seeker'
                : activeRole === 'OWNER'
                ? 'Property Owner'
                : activeRole === 'AGENT'
                ? 'Licensed Agent'
                : 'Compliance Administrator'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            {activeRole === 'SEEKER'
              ? 'Track verified property searches, active inspections, and expressions of interest.'
              : activeRole === 'OWNER'
              ? 'Manage verified property portfolio, incoming inspection requests, and tenant applications.'
              : activeRole === 'AGENT'
              ? 'Oversee authorized listings, client inspection appointments, and verified leads.'
              : 'Platform governance, title audits, and property verification queue.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          {isListingManager && <Button size="sm" variant="outline" asChild><Link href="/marketplace">Marketplace</Link></Button>}
          {verificationStatus === 'VERIFIED' && (
            <Badge variant="outline" className="gap-1.5 border-lime-500 bg-lime-50 text-lime-800">
              <ShieldCheck className="h-3.5 w-3.5 text-lime-600" /> Verified Account
            </Badge>
          )}
          {verificationStatus === 'PENDING' && <Badge variant="outline">Verification pending</Badge>}
          {verificationStatus === 'UNVERIFIED' && activeRole !== 'ADMIN' && (
            <Button size="sm" variant="outline" asChild><Link href="/verification">Verify account</Link></Button>
          )}
          {verificationStatus === 'SUSPENDED' && <Badge variant="destructive">Account suspended</Badge>}
        </div>
      </div>

      {/* 2. Loading State */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-slate-400 gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-lime-600" />
          <span className="text-xs font-semibold text-slate-600">Loading your verified dashboard...</span>
        </div>
      ) : (
        /* 3. Strictly Differentiated Role Dashboards */
        <>
          {activeRole === 'SEEKER' && (
            <SeekerDashboard
              properties={properties}
              inspections={inspections}
              applications={applications}
              enquiries={enquiries}
              userName={userName}
            />
          )}

          {activeRole === 'OWNER' && (
            <OwnerDashboard
              properties={userProperties}
              inspections={inspections}
              applications={applications}
              enquiries={enquiries}
              userName={userName}
            />
          )}

          {activeRole === 'AGENT' && (
            <AgentDashboard
              properties={userProperties}
              inspections={inspections}
              applications={applications}
              enquiries={enquiries}
              userName={userName}
            />
          )}

          {activeRole === 'ADMIN' && (
            <AdminDashboard
              properties={properties}
              reports={reports}
              inspections={inspections}
              auditLogs={auditLogs}
              users={allUsers}
              userName={userName}
            />
          )}
        </>
      )}
    </div>
  );
}
