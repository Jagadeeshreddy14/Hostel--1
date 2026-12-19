import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileLock2,
  History,
  KeyRound,
  LogOut,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Unlock,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { apiGet, apiSend } from '../../lib/apiClient';
import { formatDateShort, formatINR } from '../../lib/utils';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Input, Label, SelectField } from '../ui/input';
import type { ResidentFullDetailResponse, ResidentProfile } from './types';

interface Props {
  residentId: string | null;
  onClose: () => void;
  onRequestVacate?: (resident: ResidentProfile) => void;
  initialTab?: 'OVERVIEW' | 'KYC' | 'HISTORY';
}

const ALLOWED_SAFE_DATA_URL_PREFIXES = [
  'data:image/jpeg;base64,',
  'data:image/jpg;base64,',
  'data:image/png;base64,',
  'data:image/webp;base64,',
  'data:application/pdf;base64,',
];

function buildSafeDocumentDataUrl(content: string, mimeType: string): string | null {
  const trimmed = content.trim();
  const lower = trimmed.toLowerCase();
  if (ALLOWED_SAFE_DATA_URL_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return trimmed;
  }
  const safeMime = mimeType.trim().toLowerCase();
  if (
    ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'].includes(safeMime) &&
    /^[A-Za-z0-9+/=]+$/.test(trimmed)
  ) {
    return `data:${safeMime};base64,${trimmed}`;
  }
  return null;
}

