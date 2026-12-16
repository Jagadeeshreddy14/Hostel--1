import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BedDouble,
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  FileLock2,
  Receipt,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Utensils,
  WalletCards,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiGet } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import type { DashboardSummaryResponse, FoodMenuResponse } from '../types/dashboard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import {
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Button } from '../components/ui/button';

interface MaintenanceListResponse {
  items: Array<{
    _id: string;
    title: string;
    category: string;
    priority: string;
    status: string;
    reportedAt: string;
  }>;
}

interface NotificationsListResponse {
  items: Array<{
    _id: string;
    title: string;
    message: string;
    category: string;
    createdAt: string;
  }>;
}

export const ResidentDashboardPage: React.FC = () => {
  const { user } = useAuth();

  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiGet<DashboardSummaryResponse>('/api/dashboard/summary'),
  });

  const foodQuery = useQuery({
    queryKey: ['resident-food-menu'],
    queryFn: () => apiGet<FoodMenuResponse>('/api/food'),
  });

  const maintQuery = useQuery({
    queryKey: ['resident-dashboard-maintenance'],
    queryFn: () => apiGet<MaintenanceListResponse>('/api/maintenance?limit=5'),
  });

  const notifQuery = useQuery({
    queryKey: ['resident-dashboard-notifications'],
    queryFn: () => apiGet<NotificationsListResponse>('/api/notifications'),
  });

  if (summaryQuery.isError) {
    return (
      <Card className="rounded-2xl border-rose-200 bg-rose-50/40 shadow-sm">
        <CardContent className="p-6">
          <h2 className="text-base font-semibold text-rose-800">
            Unable to load your resident dashboard
          </h2>
          <p className="mt-1 text-xs text-rose-700">
            {summaryQuery.error instanceof Error ? summaryQuery.error.message : 'Backend API error.'}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4 whitespace-nowrap shrink-0"
            onClick={() => void summaryQuery.refetch()}
          >
            Retry
          </Button>
        </CardContent>
      </Card>
    );
  }

  const profile = summaryQuery.data?.residentProfile;
  const stats = summaryQuery.data?.stats;
  const weekdayNames = [
    'SUNDAY',
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ];
  const todayKey = weekdayNames[new Date().getDay()];
  const todayMenu = (foodQuery.data?.items || []).find((m) => m.dayOfWeek === todayKey);
  const pendingRentAmount = stats?.pendingRent ?? 0;
  const openInvoices = summaryQuery.data?.upcomingRentReminders ?? [];
  const residentInitials = (profile?.fullName || user?.fullName || user?.name || 'RS')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className="space-y-6">
      {/* Resident Welcome & Quick Actions Header Card */}
      <Card className="rounded-2xl border-[#E5EAF2] bg-white shadow-sm">
        <CardContent className="p-5 sm:p-6">
          {summaryQuery.isLoading ? (
            <Skeleton className="h-20 w-full rounded-xl" />
          ) : (
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#082B59] text-sm font-bold tracking-wide text-white shadow-xs">
                  {residentInitials || 'RS'}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5E6C84]">
                    <span className="font-mono font-semibold text-[#1769D2]">
                      {profile?.residentCode || 'Resident Portal'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{user?.hostelName || 'Sri Srinivasa Boys Hostel'}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        profile?.status === 'ACTIVE' || !profile?.status
                          ? 'text-[#16A36A]'
                          : 'text-amber-700'
                      }`}
                    >
                      {profile?.status || 'ACTIVE'}
                    </span>
                  </div>
                  <h2 className="mt-1 text-xl font-bold tracking-tight text-[#082B59]">
                    Welcome back, {profile?.fullName || user?.fullName || user?.name}
                  </h2>
                  <p className="mt-1 text-xs text-[#5E6C84]">
                    {profile?.roomId
                      ? `Room ${profile.roomId.roomNumber} (${profile.roomId.building || 'Main Block'}) · Bed ${
                          profile.bedId?.bedCode || '—'
                        }`
                      : 'Bed allocation pending at hostel office'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <Button
                  asChild
                  size="sm"
                  className="min-h-[44px] sm:min-h-[36px] bg-[#1769D2] text-white hover:bg-[#1254AA] whitespace-nowrap shrink-0"
                >
                  <Link to="/payments?gateway=phonepe">
                    <Smartphone className="h-4 w-4" />
                    Pay via PhonePe
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="emerald"
                  size="sm"
                  className="min-h-[44px] sm:min-h-[36px] whitespace-nowrap shrink-0"
                >
                  <Link to="/payments">
                    <CreditCard className="h-4 w-4" />
                    Pay / Submit Rent
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="min-h-[44px] sm:min-h-[36px] border-[#E5EAF2] text-[#172B4D] hover:bg-[#F5F7FB] whitespace-nowrap shrink-0"
                >
                  <Link to="/residents">
                    <FileLock2 className="h-4 w-4 text-[#082B59]" />
                    My Profile &amp; KYC
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  size="sm"
                  className="min-h-[44px] sm:min-h-[36px] border-[#E5EAF2] text-[#172B4D] hover:bg-[#F5F7FB] whitespace-nowrap shrink-0"
                >
                  <Link to="/maintenance">
                    <Wrench className="h-4 w-4 text-[#1769D2]" />
                    Raise Complaint
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Top 4 Resident Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-2xl border-[#E5EAF2] bg-white shadow-sm">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#5E6C84]">Assigned Room &amp; Bed</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5F7FB] text-[#082B59]">
                <BedDouble className="h-4 w-4" />
              </span>
            </div>
            {summaryQuery.isLoading ? (
              <Skeleton className="mt-3 h-7 w-28" />
            ) : (
              <>
                <div className="mt-2 text-lg font-bold font-mono tabular-nums text-[#082B59]">
                  {profile?.roomId
                    ? `${profile.roomId.roomNumber} / ${profile.bedId?.bedCode || '—'}`
                    : 'Unassigned'}
                </div>
                <p className="mt-1 text-xs text-[#5E6C84]">
                  {profile?.roomId
                    ? `${profile.roomId.sharingType || 1}-Sharing${profile.roomId.ac ? ' · AC' : ' · Non-AC'}${
                        profile.roomId.attachedBathroom ? ' · Attached Bath' : ''
                      }`
                    : 'Allocation handled at office'}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-[#E5EAF2] bg-white shadow-sm">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#5E6C84]">Monthly Rent</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5F7FB] text-[#1769D2]">
                <CreditCard className="h-4 w-4" />
              </span>
            </div>
            {summaryQuery.isLoading ? (
              <Skeleton className="mt-3 h-7 w-24" />
            ) : (
              <>
                <div className="mt-2 text-2xl font-bold tabular-nums text-[#082B59]">
                  {formatINR(stats?.monthlyRentCollection ?? profile?.monthlyRent ?? 0)}
                </div>
                <p className="mt-1 text-xs text-[#5E6C84] tabular-nums">
                  Security Deposit: {formatINR(profile?.securityDeposit ?? 0)}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-[#E5EAF2] bg-white shadow-sm">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#5E6C84]">Pending Rent Dues</span>
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5F7FB] ${
                  pendingRentAmount > 0 ? 'text-amber-700' : 'text-[#16A36A]'
                }`}
              >
                {pendingRentAmount > 0 ? (
                  <Clock className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
              </span>
            </div>
            {summaryQuery.isLoading ? (
              <Skeleton className="mt-3 h-7 w-24" />
            ) : (
              <>
                <div
                  className={`mt-2 text-2xl font-bold tabular-nums ${
                    pendingRentAmount > 0 ? 'text-amber-700' : 'text-[#16A36A]'
                  }`}
                >
                  {formatINR(pendingRentAmount)}
                </div>
                <p className="mt-1 text-xs text-[#5E6C84] tabular-nums">
                  Verified Paid: {formatINR(stats?.totalIncome ?? 0)}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-[#E5EAF2] bg-white shadow-sm">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#5E6C84]">KYC Verification</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5F7FB] text-[#16A36A]">
                <ShieldCheck className="h-4 w-4" />
              </span>
            </div>
            {summaryQuery.isLoading ? (
              <Skeleton className="mt-3 h-7 w-24" />
            ) : (
              <>
                <div
                  className={`mt-2 text-lg font-bold ${
                    profile?.kycStatus === 'VERIFIED'
                      ? 'text-[#16A36A]'
                      : profile?.kycStatus === 'REJECTED'
                      ? 'text-rose-600'
                      : 'text-amber-700'
                  }`}
                >
                  {profile?.kycStatus || 'PENDING'}
                </div>
                <p className="mt-1 text-xs text-[#5E6C84] tabular-nums flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 text-[#5E6C84]" />
                  Joined: {profile?.joiningDate ? formatDateShort(profile.joiningDate) : '—'}
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Open Rent Invoices Banner (shown only when unpaid invoices exist) */}
      {openInvoices.length > 0 && (
        <Card className="rounded-2xl border-[#E5EAF2] bg-white shadow-sm overflow-hidden">
          <CardHeader className="flex flex-col gap-3 border-b border-[#E5EAF2] bg-[#F5F7FB]/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#082B59]">
                <Receipt className="h-4 w-4 text-[#1769D2]" />
                Open Rent Invoices ({openInvoices.length})
              </CardTitle>
              <CardDescription className="text-xs text-[#5E6C84]">
                Pending monthly rent balances ready for online UPI or receipt submission
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                asChild
                size="sm"
                className="min-h-[44px] sm:min-h-[36px] bg-[#1769D2] text-white hover:bg-[#1254AA] whitespace-nowrap shrink-0"
              >
                <Link to="/payments?gateway=phonepe">
                  <Smartphone className="h-3.5 w-3.5" />
                  Pay via PhonePe
                </Link>
              </Button>
              <Button
                asChild
                variant="emerald"
                size="sm"
                className="min-h-[44px] sm:min-h-[36px] whitespace-nowrap shrink-0"
              >
                <Link to="/payments">
                  Pay Due Rent
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-[#E5EAF2] bg-[#F5F7FB]/50">
                  <TableHead className="text-[#5E6C84]">Billing Month</TableHead>
                  <TableHead className="text-[#5E6C84]">Balance Due</TableHead>
                  <TableHead className="text-[#5E6C84]">Due Date</TableHead>
                  <TableHead className="text-[#5E6C84]">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {openInvoices.map((inv) => (
                  <TableRow key={inv._id} className="border-[#E5EAF2]">
                    <TableCell className="font-mono font-semibold tabular-nums text-[#082B59]">
                      {inv.billingMonth}
                    </TableCell>
                    <TableCell className="tabular-nums font-bold text-[#172B4D]">
                      {formatINR(inv.balanceDue)}
                    </TableCell>
                    <TableCell className="tabular-nums text-[#5E6C84]">
                      {formatDateShort(inv.dueDate)}
                    </TableCell>
                    <TableCell className="text-amber-700 font-semibold">{inv.status}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Rent Payments & Today's Mess Menu */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="rounded-2xl border-[#E5EAF2] bg-white shadow-sm overflow-hidden">
          <CardHeader className="flex flex-col gap-3 border-b border-[#E5EAF2] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base font-bold text-[#082B59]">
                My Recent Rent Payments
              </CardTitle>
              <CardDescription className="text-xs text-[#5E6C84]">
                Submitted &amp; verified payment receipts
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-[#E5EAF2] text-[#172B4D] hover:bg-[#F5F7FB] whitespace-nowrap shrink-0"
              >
                <Link to="/payment-settings">
                  <WalletCards className="h-3.5 w-3.5 text-[#1769D2]" />
                  UPI &amp; Bank
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-[#E5EAF2] text-[#082B59] hover:bg-[#F5F7FB] whitespace-nowrap shrink-0"
              >
                <Link to="/payments">View All</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-[#E5EAF2] bg-[#F5F7FB]/50">
                  <TableHead className="text-[#5E6C84]">Date</TableHead>
                  <TableHead className="text-[#5E6C84]">Mode</TableHead>
                  <TableHead className="text-[#5E6C84]">Amount</TableHead>
                  <TableHead className="text-[#5E6C84]">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(summaryQuery.data?.recentPayments.length ?? 0) === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-xs text-[#5E6C84]">
                      No rent payments submitted yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  summaryQuery.data?.recentPayments.map((pay) => (
                    <TableRow key={pay._id} className="border-[#E5EAF2]">
                      <TableCell className="tabular-nums text-[#5E6C84]">
                        {formatDateShort(pay.paymentDate)}
                      </TableCell>
                      <TableCell className="font-medium text-[#172B4D]">{pay.mode}</TableCell>
                      <TableCell className="tabular-nums font-semibold text-[#082B59]">
                        {formatINR(pay.amount)}
                      </TableCell>
                      <TableCell
                        className={
                          pay.verificationStatus === 'VERIFIED_APPROVED'
                            ? 'text-[#16A36A] font-semibold'
                            : pay.verificationStatus === 'REJECTED'
                            ? 'text-rose-600 font-semibold'
                            : 'text-amber-700 font-semibold'
                        }
                      >
                        {pay.verificationStatus.replaceAll('_', ' ')}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-[#E5EAF2] bg-white shadow-sm flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[#E5EAF2] px-5 py-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#082B59]">
                <Utensils className="h-4 w-4 text-[#16A36A]" />
                Today&apos;s Mess Menu ({todayKey})
              </CardTitle>
              <CardDescription className="text-xs text-[#5E6C84]">
                Daily hostel dining schedule
              </CardDescription>
            </div>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-[#E5EAF2] text-[#082B59] hover:bg-[#F5F7FB] whitespace-nowrap shrink-0"
            >
              <Link to="/food-management">Full Week</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-5 flex-1 flex flex-col justify-between space-y-4 text-xs">
            {foodQuery.isLoading ? (
              <Skeleton className="h-32 w-full rounded-xl" />
            ) : !todayMenu ? (
              <p className="py-8 text-center text-[#5E6C84]">
                Today&apos;s mess menu has not been published yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E5EAF2] bg-[#F5F7FB]/60 p-3.5">
                  <span className="font-bold text-[#082B59]">Breakfast</span>
                  <p className="mt-1 leading-relaxed text-[#5E6C84]">{todayMenu.breakfast || '—'}</p>
                </div>
                <div className="rounded-xl border border-[#E5EAF2] bg-[#F5F7FB]/60 p-3.5">
                  <span className="font-bold text-[#082B59]">Lunch</span>
                  <p className="mt-1 leading-relaxed text-[#5E6C84]">{todayMenu.lunch || '—'}</p>
                </div>
                <div className="rounded-xl border border-[#E5EAF2] bg-[#F5F7FB]/60 p-3.5">
                  <span className="font-bold text-[#082B59]">Evening Snacks</span>
                  <p className="mt-1 leading-relaxed text-[#5E6C84]">{todayMenu.snacks || '—'}</p>
                </div>
                <div className="rounded-xl border border-[#E5EAF2] bg-[#F5F7FB]/60 p-3.5">
                  <span className="font-bold text-[#082B59]">Dinner</span>
                  <p className="mt-1 leading-relaxed text-[#5E6C84]">{todayMenu.dinner || '—'}</p>
                </div>
              </div>
            )}
            <div className="pt-1 flex justify-end">
              <Button
                asChild
                variant="outline"
                size="sm"
                className="border-[#E5EAF2] text-[#172B4D] hover:bg-[#F5F7FB] whitespace-nowrap shrink-0"
              >
                <Link to="/hostel-policies">
                  <ScrollText className="h-3.5 w-3.5 text-[#1769D2]" />
                  Hostel Rules &amp; Timings
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Maintenance Complaints & Hostel Notices */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="rounded-2xl border-[#E5EAF2] bg-white shadow-sm overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[#E5EAF2] px-5 py-4">
            <div>
              <CardTitle className="text-base font-bold text-[#082B59]">
                My Complaints &amp; Maintenance
              </CardTitle>
              <CardDescription className="text-xs text-[#5E6C84]">
                Recent room repair requests raised by you
              </CardDescription>
            </div>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-[#E5EAF2] text-[#082B59] hover:bg-[#F5F7FB] whitespace-nowrap shrink-0"
            >
              <Link to="/maintenance">Manage Requests</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-[#E5EAF2] bg-[#F5F7FB]/50">
                  <TableHead className="text-[#5E6C84]">Issue</TableHead>
                  <TableHead className="text-[#5E6C84]">Category</TableHead>
                  <TableHead className="text-[#5E6C84]">Reported</TableHead>
                  <TableHead className="text-[#5E6C84]">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {maintQuery.isLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="p-4">
                      <Skeleton className="h-16 w-full rounded-xl" />
                    </TableCell>
                  </TableRow>
                ) : (maintQuery.data?.items.length ?? 0) === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-xs text-[#5E6C84]">
                      No maintenance complaints raised.
                    </TableCell>
                  </TableRow>
                ) : (
                  maintQuery.data?.items.map((ticket) => (
                    <TableRow key={ticket._id} className="border-[#E5EAF2]">
                      <TableCell className="font-semibold text-[#082B59]">{ticket.title}</TableCell>
                      <TableCell className="text-[#5E6C84]">{ticket.category}</TableCell>
                      <TableCell className="tabular-nums text-[#5E6C84]">
                        {formatDateShort(ticket.reportedAt)}
                      </TableCell>
                      <TableCell
                        className={
                          ticket.status === 'RESOLVED'
                            ? 'text-[#16A36A] font-semibold'
                            : ticket.status === 'IN_PROGRESS'
                            ? 'text-[#1769D2] font-semibold'
                            : 'text-amber-700 font-semibold'
                        }
                      >
                        {ticket.status.replaceAll('_', ' ')}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-[#E5EAF2] bg-white shadow-sm overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[#E5EAF2] px-5 py-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base font-bold text-[#082B59]">
                <Bell className="h-4 w-4 text-[#1769D2]" />
                Hostel Notices &amp; Updates
              </CardTitle>
              <CardDescription className="text-xs text-[#5E6C84]">
                Updates relevant to your stay &amp; requests
              </CardDescription>
            </div>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-[#E5EAF2] text-[#082B59] hover:bg-[#F5F7FB] whitespace-nowrap shrink-0"
            >
              <Link to="/notifications">All Notices</Link>
            </Button>
          </CardHeader>
          <CardContent className="divide-y divide-[#E5EAF2] px-5 py-0">
            {notifQuery.isLoading ? (
              <div className="py-4">
                <Skeleton className="h-20 w-full rounded-xl" />
              </div>
            ) : (notifQuery.data?.items.length ?? 0) === 0 ? (
              <p className="py-8 text-center text-xs text-[#5E6C84]">
                No notices or announcements right now.
              </p>
            ) : (
              notifQuery.data?.items.slice(0, 4).map((note) => (
                <div key={note._id} className="py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#082B59]">{note.title}</span>
                    <span className="text-[11px] tabular-nums text-[#5E6C84] whitespace-nowrap">
                      {formatDateShort(note.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#5E6C84]">{note.message}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
