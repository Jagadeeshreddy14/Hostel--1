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
import { BedDouble, CreditCard, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiGet } from '../lib/apiClient';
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

  if (summaryQuery.isError) {
    return (
      <Card className="p-6 border-red-200 bg-red-50/40">
        <h2 className="text-base font-semibold text-red-800">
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
  const kpiItems = [
    { label: 'Total Residents', value: stats?.totalResidents ?? 0, format: 'num' },
    { label: 'Active Residents', value: stats?.activeResidents ?? 0, format: 'num' },
    { label: 'Total Rooms', value: stats?.totalRooms ?? 0, format: 'num' },
    { label: 'Total Beds', value: stats?.totalBeds ?? 0, format: 'num' },
    { label: 'Occupied Beds', value: stats?.occupiedBeds ?? 0, format: 'num' },
    { label: 'Vacant Beds', value: stats?.vacantBeds ?? 0, format: 'num' },
    { label: 'New Admissions (Month)', value: stats?.newAdmissionsThisMonth ?? 0, format: 'num' },
    { label: 'Vacated (Month)', value: stats?.vacatedResidentsThisMonth ?? 0, format: 'num' },
    { label: 'Monthly Rent Collection', value: stats?.monthlyRentCollection ?? 0, format: 'inr' },
    { label: 'Pending Rent', value: stats?.pendingRent ?? 0, format: 'inr' },
    { label: 'Monthly Expenses', value: stats?.monthlyExpenses ?? 0, format: 'inr' },
    { label: 'Total Verified Income', value: stats?.totalIncome ?? 0, format: 'inr' },
  ];

  const occupancyPct =
    (stats?.totalBeds ?? 0) > 0
      ? Math.round(((stats?.occupiedBeds ?? 0) / (stats?.totalBeds ?? 1)) * 100)
      : 0;

  const isEmptyDatabase =
    !summaryQuery.isLoading &&
    stats &&
    stats.totalRooms === 0 &&
    stats.totalResidents === 0;

  return (
    <div className="space-y-6">
      <Card className="border-slate-200 bg-white">
        <CardContent className="p-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs text-slate-500">
                {user?.hostelName || 'Sri Srinivasa Boys Hostel'}
                <span aria-hidden="true"> · </span>
                {user?.roleLabel || user?.role || 'Hostel Operations'}
                <span aria-hidden="true"> · </span>
                <span className="tabular-nums font-medium text-[#0B1F3A]">
                  Occupancy {occupancyPct}%
                </span>
              </p>
              <h2 className="mt-1 text-xl font-semibold text-[#0B1F3A]">
                Hostel Operations &amp; Financial Overview
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasPermission('admissions:write') && (
                <Button asChild variant="emerald" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/admissions">
                    <UserPlus className="h-3.5 w-3.5" />
                    New Admission
                  </Link>
                </Button>
              )}
              {hasPermission('payments:submit') && (
                <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/payments">
                    <CreditCard className="h-3.5 w-3.5" />
                    Record Payment
                  </Link>
                </Button>
              )}
              {hasPermission('rooms:read') && (
                <Button asChild variant="outline" size="sm" className="whitespace-nowrap shrink-0">
                  <Link to="/rooms-beds">
                    <BedDouble className="h-3.5 w-3.5" />
                    Rooms &amp; Beds
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {isEmptyDatabase && (
        <Card className="border-slate-200 bg-white p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#0B1F3A]">
                Hostel Database Ready — Start Adding Rooms &amp; Residents
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Connected to MongoDB. Create your first rooms and beds, then admit residents to populate live analytics.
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

      {/* 12 Live KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiItems.map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="p-4">
              <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
              {summaryQuery.isLoading ? (
                <Skeleton className="mt-2 h-7 w-24" />
              ) : (
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-[#0B1F3A]">
                  {kpi.format === 'inr' ? formatINR(kpi.value) : kpi.value}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 3 Analytics Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Floor Occupancy Overview</CardTitle>
            <CardDescription>Occupied vs vacant beds grouped by floor</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {occupancyQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (occupancyQuery.data?.floorOccupancy.length ?? 0) === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-md">
                Add rooms and beds to view floor occupancy chart.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={occupancyQuery.data?.floorOccupancy ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="floor" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} allowDecimals={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="occupiedBeds" name="Occupied" fill="#0B1F3A" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="vacantBeds" name="Vacant" fill="#059669" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly Income vs Expenses</CardTitle>
            <CardDescription>Verified collections against recorded hostel expenses (6 months)</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {incomeQuery.isLoading ? (
              <Skeleton className="h-full w-full" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={incomeQuery.data?.monthlySeries ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="income" name="Verified Income (INR)" fill="#059669" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses (INR)" fill="#0B1F3A" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Payment Collection Trend</CardTitle>
          <CardDescription>Verified collections vs pending screenshot approvals</CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          {incomeQuery.isLoading ? (
            <Skeleton className="h-full w-full" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={incomeQuery.data?.monthlySeries ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="income"
                  name="Verified Collected"
                  stroke="#059669"
                  fill="#D1FAE5"
                />
                <Area
                  type="monotone"
                  dataKey="pendingApproval"
                  name="Pending Approval"
                  stroke="#0B1F3A"
                  fill="#E2E8F0"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Operational Tables */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Admissions</CardTitle>
              <CardDescription>Latest confirmed resident bed allocations</CardDescription>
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
                  <TableHead>Rent</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(summaryQuery.data?.recentAdmissions.length ?? 0) === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                      No admissions recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  summaryQuery.data?.recentAdmissions.map((adm) => (
                    <TableRow key={adm._id}>
                      <TableCell className="font-medium text-[#0B1F3A]">
                        {adm.residentId?.fullName || 'Resident'}
                        <div className="text-[11px] font-mono text-slate-500">
                          {adm.residentId?.residentCode}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono">
                        {adm.roomId?.roomNumber || '—'} · {adm.bedId?.bedCode || '—'}
                      </TableCell>
                      <TableCell className="tabular-nums">{formatINR(adm.monthlyRent)}</TableCell>
                      <TableCell className="tabular-nums">{formatDateShort(adm.admissionDate)}</TableCell>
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
              <CardTitle>Recent Payments</CardTitle>
              <CardDescription>Latest rent &amp; deposit entries</CardDescription>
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
                    <TableCell colSpan={4} className="text-center py-6 text-slate-500">
                      No payments recorded yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  summaryQuery.data?.recentPayments.map((pay) => (
                    <TableRow key={pay._id}>
                      <TableCell className="font-medium text-[#0B1F3A]">
                        {pay.residentId?.fullName || 'Resident'}
                      </TableCell>
                      <TableCell>{pay.mode}</TableCell>
                      <TableCell className="tabular-nums font-medium">{formatINR(pay.amount)}</TableCell>
                      <TableCell
                        className={
                          pay.verificationStatus === 'VERIFIED_APPROVED'
                            ? 'text-[#059669] font-medium'
                            : pay.verificationStatus === 'REJECTED'
                            ? 'text-red-600 font-medium'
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
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upcoming Rent Reminders</CardTitle>
          <CardDescription>Open rent invoices ordered by earliest due date</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Resident</TableHead>
                <TableHead>Mobile</TableHead>
                <TableHead>Billing Month</TableHead>
                <TableHead>Balance Due</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(summaryQuery.data?.upcomingRentReminders.length ?? 0) === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-6 text-slate-500">
                    No pending rent invoices due.
                  </TableCell>
                </TableRow>
              ) : (
                summaryQuery.data?.upcomingRentReminders.map((inv) => (
                  <TableRow key={inv._id}>
                    <TableCell className="font-medium text-[#0B1F3A]">
                      {inv.residentId?.fullName || 'Resident'}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">
                      {inv.residentId?.mobile || '—'}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">{inv.billingMonth}</TableCell>
                    <TableCell className="tabular-nums font-semibold">{formatINR(inv.balanceDue)}</TableCell>
                    <TableCell className="tabular-nums">{formatDateShort(inv.dueDate)}</TableCell>
                    <TableCell className="text-amber-700 font-medium">{inv.status}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};
