import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BedDouble,
  Building2,
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Palette,
  ReceiptIndianRupee,
  TrendingUp,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiGet, apiSend } from '../lib/apiClient';
import { formatDateShort, formatINR } from '../lib/utils';
import type {
  DashboardSummaryResponse,
  IncomeResponse,
  OccupancyResponse,
} from '../types/dashboard';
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

export const AdminDashboardPage: React.FC = () => {
  const { user, hasPermission } = useAuth();

  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiGet<DashboardSummaryResponse>('/api/dashboard/summary'),
  });

  const occupancyQuery = useQuery({
    queryKey: ['dashboard-occupancy'],
    queryFn: () => apiGet<OccupancyResponse>('/api/dashboard/occupancy'),
  });

  const incomeQuery = useQuery({
    queryKey: ['dashboard-income'],
    queryFn: () => apiGet<IncomeResponse>('/api/dashboard/income'),
  });

  const upcomingDuesQuery = useQuery({
    queryKey: ['dashboard-upcoming-dues'],
    queryFn: () =>
      apiGet<{
        upcoming: Array<{
          _id: string;
          residentCode: string;
          fullName: string;
          mobile: string;
          monthlyRent: number;
          dueDate: string;
          daysLeft: number;
        }>;
      }>('/api/dues/upcoming'),
  });

  if (summaryQuery.isError) {
    return (
      <Card className="p-6 border-red-200 bg-red-50/40">
        <h2 className="text-base font-bold text-red-800">
          Unable to load admin dashboard statistics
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

  const stats = summaryQuery.data?.stats;
  const totalBeds = stats?.totalBeds ?? 0;
  const occupiedBeds = stats?.occupiedBeds ?? 0;
  const occupancyPct = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;

  const isEmptyDatabase =
    !summaryQuery.isLoading &&
    stats &&
    stats.totalRooms === 0 &&
    stats.totalResidents === 0;

  const primaryKpis = [
    {
      label: 'Total Residents',
      value: stats?.totalResidents ?? 0,
      sub: `${stats?.activeResidents ?? 0} currently active`,
      format: 'num' as const,
      icon: Users,
      accentBg: 'bg-[#082B59]/8 text-[#082B59]',
      to: '/residents',
    },
    {
      label: 'Available Beds',
      value: stats?.vacantBeds ?? 0,
      sub: `Out of ${stats?.totalBeds ?? 0} total beds`,
      format: 'num' as const,
      icon: BedDouble,
      accentBg: 'bg-[#16A36A]/10 text-[#16A36A]',
      to: '/rooms-beds',
    },
    {
      label: 'Occupied Beds',
      value: stats?.occupiedBeds ?? 0,
      sub: `${occupancyPct}% hostel occupancy`,
      format: 'num' as const,
      icon: UserCheck,
      accentBg: 'bg-[#1769D2]/10 text-[#1769D2]',
      to: '/rooms-beds',
    },
    {
      label: 'Monthly Revenue',
      value: stats?.monthlyRentCollection ?? 0,
      sub: 'Verified this month',
      format: 'inr' as const,
      icon: IndianRupee,
      accentBg: 'bg-[#16A36A]/10 text-[#16A36A]',
      to: '/payments',
    },
    {
      label: 'Pending Payments',
      value: stats?.pendingRent ?? 0,
      sub: `${stats?.pendingApprovalCount ?? 0} waiting verification`,
      format: 'inr' as const,
      icon: AlertCircle,
      accentBg: 'bg-amber-50 text-amber-700',
      to: '/payments',
    },
    {
      label: 'New Joinings',
      value: stats?.newAdmissionsThisMonth ?? 0,
      sub: `${stats?.vacatedResidentsThisMonth ?? 0} vacated this month`,
      format: 'num' as const,
      icon: UserPlus,
      accentBg: 'bg-[#1769D2]/10 text-[#1769D2]',
      to: '/admissions',
    },
  ];

  const secondaryStrip = [
    { label: 'Total Rooms', value: String(stats?.totalRooms ?? 0) },
    { label: 'Active Residents', value: String(stats?.activeResidents ?? 0) },
    { label: 'Monthly Expenses', value: formatINR(stats?.monthlyExpenses ?? 0) },
    { label: 'Total Verified Income', value: formatINR(stats?.totalIncome ?? 0) },
  ];

  return (
    <div className="space-y-6">
      {/* Clean Minimal Executive Header */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#082B59]">
                <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                {user?.hostelName || 'Sri Srinivasa Boys Hostel'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{user?.hostelLocation || 'Dilsukhnagar, Hyderabad'}</span>
              <span aria-hidden="true">·</span>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 tabular-nums">
                {occupancyPct}% Occupied
              </span>
            </div>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#082B59]">
                Operations &amp; Revenue Command Center
              </h2>
              <p className="text-xs text-[#5E6C84]">
                Real-time resident occupancy, monthly rent collections, verification queue, and campus activity.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasPermission('admissions:write') && (
                <Button asChild variant="emerald" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/admissions">
                    <UserPlus className="h-3.5 w-3.5" />
                    New Joining
                  </Link>
                </Button>
              )}
              {hasPermission('residents:write') && (
                <Button asChild variant="royal" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/residents">
                    <Users className="h-3.5 w-3.5" />
                    Add Resident
                  </Link>
                </Button>
              )}
              {hasPermission('rooms:read') && (
                <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/rooms-beds">
                    <BedDouble className="h-3.5 w-3.5" />
                    Allocate Bed
                  </Link>
                </Button>
              )}
              {hasPermission('payments:submit') && (
                <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/payments">
                    <CreditCard className="h-3.5 w-3.5" />
                    Payments
                  </Link>
                </Button>
              )}
              {hasPermission('expenses:write') && (
                <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/expenses">
                    <ReceiptIndianRupee className="h-3.5 w-3.5" />
                    Record Expense
                  </Link>
                </Button>
              )}
              {hasPermission('hostel:configure') && (
                <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/website-editor">
                    <Palette className="h-3.5 w-3.5" />
                    Edit Website
                  </Link>
                </Button>
              )}
            </div>
          </div>
      </div>

      {isEmptyDatabase && (
        <Card className="border-[#1769D2]/30 bg-[#F5F7FB] p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-base font-bold text-[#082B59]">
                Hostel Database Ready — Configure Your First Rooms &amp; Residents
              </h3>
              <p className="mt-1 text-xs text-[#5E6C84]">
                Connected to live MongoDB storage. Add rooms and beds first, then onboard residents to track rent and occupancy.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button asChild variant="emerald" size="sm" className="whitespace-nowrap shrink-0">
                <Link to="/rooms-beds">Add Rooms &amp; Beds</Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                <Link to="/admissions">New Admission</Link>
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Top 6 Primary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {primaryKpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} to={kpi.to} className="group block">
              <Card className="h-full transition-all duration-150 group-hover:border-[#1769D2]/50 group-hover:shadow-md">
                <CardContent className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#5E6C84]">{kpi.label}</span>
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${kpi.accentBg}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  {summaryQuery.isLoading ? (
                    <Skeleton className="mt-3 h-7 w-24" />
                  ) : (
                    <div className="mt-2.5 text-2xl font-bold tracking-tight tabular-nums text-[#082B59]">
                      {kpi.format === 'inr' ? formatINR(kpi.value) : kpi.value}
                    </div>
                  )}
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[#5E6C84]">
                    <span className="truncate">{kpi.sub}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 text-[#1769D2]" />
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Compact Financial & Capacity Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {secondaryStrip.map((item) => (
          <Card key={item.label} className="bg-white">
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[#5E6C84]">{item.label}</span>
              {summaryQuery.isLoading ? (
                <Skeleton className="h-5 w-16" />
              ) : (
                <span className="text-sm sm:text-base font-bold tabular-nums text-[#082B59]">
                  {item.value}
                </span>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Analytics Row: Revenue Analytics & Occupancy Analytics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#16A36A]" />
                Revenue &amp; Expense Analytics
              </CardTitle>
              <CardDescription>
                Monthly verified rent collections against hostel expenses (last 6 months)
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
              <Link to="/reports">Full Reports</Link>
            </Button>
          </CardHeader>
          <CardContent className="h-72">
            {incomeQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={incomeQuery.data?.monthlySeries ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF2" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#5E6C84' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#5E6C84' }} />
                  <Tooltip
                    formatter={(value) => formatINR(Number(value || 0))}
                    contentStyle={{
                      borderRadius: 12,
                      borderColor: '#E5EAF2',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    dataKey="income"
                    name="Revenue (INR)"
                    fill="#16A36A"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="expenses"
                    name="Expenses (INR)"
                    fill="#082B59"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BedDouble className="h-4 w-4 text-[#1769D2]" />
                Occupancy Analytics by Floor
              </CardTitle>
              <CardDescription>
                Occupied vs available bed capacity across floors
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
              <Link to="/rooms-beds">Room Grid</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#5E6C84]">Overall Bed Utilization</span>
                <span className="font-bold tabular-nums text-[#082B59]">
                  {occupiedBeds} / {totalBeds} beds ({occupancyPct}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E5EAF2]">
                <div
                  className="h-full rounded-full bg-[#16A36A] transition-all duration-300"
                  style={{ width: `${Math.min(100, occupancyPct)}%` }}
                />
              </div>
            </div>

            <div className="h-56">
              {occupancyQuery.isLoading ? (
                <Skeleton className="h-full w-full" />
              ) : (occupancyQuery.data?.floorOccupancy.length ?? 0) === 0 ? (
                <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-[#E5EAF2] text-xs text-[#5E6C84]">
                  Add rooms and beds to display floor-wise occupancy analytics.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={occupancyQuery.data?.floorOccupancy ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF2" />
                    <XAxis dataKey="floor" tick={{ fontSize: 12, fill: '#5E6C84' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#5E6C84' }} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        borderColor: '#E5EAF2',
                        fontSize: 12,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey="occupiedBeds"
                      name="Occupied"
                      fill="#082B59"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar
                      dataKey="vacantBeds"
                      name="Available"
                      fill="#1769D2"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Collection Trend Chart */}
      <Card>
        <CardHeader>
          <CardTitle>Rent Collection &amp; Verification Trend</CardTitle>
          <CardDescription>
            Verified collections vs payments awaiting admin approval
          </CardDescription>
        </CardHeader>
        <CardContent className="h-60">
          {incomeQuery.isLoading ? (
            <Skeleton className="h-full w-full" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={incomeQuery.data?.monthlySeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF2" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#5E6C84' }} />
                <YAxis tick={{ fontSize: 12, fill: '#5E6C84' }} />
                <Tooltip
                  formatter={(value) => formatINR(Number(value || 0))}
                  contentStyle={{
                    borderRadius: 12,
                    borderColor: '#E5EAF2',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="income"
                  name="Verified Collected"
                  stroke="#16A36A"
                  strokeWidth={2}
                  fill="#DCFCE7"
                />
                <Area
                  type="monotone"
                  dataKey="pendingApproval"
                  name="Pending Approval"
                  stroke="#1769D2"
                  strokeWidth={2}
                  fill="#DBEAFE"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Next 5 Days Rent Dues */}
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base text-[#082B59]">Next 5 Days Rent Dues</CardTitle>
            <CardDescription>
              Active residents whose monthly rent due date falls within the next 5 days
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={async () => {
                try {
                  const res = await apiSend<{ checked: number; sent: number }>(
                    '/api/rent-reminders/run',
                    'POST',
                    {}
                  );
                  alert(`Checked ${res.checked} resident(s), sent ${res.sent} reminder email(s).`);
                } catch (err: unknown) {
                  alert(err instanceof Error ? err.message : 'Failed to send reminders');
                }
              }}
            >
              Send Email Reminders
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/payments">View Payments</Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {(upcomingDuesQuery.data?.upcoming ?? []).length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-500">
              No rent dues in the next 5 days.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {(upcomingDuesQuery.data?.upcoming ?? []).map((item) => (
                <div
                  key={item._id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
                >
                  <div>
                    <span className="font-semibold text-[#082B59]">{item.fullName}</span>
                    {item.residentCode && (
                      <span className="ml-2 text-xs text-slate-400">{item.residentCode}</span>
                    )}
                    {item.mobile && (
                      <span className="ml-3 inline-flex items-center gap-2">
                        <a
                          href={`tel:${item.mobile.replace(/\D/g, '').length === 10 ? `+91${item.mobile.replace(/\D/g, '')}` : item.mobile}`}
                          className="inline-flex items-center rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-[#082B59] hover:bg-slate-200"
                        >
                          Call
                        </a>
                        <a
                          href={`https://wa.me/${item.mobile.replace(/\D/g, '').length === 10 ? `91${item.mobile.replace(/\D/g, '')}` : item.mobile.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello ${item.fullName}, this is a gentle reminder from Sri Srinivasa Boys Hostel. Your monthly rent of ₹${item.monthlyRent} is due ${item.daysLeft === 0 ? 'today' : `in ${item.daysLeft} day(s)`}. Please pay on time. Thank you!`)}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          WhatsApp
                        </a>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-[#082B59] tabular-nums">
                      {formatINR(item.monthlyRent)}
                    </span>
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                      {item.daysLeft === 0 ? 'Due Today' : `In ${item.daysLeft}d`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Recent Transactions & Recent Resident Registrations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>Latest rent, deposit &amp; UPI payment submissions</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
              <Link to="/payments">View All</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Resident</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(summaryQuery.data?.recentPayments.length ?? 0) === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-[#5E6C84]">
                      No transactions recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  summaryQuery.data?.recentPayments.map((pay) => (
                    <TableRow key={pay._id}>
                      <TableCell>
                        <div className="font-semibold text-[#082B59]">
                          {pay.residentId?.fullName || 'Resident'}
                        </div>
                        <div className="text-[11px] text-[#5E6C84] tabular-nums">
                          {formatDateShort(pay.paymentDate)}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs font-medium text-[#5E6C84]">{pay.mode}</TableCell>
                      <TableCell className="tabular-nums font-bold text-[#082B59]">
                        {formatINR(pay.amount)}
                      </TableCell>
                      <TableCell
                        className={
                          pay.verificationStatus === 'VERIFIED_APPROVED'
                            ? 'text-[#16A36A] font-semibold text-xs'
                            : pay.verificationStatus === 'REJECTED'
                            ? 'text-red-600 font-semibold text-xs'
                            : 'text-amber-700 font-semibold text-xs'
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
              <CardTitle>Recent Resident Registrations</CardTitle>
              <CardDescription>Latest onboarding &amp; confirmed bed allocations</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
              <Link to="/admissions">View All</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Resident</TableHead>
                  <TableHead>Room / Bed</TableHead>
                  <TableHead>Monthly Rent</TableHead>
                  <TableHead>Joined</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(summaryQuery.data?.recentAdmissions.length ?? 0) === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-[#5E6C84]">
                      No resident registrations recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  summaryQuery.data?.recentAdmissions.map((adm) => (
                    <TableRow key={adm._id}>
                      <TableCell>
                        <div className="font-semibold text-[#082B59]">
                          {adm.residentId?.fullName || 'Resident'}
                        </div>
                        <div className="text-[11px] font-mono text-[#5E6C84]">
                          {adm.residentId?.residentCode}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        Room {adm.roomId?.roomNumber || '—'} · {adm.bedId?.bedCode || '—'}
                      </TableCell>
                      <TableCell className="tabular-nums font-semibold">
                        {formatINR(adm.monthlyRent)}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs text-[#5E6C84]">
                        {formatDateShort(adm.admissionDate)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      {/* Upcoming Rent Payments + Vacating Residents + Recent Activities */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Upcoming Rent Payments</CardTitle>
              <CardDescription>Open rent invoices sorted by earliest due date</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
              <Link to="/payments">Manage Dues</Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Resident</TableHead>
                  <TableHead>Billing Month</TableHead>
                  <TableHead>Balance Due</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(summaryQuery.data?.upcomingRentReminders.length ?? 0) === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-[#5E6C84]">
                      <CheckCircle2 className="mx-auto mb-1.5 h-5 w-5 text-[#16A36A]" />
                      All upcoming rent invoices are settled.
                    </TableCell>
                  </TableRow>
                ) : (
                  summaryQuery.data?.upcomingRentReminders.map((inv) => (
                    <TableRow key={inv._id}>
                      <TableCell>
                        <div className="font-semibold text-[#082B59]">
                          {inv.residentId?.fullName || 'Resident'}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[#5E6C84]">
                          {inv.residentId?.mobile || '—'}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono tabular-nums text-xs">
                        {inv.billingMonth}
                      </TableCell>
                      <TableCell className="tabular-nums font-bold text-[#082B59]">
                        {formatINR(inv.balanceDue)}
                      </TableCell>
                      <TableCell className="tabular-nums text-xs">
                        {formatDateShort(inv.dueDate)}
                      </TableCell>
                      <TableCell
                        className={`text-xs font-semibold ${
                          inv.status === 'OVERDUE' ? 'text-red-600' : 'text-amber-700'
                        }`}
                      >
                        {inv.status}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <UserMinus className="h-4 w-4 text-amber-600" />
                  Vacating Residents
                </CardTitle>
                <CardDescription>Notice period &amp; recent departures</CardDescription>
              </div>
              <Button asChild variant="ghost" size="sm" className="text-xs">
                <Link to="/residents">Directory</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(summaryQuery.data?.vacatingResidents?.length ?? 0) === 0 ? (
                <p className="py-4 text-center text-xs text-[#5E6C84]">
                  No residents currently on notice or recently vacated.
                </p>
              ) : (
                summaryQuery.data?.vacatingResidents?.map((vr) => (
                  <div
                    key={vr._id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E5EAF2] bg-[#F5F7FB]/60 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#082B59]">
                        {vr.fullName}
                      </div>
                      <div className="text-[11px] text-[#5E6C84]">
                        {vr.roomNumber !== '—'
                          ? `Room ${vr.roomNumber} · ${vr.bedCode}`
                          : vr.residentCode || 'Check-out'}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-[11px] font-semibold ${
                          vr.stage === 'NOTICE_PERIOD' ? 'text-amber-700' : 'text-[#5E6C84]'
                        }`}
                      >
                        {vr.stage === 'NOTICE_PERIOD' ? 'Notice Period' : 'Vacated'}
                      </div>
                      <div className="text-[10px] tabular-nums text-[#5E6C84]">
                        {formatDateShort(vr.date)}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#1769D2]" />
                Recent Activities
              </CardTitle>
              <CardDescription>Latest audited actions in this hostel</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(summaryQuery.data?.recentActivities?.length ?? 0) === 0 ? (
                <p className="py-4 text-center text-xs text-[#5E6C84]">
                  Activity logs will appear as team operations run.
                </p>
              ) : (
                summaryQuery.data?.recentActivities?.slice(0, 5).map((act) => (
                  <div
                    key={act._id}
                    className="flex items-start justify-between gap-2 border-b border-[#E5EAF2] pb-2 last:border-b-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[#172B4D]">
                        {act.action.replaceAll('_', ' ')}
                      </div>
                      <div className="truncate text-[11px] text-[#5E6C84]">
                        {act.userId?.name || act.actorRole} · {act.resource}
                      </div>
                    </div>
                    <div className="shrink-0 text-[10px] tabular-nums text-[#5E6C84]">
                      {formatDateShort(act.timestamp)}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