function generateStrongPortalPassword(): string {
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

const DOC_TYPE_OPTIONS = [
  { value: 'PROFILE_PHOTO', label: 'Profile Photo' },
  { value: 'AADHAAR_FRONT', label: 'Aadhaar Front' },
  { value: 'AADHAAR_BACK', label: 'Aadhaar Back' },
  { value: 'PAN_CARD', label: 'PAN Card' },
  { value: 'COLLEGE_ID', label: 'College / Work ID' },
  { value: 'POLICE_VERIFICATION', label: 'Police Verification' },
  { value: 'AGREEMENT', label: 'Hostel Agreement' },
  { value: 'ADMISSION_FORM', label: 'Signed Admission Form' },
];

export const ResidentProfileModal: React.FC<Props> = ({
  residentId,
  onClose,
  onRequestVacate,
  initialTab = 'OVERVIEW',
}) => {
  const queryClient = useQueryClient();
  const { user, hasPermission } = useAuth();
  const roleName = user?.roleName || user?.role || '';
  const isResidentRole = roleName === 'RESIDENT';
  const canWriteResident = hasPermission('residents:write') && !isResidentRole;
  const canVacateResident = hasPermission('residents:vacate') && !isResidentRole;
  const canUploadDocs =
    isResidentRole || hasPermission('documents:write') || hasPermission('residents:write');
  const canVerifyKyc =
    !isResidentRole &&
    ['SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER'].includes(roleName) &&
    hasPermission('documents:write');
  const canProvisionPortal =
    !isResidentRole &&
    ['SUPER_ADMIN', 'HOSTEL_OWNER', 'HOSTEL_ADMIN', 'HOSTEL_MANAGER', 'RECEPTIONIST'].includes(
      roleName
    ) &&
    (hasPermission('residents:write') || hasPermission('admissions:write'));

  const [activeTab, setActiveTab] = useState<'OVERVIEW' | 'KYC' | 'HISTORY'>(initialTab);
  const [editing, setEditing] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [noticeDate, setNoticeDate] = useState('');
  const [noticeNotes, setNoticeNotes] = useState('');

  const [editForm, setEditForm] = useState({
    fullName: '',
    mobile: '',
    alternateMobile: '',
    emergencyContact: '',
    emergencyContactName: '',
    guardianName: '',
    guardianMobile: '',
    email: '',
    occupationOrCollege: '',
    organizationOrInstitution: '',
    monthlyRent: '0',
    notes: '',
  });

  const [uploadDocType, setUploadDocType] = useState('AADHAAR_FRONT');
  const [uploadRemarks, setUploadRemarks] = useState('');
  const [uploadFile, setUploadFile] = useState<{
    fileName: string;
    mimeType: string;
    content: string;
  } | null>(null);
  const [kycRemarksInput, setKycRemarksInput] = useState('');
  const [previewDoc, setPreviewDoc] = useState<{
    fileName: string;
    mimeType: string;
    dataUrl: string;
  } | null>(null);
  const [decryptingDocId, setDecryptingDocId] = useState<string | null>(null);
  const [portalPasswordInput, setPortalPasswordInput] = useState('');
  const [portalEmailInput, setPortalEmailInput] = useState('');

  useEffect(() => {
    setActiveTab(initialTab);
    setEditing(false);
    setNoticeOpen(false);
    setPreviewDoc(null);
    setUploadFile(null);
    setUploadRemarks('');
    setPortalPasswordInput('');
  }, [residentId, initialTab]);

  const detailQuery = useQuery({
    queryKey: ['resident-detail', residentId],
    queryFn: () => apiGet<ResidentFullDetailResponse>(`/api/residents/${residentId}`),
    enabled: !!residentId,
  });

  const resident = detailQuery.data?.resident ?? null;

  useEffect(() => {
    if (!resident) return;
    setEditForm({
      fullName: resident.fullName || '',
      mobile: resident.mobile || '',
      alternateMobile: resident.alternateMobile || '',
      emergencyContact: resident.emergencyContact || '',
      emergencyContactName: resident.emergencyContactName || '',
      guardianName: resident.guardianName || '',
      guardianMobile: resident.guardianMobile || '',
      email: resident.email || '',
      occupationOrCollege: resident.occupationOrCollege || '',
      organizationOrInstitution: resident.organizationOrInstitution || '',
      monthlyRent: String(resident.monthlyRent ?? 0),
      notes: resident.notes || '',
    });
    setKycRemarksInput(resident.kycRemarks || '');
    setPortalEmailInput(
      detailQuery.data?.portalAccount?.email || resident.email || ''
    );
  }, [resident, detailQuery.data?.portalAccount?.email]);

  const updateMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/residents/${residentId}`, 'PATCH', {
        fullName: editForm.fullName,
        mobile: editForm.mobile,
        alternateMobile: editForm.alternateMobile,
        emergencyContact: editForm.emergencyContact,
        emergencyContactName: editForm.emergencyContactName,
        guardianName: editForm.guardianName,
        guardianMobile: editForm.guardianMobile,
        email: editForm.email,
        occupationOrCollege: editForm.occupationOrCollege,
        organizationOrInstitution: editForm.organizationOrInstitution,
        monthlyRent: Number(editForm.monthlyRent),
        notes: editForm.notes,
      }),
    onSuccess: () => {
      toast.success('Resident details updated.');
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ['resident-detail', residentId] });
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Update failed.'),
  });

  const noticeMutation = useMutation({
    mutationFn: () =>
      apiSend(`/api/residents/${residentId}/notice`, 'POST', {
        expectedVacatingDate: noticeDate,
        notes: noticeNotes.trim() || undefined,
      }),
    onSuccess: () => {
      toast.success('Resident moved to Notice Period status.');
      setNoticeOpen(false);
      setNoticeDate('');
      setNoticeNotes('');
      void queryClient.invalidateQueries({ queryKey: ['resident-detail', residentId] });
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
      void queryClient.invalidateQueries({ queryKey: ['resident-stats'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Notice update failed.'),
  });

  const uploadDocMutation = useMutation({
    mutationFn: () => {
      if (!uploadFile) throw new Error('Select a valid image or PDF file first.');
      return apiSend(`/api/residents/${residentId}/documents`, 'POST', {
        docType: uploadDocType,
        fileName: uploadFile.fileName,
        mimeType: uploadFile.mimeType,
        content: uploadFile.content,
        remarks: uploadRemarks.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success('Document encrypted (AES-256-GCM) and uploaded.');
      setUploadFile(null);
      setUploadRemarks('');
      void queryClient.invalidateQueries({ queryKey: ['resident-detail', residentId] });
      void queryClient.invalidateQueries({ queryKey: ['resident-stats'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Document upload failed.'),
  });

  const verifyKycMutation = useMutation({
    mutationFn: (kycStatus: 'VERIFIED' | 'REJECTED') =>
      apiSend(`/api/residents/${residentId}/kyc`, 'PATCH', {
        kycStatus,
        kycRemarks: kycRemarksInput.trim() || undefined,
      }),
    onSuccess: (_, status) => {
      toast.success(status === 'VERIFIED' ? 'Resident KYC verified.' : 'Resident KYC marked rejected.');
      void queryClient.invalidateQueries({ queryKey: ['resident-detail', residentId] });
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
      void queryClient.invalidateQueries({ queryKey: ['resident-stats'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'KYC verification failed.'),
  });

  const portalMutation = useMutation({
    mutationFn: (payload: {
      password?: string;
      email?: string;
      isActive?: boolean;
      unlockAccount?: boolean;
    }) => apiSend(`/api/residents/${residentId}/portal-account`, 'POST', payload),
    onSuccess: (_, vars) => {
      if (vars.password) {
        toast.success('Resident Portal credentials saved. Share the mobile/email and password with the resident.');
        setPortalPasswordInput('');
      } else if (vars.unlockAccount) {
        toast.success('Resident Portal account unlocked.');
      } else if (vars.isActive === false) {
        toast.success('Resident Portal login disabled and active sessions revoked.');
      } else if (vars.isActive === true) {
        toast.success('Resident Portal login re-enabled.');
      } else {
        toast.success('Resident Portal details updated.');
      }
      void queryClient.invalidateQueries({ queryKey: ['resident-detail', residentId] });
      void queryClient.invalidateQueries({ queryKey: ['residents'] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Portal update failed.'),
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type.toLowerCase())) {
      toast.error('Only JPEG, PNG, WebP, or PDF documents are supported.');
      return;
    }
    if (file.size > 2.4 * 1024 * 1024) {
      toast.error('Document size must be 2.4 MB or less.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        toast.error('Unable to read selected file.');
        return;
      }
      setUploadFile({
        fileName: file.name,
        mimeType: file.type,
        content: result,
      });
    };
    reader.readAsDataURL(file);
  };

  const handleDecryptDocument = async (docId: string, action: 'PREVIEW' | 'DOWNLOAD') => {
    setDecryptingDocId(docId);
    try {
      const res = await apiGet<{
        document: {
          _id: string;
          fileName: string;
          mimeType: string;
          content: string;
        };
      }>(`/api/documents/${docId}/download`);

      const dataUrl = buildSafeDocumentDataUrl(res.document.content, res.document.mimeType);
      if (!dataUrl) {
        toast.error('Document payload failed client safety verification.');
        return;
      }

      if (action === 'PREVIEW') {
        setPreviewDoc({
          fileName: res.document.fileName,
          mimeType: res.document.mimeType,
          dataUrl,
        });
      } else {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = res.document.fileName || 'kyc-document';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast.success(`Decrypted & downloaded ${res.document.fileName}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to decrypt document.');
    } finally {
      setDecryptingDocId(null);
    }
  };

  if (!residentId) return null;

  return (
    <Dialog open={!!residentId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex flex-wrap items-start justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-lg text-[#0B1F3A]">
                {resident ? `${resident.fullName} · ${resident.residentCode}` : 'Resident Profile'}
              </DialogTitle>
              <DialogDescription>
                {resident
                  ? `${
                      resident.roomId
                        ? `Room ${resident.roomId.roomNumber} / ${resident.bedId?.bedCode || '—'}`
                        : 'Unassigned Bed'
                    } · Status: ${resident.status} · KYC: ${resident.kycStatus}`
                  : 'Loading complete resident profile, encrypted KYC, and stay records...'}
              </DialogDescription>
            </div>
            {resident && resident.status !== 'VACATED' && canVacateResident && onRequestVacate && (
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  onClose();
                  onRequestVacate(resident);
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                Soft-Vacate
              </Button>
            )}
          </div>
        </DialogHeader>

        {/* Tabs */}
        <div className="flex border-b border-slate-200 gap-4 text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab('OVERVIEW')}
            className={`pb-2.5 border-b-2 transition-colors ${
              activeTab === 'OVERVIEW'
                ? 'border-[#0B1F3A] text-[#0B1F3A] font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Overview &amp; Contacts
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('KYC')}
            className={`pb-2.5 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'KYC'
                ? 'border-[#0B1F3A] text-[#0B1F3A] font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileLock2 className="h-3.5 w-3.5" />
            KYC &amp; Encrypted Docs ({detailQuery.data?.documents.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('HISTORY')}
            className={`pb-2.5 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'HISTORY'
                ? 'border-[#0B1F3A] text-[#0B1F3A] font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Stay &amp; Vacate History
          </button>
        </div>

        {detailQuery.isLoading ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Loading resident profile...
          </div>
        ) : detailQuery.isError || !resident ? (
          <div className="py-8 text-center text-xs text-rose-600">
            Unable to load resident profile.
          </div>
        ) : activeTab === 'OVERVIEW' ? (
          <div className="space-y-4">
            {/* Summary strip */}
            <div className="grid grid-cols-2 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-4">
              <div>
                <p className="text-slate-500">Monthly Rent</p>
                <p className="mt-0.5 font-semibold text-[#0B1F3A] tabular-nums">
                  {formatINR(resident.monthlyRent)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Security Deposit</p>
                <p className="mt-0.5 font-semibold text-[#0B1F3A] tabular-nums">
                  {formatINR(resident.securityDeposit)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Joining Date</p>
                <p className="mt-0.5 font-semibold text-slate-800 tabular-nums">
                  {formatDateShort(resident.joiningDate)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">ID Verification</p>
                <p
                  className={`mt-0.5 font-semibold ${
                    resident.kycStatus === 'VERIFIED'
                      ? 'text-[#059669]'
                      : resident.kycStatus === 'REJECTED'
                      ? 'text-rose-600'
                      : 'text-amber-700'
                  }`}
                >
                  {resident.kycStatus} {resident.idNumberMasked ? `· ${resident.idNumberMasked}` : ''}
                </p>
              </div>
            </div>

            {resident.status === 'NOTICE_PERIOD' && (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">Resident on Notice Period</p>
                <p className="mt-0.5">
                  Notice submitted: {resident.noticeSubmittedAt ? formatDateShort(resident.noticeSubmittedAt) : '—'} · Expected vacating date:{' '}
                  <span className="font-semibold tabular-nums">
                    {resident.expectedVacatingDate ? formatDateShort(resident.expectedVacatingDate) : '—'}
                  </span>
                </p>
              </div>
            )}

            {editing ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  updateMutation.mutate();
                }}
                className="space-y-3 rounded-md border border-slate-200 p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Full Name</Label>
                    <Input
                      required
                      value={editForm.fullName}
                      onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Primary Mobile</Label>
                    <Input
                      required
                      value={editForm.mobile}
                      onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Alternate Mobile</Label>
                    <Input
                      value={editForm.alternateMobile}
                      onChange={(e) => setEditForm({ ...editForm, alternateMobile: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Email</Label>
                    <Input
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Emergency Contact Mobile</Label>
                    <Input
                      required
                      value={editForm.emergencyContact}
                      onChange={(e) => setEditForm({ ...editForm, emergencyContact: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Emergency Contact Name</Label>
                    <Input
                      value={editForm.emergencyContactName}
                      onChange={(e) => setEditForm({ ...editForm, emergencyContactName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Guardian Name</Label>
                    <Input
                      value={editForm.guardianName}
                      onChange={(e) => setEditForm({ ...editForm, guardianName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Guardian Mobile</Label>
                    <Input
                      value={editForm.guardianMobile}
                      onChange={(e) => setEditForm({ ...editForm, guardianMobile: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Course / Occupation</Label>
                    <Input
                      value={editForm.occupationOrCollege}
                      onChange={(e) => setEditForm({ ...editForm, occupationOrCollege: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Institution / Company</Label>
                    <Input
                      value={editForm.organizationOrInstitution}
                      onChange={(e) =>
                        setEditForm({ ...editForm, organizationOrInstitution: e.target.value })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Monthly Rent (INR)</Label>
                    <Input
                      type="number"
                      min={0}
                      value={editForm.monthlyRent}
                      onChange={(e) => setEditForm({ ...editForm, monthlyRent: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Staff Notes</Label>
                    <Input
                      value={editForm.notes}
                      onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="emerald" size="sm" disabled={updateMutation.isPending}>
                    Save Profile Changes
                  </Button>
                </div>
              </form>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
                <div className="rounded-md border border-slate-200 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold uppercase tracking-wide text-slate-500">
                      Personal &amp; Institution
                    </h4>
                    {canWriteResident && resident.status !== 'VACATED' && (
                      <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                        <Pencil className="h-3 w-3" />
                        Edit
                      </Button>
                    )}
                  </div>
                  <p>
                    <span className="text-slate-500">Mobile:</span>{' '}
                    <span className="font-mono font-medium">{resident.mobile}</span>
                    {resident.alternateMobile ? ` · Alt: ${resident.alternateMobile}` : ''}
                  </p>
                  <p>
                    <span className="text-slate-500">Email:</span> {resident.email || '—'}
                  </p>
                  <p>
                    <span className="text-slate-500">Blood Group / Gender:</span>{' '}
                    {resident.bloodGroup || '—'} · {resident.gender || 'MALE'}
                  </p>
                  <p>
                    <span className="text-slate-500">Occupation / Course:</span>{' '}
                    {resident.occupationOrCollege || '—'}
                  </p>
                  <p>
                    <span className="text-slate-500">Institution / Company:</span>{' '}
                    {resident.organizationOrInstitution || '—'}
                  </p>
                  <p>
                    <span className="text-slate-500">Permanent Address:</span>{' '}
                    {[
                      resident.permanentAddress?.line1,
                      resident.permanentAddress?.city,
                      resident.permanentAddress?.state,
                      resident.permanentAddress?.pinCode,
                    ]
                      .filter(Boolean)
                      .join(', ') || '—'}
                  </p>
                </div>

                <div className="rounded-md border border-slate-200 p-3.5 space-y-2">
                  <h4 className="font-semibold uppercase tracking-wide text-slate-500">
                    Guardian &amp; Emergency Contacts
                  </h4>
                  <p>
                    <span className="text-slate-500">Emergency Contact:</span>{' '}
                    <span className="font-mono font-medium">{resident.emergencyContact}</span>{' '}
                    {resident.emergencyContactName
                      ? `(${resident.emergencyContactName}${
                          resident.emergencyContactRelation ? ` · ${resident.emergencyContactRelation}` : ''
                        })`
                      : ''}
                  </p>
                  <p>
                    <span className="text-slate-500">Guardian:</span>{' '}
                    {resident.guardianName || '—'}{' '}
                    {resident.guardianRelation ? `(${resident.guardianRelation})` : ''}
                  </p>
                  <p>
                    <span className="text-slate-500">Guardian Mobile:</span>{' '}
                    <span className="font-mono">{resident.guardianMobile || '—'}</span>
                  </p>
                  <p>
                    <span className="text-slate-500">Notes:</span> {resident.notes || 'None'}
                  </p>

                  {canWriteResident && resident.status === 'ACTIVE' && (
                    <div className="pt-2 border-t border-slate-100">
                      {!noticeOpen ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setNoticeOpen(true)}
                        >
                          Record Notice Period
                        </Button>
                      ) : (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            noticeMutation.mutate();
                          }}
                          className="space-y-2 pt-1"
                        >
                          <div className="space-y-1">
                            <Label>Expected Vacating Date</Label>
                            <Input
                              type="date"
                              required
                              value={noticeDate}
                              onChange={(e) => setNoticeDate(e.target.value)}
                            />
                          </div>
                          <div className="space-y-1">
                            <Label>Notice Notes</Label>
                            <Input
                              value={noticeNotes}
                              onChange={(e) => setNoticeNotes(e.target.value)}
                              placeholder="Reason or handover note"
                            />
                          </div>
                          <div className="flex gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setNoticeOpen(false)}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="submit"
                              variant="emerald"
                              size="sm"
                              disabled={noticeMutation.isPending}
                            >
                              Submit Notice
                            </Button>
                          </div>
                        </form>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {canProvisionPortal && (
              <div className="rounded-md border border-slate-200 bg-slate-50/70 p-4 text-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                      <KeyRound className="h-4 w-4 text-[#059669]" />
                      Resident Portal Login Access
                    </h4>
                    <p className="mt-0.5 text-slate-600">
                      Allows this resident to sign in via the Resident Login tab using mobile{' '}
                      <span className="font-mono font-medium text-[#0B1F3A]">{resident.mobile}</span>
                      {detailQuery.data?.portalAccount?.email
                        ? ` or ${detailQuery.data.portalAccount.email}`
                        : ''}
                      .
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`font-semibold ${
                        !detailQuery.data?.portalAccount?.exists
                          ? 'text-slate-500'
                          : detailQuery.data.portalAccount.isLocked
                          ? 'text-amber-700'
                          : detailQuery.data.portalAccount.isActive
                          ? 'text-[#059669]'
                          : 'text-rose-600'
                      }`}
                    >
                      {!detailQuery.data?.portalAccount?.exists
                        ? 'Not Activated'
                        : detailQuery.data.portalAccount.isLocked
                        ? 'Temporarily Locked'
                        : detailQuery.data.portalAccount.isActive
                        ? 'Portal Active'
                        : 'Portal Disabled'}
                    </span>
                    {detailQuery.data?.portalAccount?.lastLoginAt && (
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Last sign-in: {formatDateShort(detailQuery.data.portalAccount.lastLoginAt)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Login Email (Optional)</Label>
                    <Input
                      type="email"
                      value={portalEmailInput}
                      onChange={(e) => setPortalEmailInput(e.target.value)}
                      placeholder={`${resident.residentCode.toLowerCase()}@resident.local`}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>
                      {detailQuery.data?.portalAccount?.exists
                        ? 'Reset Portal Password (min 8, letters + numbers)'
                        : 'Set Initial Portal Password (min 8, letters + numbers)'}
                    </Label>
                    <div className="flex gap-1.5">
                      <Input
                        type="text"
                        value={portalPasswordInput}
                        onChange={(e) => setPortalPasswordInput(e.target.value)}
                        placeholder="Enter or generate strong password"
                        className="font-mono"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        title="Generate strong password"
                        onClick={() => setPortalPasswordInput(generateStrongPortalPassword())}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Generate
                      </Button>
                      {portalPasswordInput && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          title="Copy credentials"
                          onClick={() => {
                            void navigator.clipboard?.writeText(
                              `Mobile: ${resident.mobile}\nPassword: ${portalPasswordInput}`
                            );
                            toast.success('Mobile & password copied to clipboard.');
                          }}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    {detailQuery.data?.portalAccount?.exists && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={portalMutation.isPending}
                        onClick={() =>
                          portalMutation.mutate({
                            isActive: !detailQuery.data?.portalAccount?.isActive,
                          })
                        }
                      >
                        {detailQuery.data.portalAccount.isActive
                          ? 'Disable Portal Access'
                          : 'Re-enable Portal Access'}
                      </Button>
                    )}
                    {detailQuery.data?.portalAccount?.isLocked && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={portalMutation.isPending}
                        onClick={() => portalMutation.mutate({ unlockAccount: true })}
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Unlock Account
                      </Button>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="emerald"
                    size="sm"
                    disabled={
                      portalMutation.isPending ||
                      (!detailQuery.data?.portalAccount?.exists && portalPasswordInput.trim().length < 8)
                    }
                    onClick={() =>
                      portalMutation.mutate({
                        ...(portalPasswordInput.trim() ? { password: portalPasswordInput.trim() } : {}),
                        ...(portalEmailInput.trim() ? { email: portalEmailInput.trim() } : {}),
                        isActive: true,
                      })
                    }
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    {detailQuery.data?.portalAccount?.exists
                      ? portalPasswordInput.trim()
                        ? 'Save New Password'
                        : 'Save Login Email'
                      : 'Activate Resident Login'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : activeTab === 'KYC' ? (
          <div className="space-y-4 text-xs">
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#059669]" />
                  Encrypted Identity Summary
                </p>
                <p className="text-slate-600">
                  ID Type: <span className="font-medium text-slate-900">{resident.idProofType || 'AADHAAR'}</span> · Masked Number:{' '}
                  <span className="font-mono font-semibold text-[#0B1F3A]">
                    {resident.idNumberMasked || 'Not provided'}
                  </span>
                </p>
                {resident.kycRemarks && (
                  <p className="text-slate-600">Verification Remarks: {resident.kycRemarks}</p>
                )}
              </div>
              <div className="text-right">
                <p className="text-slate-500">KYC Status</p>
                <p
                  className={`text-sm font-semibold ${
                    resident.kycStatus === 'VERIFIED'
                      ? 'text-[#059669]'
                      : resident.kycStatus === 'REJECTED'
                      ? 'text-rose-600'
                      : 'text-amber-700'
                  }`}
                >
                  {resident.kycStatus}
                </p>
              </div>
            </div>

            {canVerifyKyc && (
              <div className="rounded-md border border-slate-200 p-3.5 space-y-2.5">
                <h4 className="font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                  <UserCheck className="h-4 w-4 text-[#059669]" />
                  Admin / Manager KYC Review
                </h4>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    value={kycRemarksInput}
                    onChange={(e) => setKycRemarksInput(e.target.value)}
                    placeholder="Verification remarks (e.g., Aadhaar original verified at desk)..."
                    className="flex-1"
                  />
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="emerald"
                      size="sm"
                      disabled={verifyKycMutation.isPending || resident.kycStatus === 'VERIFIED'}
                      onClick={() => verifyKycMutation.mutate('VERIFIED')}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {resident.kycStatus === 'VERIFIED' ? 'Verified' : 'Verify KYC'}
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={verifyKycMutation.isPending}
                      onClick={() => verifyKycMutation.mutate('REJECTED')}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {canUploadDocs && resident.status !== 'VACATED' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  uploadDocMutation.mutate();
                }}
                className="rounded-md border border-slate-200 p-3.5 space-y-3"
              >
                <h4 className="font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                  <Upload className="h-4 w-4 text-[#0B1F3A]" />
                  Upload Encrypted KYC Document (AES-256-GCM at rest)
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Document Type</Label>
                    <SelectField
                      value={uploadDocType}
                      onChange={(e) => setUploadDocType(e.target.value)}
                    >
                      {DOC_TYPE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <div className="space-y-1">
                    <Label>Select Image or PDF (max 2.4 MB)</Label>
                    <Input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={handleFileChange}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Notes (Optional)</Label>
                    <Input
                      value={uploadRemarks}
                      onChange={(e) => setUploadRemarks(e.target.value)}
                      placeholder="Front copy / original scan"
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">
                    {uploadFile ? `Selected: ${uploadFile.fileName}` : 'No file selected'}
                  </span>
                  <Button
                    type="submit"
                    variant="emerald"
                    size="sm"
                    disabled={!uploadFile || uploadDocMutation.isPending}
                  >
                    {uploadDocMutation.isPending ? 'Encrypting...' : 'Encrypt & Upload'}
                  </Button>
                </div>
              </form>
            )}

            <div className="space-y-2">
              <h4 className="font-semibold uppercase tracking-wide text-slate-500">
                Protected Document Vault ({detailQuery.data?.documents.length ?? 0})
              </h4>
              {(detailQuery.data?.documents.length ?? 0) === 0 ? (
                <p className="rounded-md border border-slate-200 p-4 text-center text-slate-500">
                  No KYC documents uploaded yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-md border border-slate-200">
                  {detailQuery.data?.documents.map((doc) => (
                    <div
                      key={doc._id}
                      className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div>
                        <p className="font-medium text-[#0B1F3A]">
                          {doc.docType} · <span className="font-normal text-slate-600">{doc.fileName}</span>
                        </p>
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          {doc.mimeType} · {doc.byteSize ? `${Math.round(doc.byteSize / 1024)} KB` : 'Encrypted'} ·{' '}
                          Status: {doc.verificationStatus} · Uploaded {formatDateShort(doc.createdAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={decryptingDocId === doc._id}
                          onClick={() => void handleDecryptDocument(doc._id, 'PREVIEW')}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Preview
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={decryptingDocId === doc._id}
                          onClick={() => void handleDecryptDocument(doc._id, 'DOWNLOAD')}
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {previewDoc && (
              <div className="rounded-md border border-slate-300 bg-slate-50 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-[#0B1F3A]">
                    Decrypted Document Preview · {previewDoc.fileName}
                  </p>
                  <Button type="button" variant="outline" size="sm" onClick={() => setPreviewDoc(null)}>
                    Close Preview
                  </Button>
                </div>
                {previewDoc.mimeType.toLowerCase() === 'application/pdf' ? (
                  <iframe
                    src={previewDoc.dataUrl}
                    title={previewDoc.fileName}
                    className="h-72 w-full rounded border border-slate-200 bg-white"
                  />
                ) : (
                  <img
                    src={previewDoc.dataUrl}
                    alt={previewDoc.fileName}
                    className="max-h-72 rounded border border-slate-200 object-contain bg-white"
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            {detailQuery.data?.vacatingRecord && (
              <div className="rounded-md border border-slate-300 bg-slate-50 p-3.5 space-y-1.5">
                <h4 className="font-semibold text-[#0B1F3A]">Vacating Settlement Archive</h4>
                <p>
                  Vacated Date:{' '}
                  <span className="font-semibold tabular-nums">
                    {formatDateShort(detailQuery.data.vacatingRecord.vacatedAt)}
                  </span>{' '}
                  · Reason: {detailQuery.data.vacatingRecord.reason}
                </p>
                <p className="tabular-nums">
                  Pending Dues Deducted: {formatINR(detailQuery.data.vacatingRecord.pendingDuesAmount)} ·
                  Damage Deduction: {formatINR(detailQuery.data.vacatingRecord.damageDeduction)} ·{' '}
                  <span className="font-semibold text-[#059669]">
                    Net Deposit Refunded: {formatINR(detailQuery.data.vacatingRecord.depositRefunded)}
                  </span>{' '}
                  ({detailQuery.data.vacatingRecord.refundMode}
                  {detailQuery.data.vacatingRecord.refundReference
                    ? ` · ${detailQuery.data.vacatingRecord.refundReference}`
                    : ''}
                  )
                </p>
                <p className="text-slate-600">
                  Room Inspection Passed:{' '}
                  {detailQuery.data.vacatingRecord.roomInspectionPassed ? 'Yes' : 'No'} · Dues
                  Settled: {detailQuery.data.vacatingRecord.duesSettled ? 'Yes' : 'No'}
                </p>
              </div>
            )}

            {detailQuery.data?.admission && (
              <div className="rounded-md border border-slate-200 p-3.5 space-y-1">
                <h4 className="font-semibold uppercase tracking-wide text-slate-500">
                  Admission Record
                </h4>
                <p className="tabular-nums">
                  Number:{' '}
                  <span className="font-mono font-semibold text-[#0B1F3A]">
                    {detailQuery.data.admission.admissionNumber || '—'}
                  </span>{' '}
                  · Date: {formatDateShort(detailQuery.data.admission.admissionDate)} · Status:{' '}
                  {detailQuery.data.admission.status} · Source:{' '}
                  {detailQuery.data.admission.admissionSource || 'WALK_IN'}
                </p>
                <p className="tabular-nums">
                  Rent: {formatINR(detailQuery.data.admission.monthlyRent)} · Deposit:{' '}
                  {formatINR(detailQuery.data.admission.securityDeposit)} · Advance Paid:{' '}
                  {formatINR(detailQuery.data.admission.advancePaid ?? 0)}
                </p>
              </div>
            )}

            <div>
              <h4 className="mb-1.5 font-semibold uppercase tracking-wide text-slate-500">
                Room &amp; Bed Allocations
              </h4>
              {(detailQuery.data?.allocations.length ?? 0) === 0 ? (
                <p className="text-slate-500">No bed allocations recorded.</p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {detailQuery.data?.allocations.map((a) => (
                    <div
                      key={a._id}
                      className="flex items-center justify-between rounded border border-slate-200 px-3 py-2"
                    >
                      <span>
                        <span className="font-mono font-semibold text-[#0B1F3A]">
                          Room {a.roomId?.roomNumber} · Bed {a.bedId?.bedCode}
                        </span>{' '}
                        ({formatINR(a.monthlyRent)}/mo)
                      </span>
                      <span className="tabular-nums text-slate-600">
                        {a.allocationStatus} · {formatDateShort(a.allocationDate || a.allocatedAt || '')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h4 className="mb-1.5 font-semibold uppercase tracking-wide text-slate-500">
                Bed Transfers
              </h4>
              {(detailQuery.data?.transfers.length ?? 0) === 0 ? (
                <p className="text-slate-500">No bed transfers recorded.</p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {detailQuery.data?.transfers.map((t) => (
                    <div
                      key={t._id}
                      className="flex items-center justify-between rounded border border-slate-200 px-3 py-2"
                    >
                      <span>
                        <span className="font-mono">
                          {t.fromRoomId?.roomNumber}/{t.fromBedId?.bedCode}
                        </span>{' '}
                        →{' '}
                        <span className="font-mono font-semibold text-[#059669]">
                          {t.toRoomId?.roomNumber}/{t.toBedId?.bedCode}
                        </span>{' '}
                        ({t.reason})
                      </span>
                      <span className="tabular-nums text-slate-500">
                        {formatDateShort(t.transferDate)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
