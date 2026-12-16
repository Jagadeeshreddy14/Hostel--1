import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  BedDouble,
  Bell,
  CreditCard,
  FileLock2,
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
      <Card className="p-6 border-red-200 bg-red-50/40">
        <h2 className="text-base font-semibold text-red-800">
          Unable to load your resident dashboard
        </h2>
        <p className="mt-1 text-xs text-red-700">
          {summaryQuery.error instanceof Error ? summaryQuery.error.message : 'Backend API error.'}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          onClick={() => void summaryQuery.refetch()}
        >
          Retry
        </Button>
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

  return (
    <div className="space-y-6">
      <Card className="border-slate-200 bg-white">
        <CardContent className="p-5">
          {summaryQuery.isLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : (
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-mono text-slate-500">
                  {profile?.residentCode || 'Resident Self-Service'}
                  <span aria-hidden="true"> · </span>
                  {user?.hostelName || 'Sri Srinivasa Boys Hostel'}
                </p>
                <h2 className="mt-0.5 text-xl font-semibold text-[#0B1F3A]">
                  Welcome, {profile?.fullName || user?.fullName || user?.name}
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  {profile?.roomId
                    ? `Room ${profile.roomId.roomNumber} (${profile.roomId.building || 'Main Block'}) · Bed ${
                        profile.bedId?.bedCode || '—'
                      }`
                    : 'Bed allocation pending at hostel office'}
                  <span aria-hidden="true"> · </span>
                  Stay Status:{' '}
                  <span className="font-semibold text-[#059669]">
                    {profile?.status || 'ACTIVE'}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <Button
                  asChild
                  size="sm"
                  className="bg-[#5F259F] text-white hover:bg-[#4B1D7E] whitespace-nowrap shrink-0"
                >
                  <Link to="/payments?gateway=phonepe">
                    <Smartphone className="h-3.5 w-3.5" />
                    Pay via PhonePe
                  </Link>
                </Button>
                <Button asChild variant="emerald" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/payments">
                    <CreditCard className="h-3.5 w-3.5" />
                    Pay / Submit Rent
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/residents">
                    <FileLock2 className="h-3.5 w-3.5" />
                    My Profile &amp; KYC
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/maintenance">
                    <Wrench className="h-3.5 w-3.5" />
                    Raise Complaint
                  </Link>
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Assigned Room &amp; Bed</span>
              <BedDouble className="h-4 w-4 text-[#0B1F3A]" />
            </div>
            {summaryQuery.isLoading ? (
              <Skeleton className="mt-2 h-7 w-28" />
            ) : (
              <>
                <div className="mt-1.5 text-lg font-bold font-mono text-[#0B1F3A]">
                  {profile?.roomId
                    ? `${profile.roomId.roomNumber} / ${profile.bedId?.bedCode || '—'}`
                    : 'Unassigned'}
                </div>
                {profile?.roomId && (
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {profile.roomId.sharingType || 1}-Sharing
                    {profile.roomId.ac ? ' · AC' : ' · Non-AC'}
                    {profile.roomId.attachedBathroom ? ' · Attached Bath' : ''}
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Monthly Rent</span>
              <CreditCard className="h-4 w-4 text-[#0B1F3A]" />
            </div>
            {summaryQuery.isLoading ? (
              <Skeleton className="mt-2 h-7 w-24" />
            ) : (
              <>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#0B1F3A]">
                  {formatINR(stats?.monthlyRentCollection ?? profile?.monthlyRent ?? 0)}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  Deposit: {formatINR(profile?.securityDeposit ?? 0)}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>Pending Rent Dues</span>
              <CreditCard className="h-4 w-4 text-amber-600" />
            </div>
            {summaryQuery.isLoading ? (
              <Skeleton className="mt-2 h-7 w-24" />
            ) : (
              <>
                <div
                  className={`mt-1.5 text-2xl font-bold tabular-nums ${
                    (stats?.pendingRent ?? 0) > 0 ? 'text-amber-700' : 'text-[#059669]'
                  }`}
                >
                  {formatINR(stats?.pendingRent ?? 0)}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  Total Verified Paid: {formatINR(stats?.totalIncome ?? 0)}
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500">
              <span>KYC Verification</span>
              <ShieldCheck className="h-4 w-4 text-[#059669]" />
            </div>
            {summaryQuery.isLoading ? (
              <Skeleton className="mt-2 h-7 w-24" />
            ) : (
              <>
                <div
                  className={`mt-1.5 text-lg font-bold ${
                    profile?.kycStatus === 'VERIFIED'
                      ? 'text-[#059669]'
                      : profile?.kycStatus === 'REJECTED'
                      ? 'text-rose-600'
                      : 'text-amber-700'
                  }`}
                >
                  {profile?.kycStatus || 'PENDING'}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                  Joined: {profile?.joiningDate ? formatDateShort(profile.joiningDate) : '—'}
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>My Recent Rent Payments</CardTitle>
              <CardDescription>Submitted &amp; verified payment receipts</CardDescription>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link to="/payment-settings">
                  <WalletCards className="h-3.5 w-3.5" />
                  UPI &amp; Bank
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link to="/payments">View All</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(summaryQuery.data?.recentPayments.length ?? 0) === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                      No rent payments submitted yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  summaryQuery.data?.recentPayments.map((pay) => (
                    <TableRow key={pay._id}>
                      <TableCell className="tabular-nums">{formatDateShort(pay.paymentDate)}</TableCell>
                      <TableCell>{pay.mode}</TableCell>
                      <TableCell className="tabular-nums font-medium">{formatINR(pay.amount)}</TableCell>
                      <TableCell
                        className={
                          pay.verificationStatus === 'VERIFIED_APPROVED'
                            ? 'text-[#059669] font-medium'
                            : pay.verificationStatus === 'REJECTED'
                            ? 'text-rose-600 font-medium'
                            : 'text-amber-700 font-medium'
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

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Utensils className="h-4 w-4 text-[#059669]" />
                Today&apos;s Mess Menu ({todayKey})
              </CardTitle>
              <CardDescription>Daily hostel dining schedule</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
              <Link to="/food-management">Full Week</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {foodQuery.isLoading ? (
              <Skeleton className="h-28 w-full" />
            ) : !todayMenu ? (
              <p className="py-6 text-center text-slate-500">
                Today&apos;s mess menu has not been published yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded border border-slate-200 p-2.5">
                  <span className="font-semibold text-[#0B1F3A]">Breakfast</span>
                  <p className="mt-1 text-slate-600">{todayMenu.breakfast || '—'}</p>
                </div>
                <div className="rounded border border-slate-200 p-2.5">
                  <span className="font-semibold text-[#0B1F3A]">Lunch</span>
                  <p className="mt-1 text-slate-600">{todayMenu.lunch || '—'}</p>
                </div>
                <div className="rounded border border-slate-200 p-2.5">
                  <span className="font-semibold text-[#0B1F3A]">Evening Snacks</span>
                  <p className="mt-1 text-slate-600">{todayMenu.snacks || '—'}</p>
                </div>
                <div className="rounded border border-slate-200 p-2.5">
                  <span className="font-semibold text-[#0B1F3A]">Dinner</span>
                  <p className="mt-1 text-slate-600">{todayMenu.dinner || '—'}</p>
                </div>
              </div>
            )}
            <div className="pt-2 flex justify-end">
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link to="/hostel-policies">
                  <ScrollText className="h-3.5 w-3.5" />
                  Hostel Rules &amp; Timings
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>My Complaints &amp; Maintenance</CardTitle>
              <CardDescription>Recent room repair requests raised by you</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
              <Link to="/maintenance">Manage Requests</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Issue</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Reported</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {maintQuery.isLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="p-4">
                      <Skeleton className="h-16 w-full" />
                    </TableCell>
                  </TableRow>
                ) : (maintQuery.data?.items.length ?? 0) === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                      No maintenance complaints raised.
                    </TableCell>
                  </TableRow>
                ) : (
                  maintQuery.data?.items.map((ticket) => (
                    <TableRow key={ticket._id}>
                      <TableCell className="font-medium text-[#0B1F3A]">{ticket.title}</TableCell>
                      <TableCell>{ticket.category}</TableCell>
                      <TableCell className="tabular-nums">{formatDateShort(ticket.reportedAt)}</TableCell>
                      <TableCell
                        className={
                          ticket.status === 'RESOLVED'
                            ? 'text-[#059669] font-medium'
                            : 'text-amber-700 font-medium'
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

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-[#0B1F3A]" />
                Hostel Notices &amp; Updates
              </CardTitle>
              <CardDescription>Updates relevant to your stay &amp; requests</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
              <Link to="/notifications">All Notices</Link>
            </Button>
          </CardHeader>
          <CardContent className="divide-y divide-slate-200 px-5 py-0">
            {notifQuery.isLoading ? (
              <div className="py-4">
                <Skeleton className="h-20 w-full" />
              </div>
            ) : (notifQuery.data?.items.length ?? 0) === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No notices or announcements right now.
              </p>
            ) : (
              notifQuery.data?.items.slice(0, 4).map((note) => (
                <div key={note._id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0B1F3A]">{note.title}</span>
                    <span className="text-[11px] tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateShort(note.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{note.message}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {(summaryQuery.data?.upcomingRentReminders.length ?? 0) > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>My Open Rent Invoices</CardTitle>
              <CardDescription>Pending monthly rent balances</CardDescription>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                asChild
                size="sm"
                className="bg-[#5F259F] text-white hover:bg-[#4B1D7E] whitespace-nowrap shrink-0"
              >
                <Link to="/payments?gateway=phonepe">
                  <Smartphone className="h-3.5 w-3.5" />
                  Pay via PhonePe
                </Link>
              </Button>
              <Button asChild variant="emerald" size="sm" className="whitespace-nowrap shrink-0">
                <Link to="/payments">Pay Due Rent</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Billing Month</TableHead>
                  <TableHead>Balance Due</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summaryQuery.data?.upcomingRentReminders.map((inv) => (
                  <TableRow key={inv._id}>
                    <TableCell className="font-mono tabular-nums">{inv.billingMonth}</TableCell>
                    <TableCell className="tabular-nums font-semibold">{formatINR(inv.balanceDue)}</TableCell>
                    <TableCell className="tabular-nums">{formatDateShort(inv.dueDate)}</TableCell>
                    <TableCell className="text-amber-700 font-medium">{inv.status}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
