import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, CheckCircle2, FileLock2, KeyRound, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiSend } from '../../lib/apiClient';
import { formatINR } from '../../lib/utils';
import type { BedItem, RentPlanOption } from '../rooms/types';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input, Label, SelectField } from '../ui/input';

interface Props {
  open: boolean;
  mode: 'ADMISSION' | 'RESIDENT';
  onClose: () => void;
}

interface InitialDocDraft {
  docType: 'PROFILE_PHOTO' | 'AADHAAR_FRONT';
  fileName: string;
  mimeType: string;
  content: string;
}

function maskPreviewId(raw: string): string {
  const clean = raw.trim().replace(/\s+/g, '');
  if (!clean) return 'Not entered';
  if (clean.length <= 4) return clean;
  return `${'X'.repeat(Math.max(4, clean.length - 4))}-${clean.slice(-4)}`;
}

function generateAdmissionPortalPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const all = upper + lower + digits;
  const buf = new Uint32Array(10);
  crypto.getRandomValues(buf);
  return [
    upper[buf[0] % upper.length],
    lower[buf[1] % lower.length],
    digits[buf[2] % digits.length],
    digits[buf[3] % digits.length],
    ...Array.from(buf.slice(4), (n) => all[n % all.length]),
  ].join('');
}

export const ResidentAdmissionModal: React.FC<Props> = ({ open, mode, onClose }) => {
  const queryClient = useQueryClient();
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [emailVerified, setEmailVerified] = useState(false);
  const [bedSearch, setBedSearch] = useState('');
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;

  const [form, setForm] = useState({
    fullName: '',
    mobile: '',
    alternateMobile: '',
    emergencyContact: '',
    emergencyContactName: '',
    emergencyContactRelation: 'Parent',
    guardianName: '',
    guardianRelation: 'Father / Parent',
    guardianMobile: '',
    email: '',
    dateOfBirth: '',
    gender: 'MALE' as 'MALE' | 'FEMALE' | 'OTHER',
    bloodGroup: '',
    occupationOrCollege: '',
    organizationOrInstitution: '',
    addressLine1: '',
    city: 'Hyderabad',
    state: 'Telangana',
    pinCode: '',
    idProofType: 'AADHAAR' as 'AADHAAR' | 'PAN' | 'PASSPORT' | 'DRIVING_LICENSE' | 'COLLEGE_ID',
    idNumber: '',
    rentPlanId: '',
    bedId: '',
    monthlyRent: '6500',
    securityDeposit: '5000',
    advancePaid: '0',
    joiningDate: new Date().toISOString().slice(0, 10),
    admissionSource: 'WALK_IN' as 'WALK_IN' | 'ONLINE' | 'REFERRAL',
    agreementAccepted: true,
    notes: '',
    enablePortal: false,
    portalPassword: '',
  });

  const [initialDocs, setInitialDocs] = useState<InitialDocDraft[]>([]);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setInitialDocs([]);
    setForm({
      fullName: '',
      mobile: '',
      alternateMobile: '',
      emergencyContact: '',
      emergencyContactName: '',
      emergencyContactRelation: 'Parent',
      guardianName: '',
      guardianRelation: 'Father / Parent',
      guardianMobile: '',
      email: '',
      dateOfBirth: '',
      gender: 'MALE',
      bloodGroup: '',
      occupationOrCollege: '',
      organizationOrInstitution: '',
      addressLine1: '',
      city: 'Hyderabad',
      state: 'Telangana',
      pinCode: '',
      idProofType: 'AADHAAR',
      idNumber: '',
      rentPlanId: '',
      bedId: '',
      monthlyRent: '6500',
      securityDeposit: '5000',
      advancePaid: '0',
      joiningDate: new Date().toISOString().slice(0, 10),
      admissionSource: 'WALK_IN',
      agreementAccepted: true,
      notes: '',
      enablePortal: false,
      portalPassword: '',
    });
  }, [open, mode]);

  const bedsQuery = useQuery({
    queryKey: ['vacant-beds-onboarding'],
    queryFn: () => apiGet<{ items: BedItem[] }>('/api/beds?status=AVAILABLE&limit=200'),
    enabled: open,
  });

  const rentPlansQuery = useQuery({
    queryKey: ['rent-plans-onboarding'],
    queryFn: () => apiGet<{ items: RentPlanOption[] }>('/api/rent-plans?status=ACTIVE'),
    enabled: open,
  });

  const submitMutation = useMutation({
    mutationFn: () => {
      const payload = {
        fullName: form.fullName.trim(),
        mobile: form.mobile.trim(),
        alternateMobile: form.alternateMobile.trim() || undefined,
        emergencyContact: form.emergencyContact.trim(),
        emergencyContactName: form.emergencyContactName.trim() || undefined,
        emergencyContactRelation: form.emergencyContactRelation.trim() || undefined,
        guardianName: form.guardianName.trim() || undefined,
        guardianRelation: form.guardianRelation.trim() || undefined,
        guardianMobile: form.guardianMobile.trim() || undefined,
        email: form.email.trim() || '',
        dateOfBirth: form.dateOfBirth || undefined,
        gender: form.gender,
        bloodGroup: form.bloodGroup.trim() || undefined,
        occupationOrCollege: form.occupationOrCollege.trim() || undefined,
        organizationOrInstitution: form.organizationOrInstitution.trim() || undefined,
        permanentAddress: {
          line1: form.addressLine1.trim() || undefined,
          city: form.city.trim() || undefined,
          state: form.state.trim() || undefined,
          pinCode: form.pinCode.trim() || undefined,
        },
        idProofType: form.idProofType,
        idNumber: isOnline ? form.idNumber.trim() || undefined : undefined,
        rentPlanId: form.rentPlanId || undefined,
        bedId: form.bedId || undefined,
        monthlyRent: Number(form.monthlyRent) || 0,
        securityDeposit: Number(form.securityDeposit) || 0,
        advancePaid: Number(form.advancePaid) || 0,
        joiningDate: form.joiningDate || undefined,
        admissionSource: form.admissionSource,
        agreementAccepted: form.agreementAccepted,
        notes: form.notes.trim() || undefined,
        portalPassword:
          isOnline && form.enablePortal && form.portalPassword.trim()
            ? form.portalPassword.trim()
            : undefined,
        initialDocuments: isOnline && initialDocs.length > 0 ? initialDocs : undefined,
      };

      return apiSend<{
        queuedOffline?: boolean;
        portalAccount?: { exists: boolean } | null;
        portalWarning?: string;
      }>(
        mode === 'ADMISSION' ? '/api/admissions' : '/api/residents',
        'POST',
        payload,
        { entityType: mode === 'ADMISSION' ? 'ADMISSION' : 'RESIDENT' }
      );
    },
    onSuccess: (res) => {
      if (res.queuedOffline) {
        toast.success('Saved offline as a provisional entry. It will sync automatically once online.');
      } else {
        toast.success(
          res.portalAccount
            ? 'Saved and Resident Portal login activated for their mobile number.'
            : mode === 'ADMISSION'
            ? 'Admission confirmed, bed locked, and KYC encrypted.'
            : 'Resident profile registered successfully.'
        );
        if (res.portalWarning) {
          toast.warning(res.portalWarning);
        }
      }
      onClose();
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
      void queryClient.invalidateQueries({ queryKey: ['resident-stats'] });
      void queryClient.invalidateQueries({ queryKey: ['admissions'] });
      void queryClient.invalidateQueries({ queryKey: ['rooms'] });
      void queryClient.invalidateQueries({ queryKey: ['room-occupancy'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Unable to save resident.'),
  });

  const handleAttachDoc = (
    docType: 'PROFILE_PHOTO' | 'AADHAAR_FRONT',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type.toLowerCase())) {
      toast.error('Supported formats: JPEG, PNG, WebP, or PDF.');
      return;
    }
    if (file.size > 1.8 * 1024 * 1024) {
      toast.error('Please keep onboarding attachments under 1.8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (!content) return;
      setInitialDocs((prev) => [
        ...prev.filter((d) => d.docType !== docType),
        { docType, fileName: file.name, mimeType: file.type, content },
      ]);
    };
    reader.readAsDataURL(file);
  };

  const handleSelectRentPlan = (planId: string) => {
    const chosen = (rentPlansQuery.data?.items || []).find((p) => p._id === planId);
    setForm((prev) => ({
      ...prev,
      rentPlanId: planId,
      monthlyRent: chosen ? String(chosen.monthlyRent) : prev.monthlyRent,
      securityDeposit: chosen ? String(chosen.securityDeposit) : prev.securityDeposit,
    }));
  };

  const handleSelectBed = (bedId: string) => {
    const chosen = (bedsQuery.data?.items || []).find((b) => b._id === bedId);
    const roomObj =
      chosen && typeof chosen.roomId === 'object' && chosen.roomId !== null ? chosen.roomId : null;
    setForm((prev) => ({
      ...prev,
      bedId,
      monthlyRent:
        !prev.rentPlanId && roomObj?.monthlyRent ? String(roomObj.monthlyRent) : prev.monthlyRent,
    }));
  };

  const validateStepAndNext = () => {
    if (step === 1) {
      if (form.fullName.trim().length < 2) {
        toast.error('Enter resident full name (at least 2 characters).');
        return;
      }
      if (!/^[6-9]\d{9}$/.test(form.mobile.trim())) {
        toast.error('Enter a valid 10-digit Indian mobile number.');
        return;
      }
      if (!/^[6-9]\d{9}$/.test(form.emergencyContact.trim())) {
        toast.error('Enter a valid 10-digit emergency contact mobile number.');
        return;
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(3);
      return;
    }
    if (step === 3) {
      if (mode === 'ADMISSION' && !form.bedId) {
        toast.error('Select an available bed to confirm formal admission.');
        return;
      }
      setStep(4);
    }
  };

  const selectedBed = (bedsQuery.data?.items || []).find((b) => b._id === form.bedId);
  const selectedBedRoom =
    selectedBed && typeof selectedBed.roomId === 'object' && selectedBed.roomId !== null
      ? selectedBed.roomId
      : null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {mode === 'ADMISSION' ? 'Guided Resident Admission' : 'Register New Resident'}
          </DialogTitle>
          <DialogDescription>
            {mode === 'ADMISSION'
              ? 'Step-by-step onboarding, AES-256-GCM KYC capture, rent plan assignment, and atomic bed lock.'
              : 'Create a resident profile with optional bed allocation and encrypted KYC capture.'}
          </DialogDescription>
        </DialogHeader>

        {/* Step Indicator */}
        <div className="grid grid-cols-4 gap-2 border-b border-slate-200 pb-3 text-[11px] font-medium">
          {[
            { num: 1, label: '1. Personal & Contacts' },
            { num: 2, label: '2. KYC & Documents' },
            { num: 3, label: '3. Plan & Bed' },
            { num: 4, label: '4. Confirm' },
          ].map((item) => (
            <div
              key={item.num}
              className={`border-b-2 pb-1.5 ${
                step === item.num
                  ? 'border-[#0B1F3A] text-[#0B1F3A] font-semibold'
                  : step > item.num
                  ? 'border-[#059669] text-[#059669]'
                  : 'border-slate-200 text-slate-400'
              }`}
            >
              {item.label}
            </div>
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Full Name *</Label>
                <Input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="e.g., Sai Kiran Reddy"
                />
              </div>
              <div className="space-y-1">
                <Label>Primary Mobile (10 digits) *</Label>
                <Input
                  required
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  placeholder="9876543210"
                />
              </div>
              <div className="space-y-1">
                <Label>Emergency Contact Mobile *</Label>
                <Input
                  required
                  value={form.emergencyContact}
                  onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                  placeholder="9848012345"
                />
              </div>
              <div className="space-y-1">
                <Label>Emergency Contact Name</Label>
                <Input
                  value={form.emergencyContactName}
                  onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
                  placeholder="Parent / Local Guardian"
                />
              </div>
              <div className="space-y-1">
                <Label>Guardian Name</Label>
                <Input
                  value={form.guardianName}
                  onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Guardian Mobile</Label>
                <Input
                  value={form.guardianMobile}
                  onChange={(e) => setForm({ ...form, guardianMobile: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Email Address (Optional)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!form.email.includes('@')}
                    onClick={async () => {
                      try {
                        const res = await fetch('/api/auth/otp/request-register', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            email: form.email.trim(),
                            name: form.fullName.trim() || 'Resident',
                          }),
                        });
                        const data = await res.json();
                        if (!res.ok) throw new Error(data.error || 'Failed to send OTP');
                        setOtpSent(true);
                        setEmailVerified(false);
                        toast.success(`Verification OTP sent to ${form.email.trim()}`);
                      } catch (err: unknown) {
                        toast.error(err instanceof Error ? err.message : 'Failed to send OTP');
                      }
                    }}
                  >
                    {emailVerified ? 'Verified' : 'Verify'}
                  </Button>
                </div>
                {otpSent && !emailVerified && (
                  <div className="mt-2 flex items-center gap-2">
                    <Input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP"
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={otpCode.length !== 6}
                      onClick={async () => {
                        try {
                          const res = await fetch('/api/auth/otp/verify-register-code', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              email: form.email.trim(),
                              otp: otpCode,
                            }),
                          });
                          const data = await res.json();
                          if (!res.ok) throw new Error(data.error || 'Invalid OTP');
                          setEmailVerified(true);
                          toast.success('Email verified!');
                        } catch (err: unknown) {
                          toast.error(err instanceof Error ? err.message : 'Invalid OTP');
                        }
                      }}
                    >
                      Confirm OTP
                    </Button>
                  </div>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>Date of Birth</Label>
                  <Input
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Blood Group</Label>
                  <Input
                    value={form.bloodGroup}
                    onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                    placeholder="O+"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Course / Occupation</Label>
                <Input
                  value={form.occupationOrCollege}
                  onChange={(e) => setForm({ ...form, occupationOrCollege: e.target.value })}
                  placeholder="B.Tech / Software Engineer"
                />
              </div>
              <div className="space-y-1">
                <Label>College / Organization</Label>
                <Input
                  value={form.organizationOrInstitution}
                  onChange={(e) => setForm({ ...form, organizationOrInstitution: e.target.value })}
                  placeholder="OU / TCS Hyderabad"
                />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label>Permanent Address Line</Label>
                <Input
                  value={form.addressLine1}
                  onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                  placeholder="H.No, Street, Mandal / Locality"
                />
              </div>
              <div className="space-y-1">
                <Label>City / Town</Label>
                <Input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label>State</Label>
                  <Input
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>PIN Code</Label>
                  <Input
                    value={form.pinCode}
                    onChange={(e) => setForm({ ...form, pinCode: e.target.value })}
                    placeholder="500060"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 text-xs">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 flex items-start gap-2.5">
              <FileLock2 className="h-4 w-4 text-[#059669] shrink-0 mt-0.5" />
              <div className="text-slate-600">
                <p className="font-semibold text-[#0B1F3A]">Server-Side AES-256-GCM Protection</p>
                <p className="mt-0.5">
                  Government ID numbers are masked in general views and encrypted before storage. Only authorized roles or the resident themselves can decrypt KYC files.
                </p>
              </div>
            </div>

            {!isOnline && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-900">
                Offline mode active: plaintext ID numbers and file attachments are disabled while offline. You can complete KYC document uploads once internet reconnects.
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>ID Proof Type</Label>
                <SelectField
                  value={form.idProofType}
                  onChange={(e) =>
                    setForm({ ...form, idProofType: e.target.value as typeof form.idProofType })
                  }
                >
                  <option value="AADHAAR">Aadhaar Card</option>
                  <option value="PAN">PAN Card</option>
                  <option value="COLLEGE_ID">College / Employee ID</option>
                  <option value="DRIVING_LICENSE">Driving License</option>
                  <option value="PASSPORT">Passport</option>
                </SelectField>
              </div>
              <div className="space-y-1">
                <Label>ID Number (Optional, Encrypted on Server)</Label>
                <Input
                  disabled={!isOnline}
                  value={form.idNumber}
                  onChange={(e) => setForm({ ...form, idNumber: e.target.value })}
                  placeholder={isOnline ? 'e.g., 123456789012' : 'Available when online'}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1 rounded-md border border-slate-200 p-3">
                <Label>Profile Photo (Optional)</Label>
                <Input
                  disabled={!isOnline}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => handleAttachDoc('PROFILE_PHOTO', e)}
                />
                {initialDocs.find((d) => d.docType === 'PROFILE_PHOTO') && (
                  <p className="text-[#059669] pt-1">
                    Attached: {initialDocs.find((d) => d.docType === 'PROFILE_PHOTO')?.fileName}
                  </p>
                )}
              </div>
              <div className="space-y-1 rounded-md border border-slate-200 p-3">
                <Label>Aadhaar / ID Proof Scan (Optional)</Label>
                <Input
                  disabled={!isOnline}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => handleAttachDoc('AADHAAR_FRONT', e)}
                />
                {initialDocs.find((d) => d.docType === 'AADHAAR_FRONT') && (
                  <p className="text-[#059669] pt-1">
                    Attached: {initialDocs.find((d) => d.docType === 'AADHAAR_FRONT')?.fileName}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Rent Plan (Auto-fills Rent &amp; Deposit)</Label>
                <SelectField
                  value={form.rentPlanId}
                  onChange={(e) => handleSelectRentPlan(e.target.value)}
                >
                  <option value="">Custom / Use Room Default</option>
                  {(rentPlansQuery.data?.items || []).map((plan) => (
                    <option key={plan._id} value={plan._id}>
                      {plan.roomTypeLabel} ({plan.sharingType}-Sharing · {formatINR(plan.monthlyRent)})
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="space-y-1">
                <Label>
                  Available Bed {mode === 'ADMISSION' ? '*' : '(Optional)'}
                </Label>
                <Input
                  type="text"
                  value={bedSearch}
                  onChange={(e) => setBedSearch(e.target.value)}
                  placeholder="Search room or bed (e.g. G-1, A-2)..."
                  className="mb-2"
                />
                <SelectField
                  value={form.bedId}
                  onChange={(e) => handleSelectBed(e.target.value)}
                >
                  <option value="">
                    {mode === 'ADMISSION' ? 'Select an available bed...' : 'Assign later'}
                  </option>
                  {(bedsQuery.data?.items || [])
                    .filter((b) => {
                      const q = bedSearch.trim().toLowerCase();
                      if (!q) return true;
                      const roomObj = typeof b.roomId === 'object' && b.roomId !== null ? b.roomId : null;
                      const roomNum = roomObj?.roomNumber || '';
                      return (
                        b.bedNumber.toLowerCase().includes(q) ||
                        roomNum.toLowerCase().includes(q)
                      );
                    })
                    .map((b) => {
                    const roomObj = typeof b.roomId === 'object' && b.roomId !== null ? b.roomId : null;
                    return (
                      <option key={b._id} value={b._id}>
                        {b.bedCode} · Room {roomObj?.roomNumber || '—'} ({formatINR(roomObj?.monthlyRent ?? 0)})
                      </option>
                    );
                  })}
                </SelectField>
              </div>
              <div className="space-y-1">
                <Label>Monthly Rent (INR) *</Label>
                <Input
                  type="number"
                  min={0}
                  required
                  value={form.monthlyRent}
                  onChange={(e) => setForm({ ...form, monthlyRent: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Security Deposit (INR) *</Label>
                <Input
                  type="number"
                  min={0}
                  required
                  value={form.securityDeposit}
                  onChange={(e) => setForm({ ...form, securityDeposit: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Joining / Admission Date</Label>
                <Input
                  type="date"
                  value={form.joiningDate}
                  onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Admission Source</Label>
                <SelectField
                  value={form.admissionSource}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      admissionSource: e.target.value as typeof form.admissionSource,
                    })
                  }
                >
                  <option value="WALK_IN">Walk-in Inquiry</option>
                  <option value="ONLINE">Online / Website</option>
                  <option value="REFERRAL">Resident Referral</option>
                </SelectField>
              </div>
              <div className="space-y-1">
                <Label>Advance Collected at Desk (INR)</Label>
                <Input
                  type="number"
                  min={0}
                  value={form.advancePaid}
                  onChange={(e) => setForm({ ...form, advancePaid: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>Admission Notes</Label>
                <Input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional remarks"
                />
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3 text-xs">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-2">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <span className="font-semibold text-[#0B1F3A] text-sm">{form.fullName}</span>
                <span className="font-mono text-slate-600">{form.mobile}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <p>
                  <span className="text-slate-500">Emergency:</span> {form.emergencyContact}
                </p>
                <p>
                  <span className="text-slate-500">ID Proof:</span> {form.idProofType} (
                  {maskPreviewId(form.idNumber)})
                </p>
                <p>
                  <span className="text-slate-500">Room / Bed:</span>{' '}
                  {selectedBed
                    ? `Room ${selectedBedRoom?.roomNumber || '—'} / ${selectedBed.bedCode}`
                    : 'Unassigned (Assign later)'}
                </p>
                <p>
                  <span className="text-slate-500">Encrypted Docs Queued:</span> {initialDocs.length}
                </p>
                <p className="tabular-nums">
                  <span className="text-slate-500">Monthly Rent:</span>{' '}
                  <span className="font-semibold text-[#0B1F3A]">
                    {formatINR(Number(form.monthlyRent) || 0)}
                  </span>
                </p>
                <p className="tabular-nums">
                  <span className="text-slate-500">Security Deposit:</span>{' '}
                  <span className="font-semibold text-[#059669]">
                    {formatINR(Number(form.securityDeposit) || 0)}
                  </span>
                </p>
              </div>
            </div>

            {isOnline && (
              <div className="rounded-md border border-slate-200 p-3 space-y-2.5">
                <label className="flex items-center gap-2 cursor-pointer font-medium text-[#0B1F3A]">
                  <input
                    type="checkbox"
                    checked={form.enablePortal}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        enablePortal: e.target.checked,
                        portalPassword:
                          e.target.checked && !prev.portalPassword
                            ? generateAdmissionPortalPassword()
                            : prev.portalPassword,
                      }))
                    }
                    className="h-4 w-4 accent-[#059669]"
                  />
                  <KeyRound className="h-3.5 w-3.5 text-[#059669]" />
                  <span>Activate Resident Portal Login immediately</span>
                </label>
                {form.enablePortal && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pl-6">
                    <div className="space-y-1">
                      <Label>Initial Portal Password (min 8, letters + numbers)</Label>
                      <div className="flex gap-1.5">
                        <Input
                          type="text"
                          value={form.portalPassword}
                          onChange={(e) => setForm({ ...form, portalPassword: e.target.value })}
                          className="font-mono"
                          placeholder="Min 8 chars (letters + digits)"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setForm({ ...form, portalPassword: generateAdmissionPortalPassword() })
                          }
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-600 self-end pb-1">
                      Resident signs in via Resident Login with mobile{' '}
                      <span className="font-mono font-semibold">{form.mobile}</span> and this password.
                    </p>
                  </div>
                )}
              </div>
            )}

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.agreementAccepted}
                onChange={(e) => setForm({ ...form, agreementAccepted: e.target.checked })}
                className="h-4 w-4 accent-[#059669]"
              />
              <span>
                Resident has accepted Sri Srinivasa Boys Hostel rules, notice period policy, and fee schedule.
              </span>
            </label>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-slate-200">
          <div>
            {step > 1 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            {step < 4 ? (
              <Button type="button" variant="emerald" onClick={validateStepAndNext}>
                Next
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="emerald"
                disabled={submitMutation.isPending || !form.agreementAccepted}
                onClick={() => submitMutation.mutate()}
              >
                <CheckCircle2 className="h-4 w-4" />
                {submitMutation.isPending
                  ? 'Saving...'
                  : mode === 'ADMISSION'
                  ? 'Confirm Admission'
                  : 'Register Resident'}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
