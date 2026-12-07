import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AtSign,
  Briefcase,
  Building2,
  Calendar,
  Check,
  CircleDot,
  Clock,
  Download,
  Pencil,
  Phone,
  Settings2,
  ShieldCheck,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  checkStaffAccess,
  type ConsultationRecord,
  type ConsultationSource,
  type ConsultationStatus,
  deleteConsultationRecord,
  removeStaffMember,
  setStaffMemberRole,
  signInAdminWithGoogle,
  signOutAdmin,
  type StaffMemberRecord,
  type StaffRole,
  subscribeConsultations,
  subscribeStaffMembers,
  updateConsultationStatus,
} from '../lib/firebase';
import { resolveConsultationSchedule, toDateKey } from '../lib/schedule';
import { ConsultationCalendar } from './ConsultationCalendar';
import { DrawRule, MaskLines, RevealFade } from './MotionPrimitives';

type StatusFilter = 'all' | ConsultationStatus;
type SourceFilter = 'all' | ConsultationSource;

interface ServerAuthStatus {
  hasPasswordConfigured: boolean;
  hasTotpEnrolled: boolean;
  passwordVerified: boolean;
  mfaVerified: boolean;
  isHttps: boolean;
}

interface TotpEnrollmentState {
  qrDataUrl: string;
  manualSecret: string;
  accountName: string;
}

interface AdminSectionProps {
  onBackToSite?: () => void;
}

async function fetchJsonWithError(
  url: string,
  options: RequestInit
): Promise<Response> {
  const res = await fetch(url, options);
  if (!res.ok) {
    let message = 'Request failed. Please try again.';
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // ignore non-JSON body
    }
    throw new Error(message);
  }
  return res;
}

export const AdminSection: React.FC<AdminSectionProps> = ({ onBackToSite }) => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [checkingRole, setCheckingRole] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Server 2FA verification state (tokens kept exclusively in React memory)
  const [serverStatus, setServerStatus] = useState<ServerAuthStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [passwordToken, setPasswordToken] = useState<string | null>(null);
  const [mfaToken, setMfaToken] = useState<string | null>(null);

  const [passwordInput, setPasswordInput] = useState('');
  const [passwordConfirmInput, setPasswordConfirmInput] = useState('');
  const [totpCodeInput, setTotpCodeInput] = useState('');
  const [enrollment, setEnrollment] = useState<TotpEnrollmentState | null>(null);
  const [factorBusy, setFactorBusy] = useState(false);
  const [factorError, setFactorError] = useState<string | null>(null);

  // Leads data state
  const [records, setRecords] = useState<ConsultationRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [recordsError, setRecordsError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exportBusy, setExportBusy] = useState(false);

  // Calendar view state
  const [calendarYear, setCalendarYear] = useState(() =>
    new Date().getFullYear()
  );
  const [calendarMonth, setCalendarMonth] = useState(() =>
    new Date().getMonth()
  );
  const [selectedDateKey, setSelectedDateKey] = useState(() =>
    toDateKey(new Date())
  );
  const [calendarInitialized, setCalendarInitialized] = useState(false);
  const [highlightedRecordId, setHighlightedRecordId] = useState<string | null>(
    null
  );

  // Owner-only team role management state
  const [staffMembers, setStaffMembers] = useState<StaffMemberRecord[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [staffUidInput, setStaffUidInput] = useState('');
  const [staffEmailInput, setStaffEmailInput] = useState('');
  const [staffRoleInput, setStaffRoleInput] = useState<StaffRole>('staff');
  const [staffBusy, setStaffBusy] = useState(false);
  const [staffFeedback, setStaffFeedback] = useState<string | null>(null);

  const resetSecuritySession = useCallback(() => {
    setServerStatus(null);
    setPasswordToken(null);
    setMfaToken(null);
    setPasswordInput('');
    setPasswordConfirmInput('');
    setTotpCodeInput('');
    setEnrollment(null);
    setFactorError(null);
    setRecords([]);
    setSelectedIds([]);
    setCalendarInitialized(false);
    setHighlightedRecordId(null);
    setStaffMembers([]);
    setConfirmDeleteId(null);
  }, []);

  // 1. Observe Firebase Authentication & check Firestore /admins role
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthError(null);
      setRecordsError(null);
      resetSecuritySession();

      if (!nextUser) {
        setStaffRole(null);
        setCheckingRole(false);
        setAuthReady(true);
        return;
      }

      setCheckingRole(true);
      try {
        const access = await checkStaffAccess(nextUser);
        if (!active) return;
        setStaffRole(access.authorized ? access.role : null);
      } catch {
        if (!active) return;
        setStaffRole(null);
      } finally {
        if (active) {
          setCheckingRole(false);
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [resetSecuritySession]);

  // 2. Fetch server password & 2FA status after Firebase user & role are authorized
  const refreshServerStatus = useCallback(
    async (
      currentUser: User,
      currentPwdToken: string | null,
      currentMfaToken: string | null
    ) => {
      setLoadingStatus(true);
      setFactorError(null);
      try {
        const idToken = await currentUser.getIdToken();
        const headers: Record<string, string> = {
          Authorization: `Bearer ${idToken}`,
        };
        if (currentPwdToken) {
          headers['x-staff-password-token'] = currentPwdToken;
        }
        if (currentMfaToken) {
          headers['x-staff-mfa-token'] = currentMfaToken;
        }
        const res = await fetchJsonWithError('/api/staff/status', {
          method: 'GET',
          headers,
        });
        const data = (await res.json()) as ServerAuthStatus;
        setServerStatus(data);
      } catch (err) {
        setFactorError(
          err instanceof Error
            ? err.message
            : 'Unable to check two-factor authentication status.'
        );
      } finally {
        setLoadingStatus(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!authReady || !user || !staffRole) {
      return;
    }
    void refreshServerStatus(user, passwordToken, mfaToken);
  }, [authReady, user, staffRole, passwordToken, mfaToken, refreshServerStatus]);

  // 3. Subscribe to consultation leads ONLY after Google + Password + 2FA are verified
  const uid = user?.uid ?? null;
  const isFullyUnlocked = Boolean(authReady && uid && staffRole && mfaToken);

  useEffect(() => {
    if (!isFullyUnlocked) {
      setLoadingRecords(false);
      return;
    }

    setLoadingRecords(true);
    setRecordsError(null);

    const unsubscribe = subscribeConsultations(
      (items) => {
        setRecords(items);
        setLoadingRecords(false);
        setCalendarInitialized((alreadyInit) => {
          if (!alreadyInit && items.length > 0) {
            const firstSchedule = resolveConsultationSchedule(items[0]);
            setCalendarYear(firstSchedule.date.getFullYear());
            setCalendarMonth(firstSchedule.date.getMonth());
            setSelectedDateKey(firstSchedule.dateKey);
            return true;
          }
          return alreadyInit;
        });
      },
      () => {
        setRecordsError(
          'Unable to load consultation records right now. Please check your staff role permissions or try again.'
        );
        setLoadingRecords(false);
      }
    );

    return () => unsubscribe();
  }, [isFullyUnlocked]);

  // 4. Subscribe to /admins team roster strictly for Owner role after 2FA unlock
  useEffect(() => {
    if (!isFullyUnlocked || staffRole !== 'owner') {
      setStaffMembers([]);
      setLoadingStaff(false);
      return;
    }

    setLoadingStaff(true);
    const unsubscribe = subscribeStaffMembers(
      (members) => {
        setStaffMembers(members);
        setLoadingStaff(false);
      },
      () => {
        setLoadingStaff(false);
      }
    );

    return () => unsubscribe();
  }, [isFullyUnlocked, staffRole]);

  const handleSignIn = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInAdminWithGoogle();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to sign in right now.';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError(
          'Sign-in could not be completed. Please allow popups and try again.'
        );
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutAdmin();
      setStaffRole(null);
      resetSecuritySession();
    } catch {
      setAuthError('Unable to sign out right now.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSetupPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFactorError(null);

    if (passwordInput.length < 10) {
      setFactorError('Staff password must be at least 10 characters.');
      return;
    }
    if (passwordInput !== passwordConfirmInput) {
      setFactorError('Passwords do not match.');
      return;
    }

    setFactorBusy(true);
    try {
      const idToken = await user.getIdToken();
      const res = await fetchJsonWithError('/api/staff/setup-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await res.json()) as { passwordToken: string };
      setPasswordToken(data.passwordToken);
      setPasswordInput('');
      setPasswordConfirmInput('');
    } catch (err) {
      setFactorError(
        err instanceof Error ? err.message : 'Unable to save staff password.'
      );
    } finally {
      setFactorBusy(false);
    }
  };

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setFactorError(null);

    if (!passwordInput.trim()) {
      setFactorError('Please enter the staff password.');
      return;
    }

    setFactorBusy(true);
    try {
      const idToken = await user.getIdToken();
      const res = await fetchJsonWithError('/api/staff/verify-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ password: passwordInput }),
      });
      const data = (await res.json()) as {
        passwordToken: string;
        hasTotpEnrolled: boolean;
      };
      setPasswordToken(data.passwordToken);
      setPasswordInput('');
    } catch (err) {
      setFactorError(
        err instanceof Error ? err.message : 'Incorrect staff password.'
      );
    } finally {
      setFactorBusy(false);
    }
  };

  const handleBeginTotpEnroll = async () => {
    if (!user || !passwordToken) return;
    setFactorBusy(true);
    setFactorError(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetchJsonWithError('/api/staff/totp/enroll', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'x-staff-password-token': passwordToken,
        },
      });
      const data = (await res.json()) as {
        otpauthUri: string;
        manualSecret: string;
        accountName: string;
      };
      const qrDataUrl = await QRCode.toDataURL(data.otpauthUri, {
        width: 220,
        margin: 1,
        color: {
          dark: '#091326',
          light: '#FFFFFF',
        },
      });
      setEnrollment({
        qrDataUrl,
        manualSecret: data.manualSecret,
        accountName: data.accountName,
      });
    } catch (err) {
      setFactorError(
        err instanceof Error
          ? err.message
          : 'Unable to initialize authenticator setup.'
      );
    } finally {
      setFactorBusy(false);
    }
  };

  const handleConfirmTotpEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !passwordToken) return;
    setFactorBusy(true);
    setFactorError(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetchJsonWithError('/api/staff/totp/confirm', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'x-staff-password-token': passwordToken,
        },
        body: JSON.stringify({ code: totpCodeInput.trim() }),
      });
      const data = (await res.json()) as { mfaToken: string };
      setMfaToken(data.mfaToken);
      setEnrollment(null);
      setTotpCodeInput('');
    } catch (err) {
      setFactorError(
        err instanceof Error ? err.message : 'Invalid 6-digit code.'
      );
    } finally {
      setFactorBusy(false);
    }
  };

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !passwordToken) return;
    setFactorBusy(true);
    setFactorError(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetchJsonWithError('/api/staff/totp/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'x-staff-password-token': passwordToken,
        },
        body: JSON.stringify({ code: totpCodeInput.trim() }),
      });
      const data = (await res.json()) as { mfaToken: string };
      setMfaToken(data.mfaToken);
      setTotpCodeInput('');
    } catch (err) {
      setFactorError(
        err instanceof Error
          ? err.message
          : 'Invalid or already-used 6-digit code.'
      );
    } finally {
      setFactorBusy(false);
    }
  };

  const handleToggleStatus = async (
    id: string,
    nextStatus: ConsultationStatus
  ) => {
    setPendingId(id);
    setRecordsError(null);
    try {
      await updateConsultationStatus(id, nextStatus);
    } catch {
      setRecordsError('Unable to update consultation status right now.');
    } finally {
      setPendingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (staffRole !== 'owner') return;
    setPendingId(id);
    setRecordsError(null);
    try {
      await deleteConsultationRecord(id);
      setConfirmDeleteId(null);
    } catch {
      setRecordsError(
        'Unable to remove consultation record. Only accounts with the Owner role can delete records.'
      );
    } finally {
      setPendingId(null);
    }
  };

  const handleExportCsv = async (exportRecords: ConsultationRecord[]) => {
    if (!user || !mfaToken || staffRole !== 'owner') return;
    setExportBusy(true);
    setRecordsError(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetchJsonWithError('/api/staff/export-csv', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
          'x-staff-mfa-token': mfaToken,
        },
        body: JSON.stringify({
          role: staffRole,
          records: exportRecords.map((r) => ({
            name: r.name,
            email: r.email,
            phone: r.phone,
            service: r.service,
            businessType: r.businessType,
            day: r.day,
            time: r.time,
            source: r.source,
            status: r.status,
            createdAtLabel: r.createdAtLabel,
          })),
        }),
      });
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      const dateStamp = new Date().toISOString().slice(0, 10);
      link.download = `ledgerline-consultations-${dateStamp}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setRecordsError(
        err instanceof Error
          ? err.message
          : 'Unable to export records right now.'
      );
    } finally {
      setExportBusy(false);
    }
  };

  const handleSaveStaffMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (staffRole !== 'owner') return;
    setStaffBusy(true);
    setStaffFeedback(null);
    try {
      await setStaffMemberRole(staffUidInput, staffEmailInput, staffRoleInput);
      setStaffUidInput('');
      setStaffEmailInput('');
      setStaffRoleInput('staff');
      setStaffFeedback('Staff member permissions saved.');
    } catch (err) {
      setStaffFeedback(
        err instanceof Error ? err.message : 'Unable to save staff permissions.'
      );
    } finally {
      setStaffBusy(false);
    }
  };

  const handleRemoveStaffMember = async (memberUid: string) => {
    if (staffRole !== 'owner') return;
    setStaffBusy(true);
    setStaffFeedback(null);
    try {
      await removeStaffMember(memberUid);
      setStaffFeedback('Staff member access removed.');
    } catch {
      setStaffFeedback('Unable to remove staff member.');
    } finally {
      setStaffBusy(false);
    }
  };

  const newCount = records.filter((r) => r.status === 'new').length;
  const contactedCount = records.filter((r) => r.status === 'contacted').length;
  const normalizedSearch = searchQuery.trim().toLowerCase();

  const visibleRecords = records.filter((record) => {
    if (statusFilter !== 'all' && record.status !== statusFilter) return false;
    if (sourceFilter !== 'all' && record.source !== sourceFilter) return false;
    if (!normalizedSearch) return true;
    const haystack = [
      record.name,
      record.email,
      record.phone,
      record.service,
      record.businessType,
      record.day,
      record.time,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedSearch);
  });

  const isEmailValue = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  const isPhoneValue = (val: string) => val.replace(/\D/g, '').length >= 7;

  const visibleIdSet = new Set(visibleRecords.map((r) => r.id));
  const selectedVisibleRecords = visibleRecords.filter((r) =>
    selectedIds.includes(r.id)
  );
  const allVisibleSelected =
    visibleRecords.length > 0 &&
    selectedVisibleRecords.length === visibleRecords.length;

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => prev.filter((id) => !visibleIdSet.has(id)));
    } else {
      setSelectedIds((prev) =>
        Array.from(new Set([...prev, ...visibleRecords.map((r) => r.id)]))
      );
    }
  };

  const toggleRowSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const getInitials = (name: string) => {
    const parts = name
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'CL';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  };

  const getAvatarTone = (name: string) => {
    const tones = [
      'bg-[#1E2947] text-[#FFFFFF]',
      'bg-[#091326] text-[#FFFFFF]',
      'bg-[#334155] text-[#FFFFFF]',
      'bg-[#2B4C3F] text-[#FFFFFF]',
      'bg-[#5B3A29] text-[#FFFFFF]',
    ];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    }
    return tones[hash % tones.length];
  };

  const isHttpsActive =
    typeof window !== 'undefined'
      ? window.location.protocol === 'https:' || Boolean(serverStatus?.isHttps)
      : true;

  return (
    <section
      id="staff-login"
      className="w-full min-h-[calc(100vh-240px)] bg-[#E6E7E9]"
      style={{
        paddingTop: 'clamp(56px, 5.2083vw, 100px)',
        paddingBottom: 'clamp(72px, 6.7708vw, 130px)',
      }}
    >
      <div className="page-container">
        {onBackToSite && (
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBackToSite}
              className="btn-base btn-secondary h-[44px] px-[18px] text-[15px]"
            >
              ← Back to Website
            </button>

            <span className="text-[11px] uppercase tracking-[0.18em] px-[12px] py-[7px] border border-[#091326] bg-[#FFFFFF] text-[#091326]">
              {isHttpsActive
                ? 'SSL / 2FA Protected'
                : 'HTTPS Encryption Enforced'}
            </span>
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <div>
            <RevealFade>
              <p className="type-eyebrow text-[#091326] mb-[clamp(14px,1.25vw,24px)]">
                STAFF PORTAL · TWO-FACTOR PROTECTED
              </p>
            </RevealFade>
            <MaskLines
              as="h1"
              lines={['Staff Login']}
              className="type-h2 text-[#091326]"
            />
            <p
              className="type-body text-[#5F6672] max-w-[680px]"
              style={{ marginTop: 'clamp(20px, 1.6667vw, 32px)' }}
            >
              Client consultation records are encrypted over HTTPS and restricted
              to authorized staff who verify both a staff password and an
              authenticator app code.
            </p>
          </div>

          {authReady && user && (
            <div className="flex flex-wrap items-center gap-3 self-start md:self-end">
              <div className="flex flex-col sm:items-end gap-1">
                <span className="text-[15px] text-[#5F6672]">
                  Signed in as{' '}
                  <strong className="text-[#091326] font-bold">
                    {user.email}
                  </strong>
                </span>
                {staffRole && (
                  <span className="text-[11px] uppercase tracking-[0.18em] px-[10px] py-[4px] border border-[#1E2947] bg-[#1E2947] text-[#FFFFFF] w-fit">
                    Role: {staffRole === 'owner' ? 'Owner' : 'Staff'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                className="btn-base btn-secondary h-[48px] px-[20px] text-[16px]"
              >
                Sign Out
              </button>
            </div>
          )}
        </div>

        <div style={{ marginTop: 'clamp(40px, 4.1667vw, 80px)' }}>
          <DrawRule />

          {!authReady || checkingRole ? (
            <div
              className="bg-[#FFFFFF] border border-[#091326]"
              style={{
                marginTop: 'clamp(28px, 2.5vw, 48px)',
                padding: 'clamp(24px, 2.5vw, 48px)',
              }}
            >
              <p className="type-body text-[#5F6672]">
                Checking staff session and permissions...
              </p>
            </div>
          ) : !user ? (
            /* Step 1: Google Sign-In */
            <div
              className="bg-[#FFFFFF] border border-[#091326] flex flex-col md:flex-row md:items-center md:justify-between gap-6"
              style={{
                marginTop: 'clamp(28px, 2.5vw, 48px)',
                padding: 'clamp(24px, 2.5vw, 48px)',
              }}
            >
              <div className="max-w-[620px]">
                <p className="type-eyebrow text-[#1E2947] mb-3">
                  Step 01 of 03 — Account Verification
                </p>
                <h2 className="type-h3 text-[#091326] mb-3">
                  Authorized Staff Sign-In
                </h2>
                <p className="type-body text-[#5F6672]">
                  Sign in with your authorized Google account first, then confirm
                  your staff password and 6-digit authenticator app code.
                </p>
                {authError && (
                  <p
                    className="text-[16px] text-[#091326] font-medium mt-4"
                    role="alert"
                  >
                    {authError}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                className="btn-base btn-card btn-primary"
              >
                {authBusy ? 'Signing In...' : 'Sign in with Google'}
              </button>
            </div>
          ) : !staffRole ? (
            /* Unauthorized Google account */
            <div
              className="bg-[#FFFFFF] border border-[#091326] flex flex-col md:flex-row md:items-center md:justify-between gap-6"
              style={{
                marginTop: 'clamp(28px, 2.5vw, 48px)',
                padding: 'clamp(24px, 2.5vw, 48px)',
              }}
            >
              <div className="max-w-[620px]">
                <h2 className="type-h3 text-[#091326] mb-3">
                  Staff Access Restricted
                </h2>
                <p className="type-body text-[#5F6672]">
                  {user.email} is not authorized to access client consultation
                  records. Ask the firm Owner ({BOOTSTRAP_ADMIN_EMAIL}) to grant
                  access or sign in with an authorized account.
                </p>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                className="btn-base btn-card btn-secondary"
              >
                Sign Out
              </button>
            </div>
          ) : loadingStatus && !serverStatus ? (
            <div
              className="bg-[#FFFFFF] border border-[#091326]"
              style={{
                marginTop: 'clamp(28px, 2.5vw, 48px)',
                padding: 'clamp(24px, 2.5vw, 48px)',
              }}
            >
              <p className="type-body text-[#5F6672]">
                Verifying security state...
              </p>
            </div>
          ) : !passwordToken ? (
            /* Step 2: Staff Password setup or verification */
            <div
              className="bg-[#FFFFFF] border border-[#091326]"
              style={{
                marginTop: 'clamp(28px, 2.5vw, 48px)',
                padding: 'clamp(24px, 2.5vw, 48px)',
              }}
            >
              <p className="type-eyebrow text-[#1E2947] mb-3">
                Step 02 of 03 — Staff Password
              </p>
              <h2 className="type-h3 text-[#091326] mb-3">
                {serverStatus && !serverStatus.hasPasswordConfigured
                  ? 'Set Staff Portal Password'
                  : 'Enter Staff Password'}
              </h2>
              <p className="type-body text-[#5F6672] max-w-[620px] mb-6">
                {serverStatus && !serverStatus.hasPasswordConfigured
                  ? 'Create a staff password (at least 10 characters). Next, you will pair your authenticator app.'
                  : 'Enter your staff password to proceed to Two-Factor Authentication.'}
              </p>

              {serverStatus && !serverStatus.hasPasswordConfigured ? (
                <form
                  onSubmit={handleSetupPassword}
                  className="max-w-[480px] flex flex-col gap-4"
                >
                  <div>
                    <label
                      htmlFor="staff-new-password"
                      className="block type-eyebrow text-[#091326] mb-2"
                    >
                      New Staff Password
                    </label>
                    <input
                      id="staff-new-password"
                      type="password"
                      autoComplete="new-password"
                      minLength={10}
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Minimum 10 characters"
                      className="w-full h-[48px] px-[14px] text-[16px] bg-[#FFFFFF] text-[#091326] border border-[#091326] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="staff-confirm-password"
                      className="block type-eyebrow text-[#091326] mb-2"
                    >
                      Confirm Password
                    </label>
                    <input
                      id="staff-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      minLength={10}
                      required
                      value={passwordConfirmInput}
                      onChange={(e) => setPasswordConfirmInput(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full h-[48px] px-[14px] text-[16px] bg-[#FFFFFF] text-[#091326] border border-[#091326] focus:outline-none"
                    />
                  </div>
                  {factorError && (
                    <p
                      className="text-[15px] text-[#091326] font-medium"
                      role="alert"
                    >
                      {factorError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={factorBusy}
                    className="btn-base btn-card btn-primary w-fit"
                  >
                    {factorBusy ? 'Saving...' : 'Save Password & Continue'}
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={handleVerifyPassword}
                  className="max-w-[480px] flex flex-col gap-4"
                >
                  <div>
                    <label
                      htmlFor="staff-password"
                      className="block type-eyebrow text-[#091326] mb-2"
                    >
                      Staff Password
                    </label>
                    <input
                      id="staff-password"
                      type="password"
                      autoComplete="current-password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="Enter staff password"
                      className="w-full h-[48px] px-[14px] text-[16px] bg-[#FFFFFF] text-[#091326] border border-[#091326] focus:outline-none"
                    />
                  </div>
                  {factorError && (
                    <p
                      className="text-[15px] text-[#091326] font-medium"
                      role="alert"
                    >
                      {factorError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={factorBusy}
                    className="btn-base btn-card btn-primary w-fit"
                  >
                    {factorBusy ? 'Verifying...' : 'Verify Password'}
                  </button>
                </form>
              )}
            </div>
          ) : !mfaToken ? (
            /* Step 3: Authenticator App Two-Factor Authentication */
            <div
              className="bg-[#FFFFFF] border border-[#091326]"
              style={{
                marginTop: 'clamp(28px, 2.5vw, 48px)',
                padding: 'clamp(24px, 2.5vw, 48px)',
              }}
            >
              <p className="type-eyebrow text-[#1E2947] mb-3">
                Step 03 of 03 — Authenticator App 2FA
              </p>

              {serverStatus && !serverStatus.hasTotpEnrolled ? (
                <div>
                  <h2 className="type-h3 text-[#091326] mb-3">
                    Pair Your Authenticator App
                  </h2>
                  <p className="type-body text-[#5F6672] max-w-[640px] mb-6">
                    Two-factor authentication is required before viewing client
                    contact lists. Scan the QR code with Google Authenticator,
                    Authy, or 1Password, then enter the 6-digit code.
                  </p>

                  {!enrollment ? (
                    <div>
                      {factorError && (
                        <p
                          className="text-[15px] text-[#091326] font-medium mb-4"
                          role="alert"
                        >
                          {factorError}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={handleBeginTotpEnroll}
                        disabled={factorBusy}
                        className="btn-base btn-card btn-primary"
                      >
                        {factorBusy
                          ? 'Generating QR Code...'
                          : 'Generate Authenticator QR Code'}
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                      <div className="border border-[#091326] p-6 bg-[#FFFFFF] flex flex-col items-start gap-4">
                        <img
                          src={enrollment.qrDataUrl}
                          alt="Scan this QR code with your authenticator app"
                          width={220}
                          height={220}
                          className="border border-[#091326]"
                        />
                        <div className="w-full">
                          <div className="type-eyebrow text-[#5F6672] mb-1">
                            Manual Setup Key
                          </div>
                          <code className="block p-3 bg-[#E6E7E9] border border-[#091326] text-[14px] text-[#091326] break-all select-all">
                            {enrollment.manualSecret}
                          </code>
                        </div>
                      </div>

                      <form
                        onSubmit={handleConfirmTotpEnroll}
                        className="flex flex-col gap-4 max-w-[380px]"
                      >
                        <div>
                          <label
                            htmlFor="totp-confirm-code"
                            className="block type-eyebrow text-[#091326] mb-2"
                          >
                            6-Digit Authenticator Code
                          </label>
                          <input
                            id="totp-confirm-code"
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            pattern="\d{6}"
                            maxLength={6}
                            required
                            value={totpCodeInput}
                            onChange={(e) =>
                              setTotpCodeInput(
                                e.target.value.replace(/\D/g, '').slice(0, 6)
                              )
                            }
                            placeholder="000000"
                            className="w-full h-[52px] px-[14px] text-[22px] tracking-[0.25em] bg-[#FFFFFF] text-[#091326] border border-[#091326] focus:outline-none"
                          />
                        </div>
                        {factorError && (
                          <p
                            className="text-[15px] text-[#091326] font-medium"
                            role="alert"
                          >
                            {factorError}
                          </p>
                        )}
                        <button
                          type="submit"
                          disabled={factorBusy || totpCodeInput.length !== 6}
                          className="btn-base btn-card btn-primary w-fit"
                        >
                          {factorBusy
                            ? 'Confirming...'
                            : 'Confirm & Unlock Portal'}
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <h2 className="type-h3 text-[#091326] mb-3">
                    Enter Authenticator Code
                  </h2>
                  <p className="type-body text-[#5F6672] max-w-[620px] mb-6">
                    Open your authenticator app and enter the current 6-digit
                    code for {user.email}.
                  </p>
                  <form
                    onSubmit={handleVerifyTotp}
                    className="max-w-[380px] flex flex-col gap-4"
                  >
                    <div>
                      <label
                        htmlFor="totp-verify-code"
                        className="block type-eyebrow text-[#091326] mb-2"
                      >
                        6-Digit Code
                      </label>
                      <input
                        id="totp-verify-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="\d{6}"
                        maxLength={6}
                        required
                        value={totpCodeInput}
                        onChange={(e) =>
                          setTotpCodeInput(
                            e.target.value.replace(/\D/g, '').slice(0, 6)
                          )
                        }
                        placeholder="000000"
                        className="w-full h-[52px] px-[14px] text-[22px] tracking-[0.25em] bg-[#FFFFFF] text-[#091326] border border-[#091326] focus:outline-none"
                      />
                    </div>
                    {factorError && (
                      <p
                        className="text-[15px] text-[#091326] font-medium"
                        role="alert"
                      >
                        {factorError}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={factorBusy || totpCodeInput.length !== 6}
                      className="btn-base btn-card btn-primary w-fit"
                    >
                      {factorBusy ? 'Verifying...' : 'Verify Code & Unlock'}
                    </button>
                  </form>
                </div>
              )}
            </div>
          ) : (
            /* Unlocked Leads & Role Management View */
            <div style={{ marginTop: 'clamp(28px, 2.5vw, 48px)' }}>
              {/* Filter, Search & Owner Export Bar */}
              <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-[clamp(20px,1.6667vw,32px)]">
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { key: 'all', label: `All (${records.length})` },
                      { key: 'new', label: `New (${newCount})` },
                      {
                        key: 'contacted',
                        label: `Contacted (${contactedCount})`,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = statusFilter === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setStatusFilter(tab.key)}
                        className={`h-[44px] px-[18px] text-[15px] border border-[#091326] cursor-pointer transition-colors duration-200 ${
                          active
                            ? 'bg-[#1E2947] text-[#FFFFFF] border-[#1E2947]'
                            : 'bg-[#FFFFFF] text-[#091326] hover:bg-[#1E2947] hover:text-[#FFFFFF] hover:border-[#1E2947]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}

                  {selectedVisibleRecords.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="h-[44px] px-[14px] text-[14px] border border-[#5F6672] bg-[#FFFFFF] text-[#091326] hover:bg-[#1E2947] hover:text-[#FFFFFF] hover:border-[#1E2947] cursor-pointer transition-colors duration-200"
                    >
                      Clear selected ({selectedVisibleRecords.length})
                    </button>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <label htmlFor="admin-lead-source" className="sr-only">
                    Filter by source
                  </label>
                  <select
                    id="admin-lead-source"
                    value={sourceFilter}
                    onChange={(e) =>
                      setSourceFilter(e.target.value as SourceFilter)
                    }
                    className="h-[44px] px-[14px] text-[15px] bg-[#FFFFFF] text-[#091326] border border-[#091326] cursor-pointer focus:outline-none"
                  >
                    <option value="all">All Sources</option>
                    <option value="chatbot">Chat Assistant</option>
                    <option value="contact-form">Contact Form</option>
                  </select>

                  <label htmlFor="admin-lead-search" className="sr-only">
                    Search inquiries
                  </label>
                  <input
                    id="admin-lead-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, email, service..."
                    className="h-[44px] w-full sm:w-[240px] px-[14px] text-[15px] bg-[#FFFFFF] text-[#091326] placeholder:text-[#5F6672] border border-[#091326] focus:outline-none"
                  />

                  {staffRole === 'owner' ? (
                    <button
                      type="button"
                      disabled={exportBusy || visibleRecords.length === 0}
                      onClick={() =>
                        handleExportCsv(
                          selectedVisibleRecords.length > 0
                            ? selectedVisibleRecords
                            : visibleRecords
                        )
                      }
                      aria-label="Export displayed booking inquiries as CSV"
                      className="btn-base btn-primary h-[44px] px-[18px] text-[15px] gap-2"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      {exportBusy
                        ? 'Exporting...'
                        : selectedVisibleRecords.length > 0
                          ? `Export Selected (${selectedVisibleRecords.length})`
                          : `Export CSV (${visibleRecords.length})`}
                    </button>
                  ) : (
                    <span className="h-[44px] px-[14px] inline-flex items-center border border-[#5F6672] text-[13px] text-[#5F6672] bg-[#FFFFFF]">
                      Export &amp; delete restricted to Owner role
                    </span>
                  )}
                </div>
              </div>

              {recordsError && (
                <div
                  className="bg-[#FFFFFF] border border-[#091326] p-5 mb-6"
                  role="alert"
                >
                  <p className="type-body text-[#091326]">{recordsError}</p>
                </div>
              )}

              {loadingRecords ? (
                <div
                  className="bg-[#FFFFFF] border border-[#091326]"
                  style={{ padding: 'clamp(24px, 2.5vw, 48px)' }}
                >
                  <p className="type-body text-[#5F6672]">
                    Loading stored consultation details...
                  </p>
                </div>
              ) : (
                <>
                  <ConsultationCalendar
                    records={visibleRecords}
                    viewYear={calendarYear}
                    viewMonth={calendarMonth}
                    selectedDateKey={selectedDateKey}
                    highlightedRecordId={highlightedRecordId}
                    pendingId={pendingId}
                    onChangeMonth={(y, m) => {
                      setCalendarYear(y);
                      setCalendarMonth(m);
                    }}
                    onSelectDateKey={(dateKey) => setSelectedDateKey(dateKey)}
                    onSelectRecord={(recordId) =>
                      setHighlightedRecordId(recordId)
                    }
                    onToggleStatus={handleToggleStatus}
                  />

                  {visibleRecords.length === 0 ? (
                    <div
                      className="bg-[#FFFFFF] border border-[#091326]"
                      style={{ padding: 'clamp(24px, 2.5vw, 48px)' }}
                    >
                      <p className="type-body text-[#5F6672]">
                        {records.length === 0
                          ? 'No consultation details have been submitted yet.'
                          : 'No consultation records match your current filters.'}
                      </p>
                    </div>
                  ) : (
                    <div className="bg-[#FFFFFF] border border-[#091326] overflow-x-auto">
                  <table className="w-full border-collapse text-left min-w-[1160px]">
                    <thead>
                      <tr className="bg-[#F8F9FA] text-[#5F6672] text-[13px] font-medium border-b border-[#E2E5EA]">
                        <th
                          scope="col"
                          className="w-[44px] px-3 py-3.5 border-r border-[#E2E5EA] text-center"
                        >
                          <input
                            type="checkbox"
                            checked={allVisibleSelected}
                            onChange={toggleSelectAllVisible}
                            aria-label="Select all visible consultation leads"
                            className="w-4 h-4 accent-[#1E2947] cursor-pointer align-middle"
                          />
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3.5 border-r border-[#E2E5EA] whitespace-nowrap font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <UserIcon className="w-3.5 h-3.5 text-[#5F6672]" />
                            Full name
                          </span>
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3.5 border-r border-[#E2E5EA] whitespace-nowrap font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <AtSign className="w-3.5 h-3.5 text-[#5F6672]" />
                            Email
                          </span>
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3.5 border-r border-[#E2E5EA] whitespace-nowrap font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="w-3.5 h-3.5 text-[#5F6672]" />
                            Phone
                          </span>
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3.5 border-r border-[#E2E5EA] whitespace-nowrap font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Briefcase className="w-3.5 h-3.5 text-[#5F6672]" />
                            Service
                          </span>
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3.5 border-r border-[#E2E5EA] whitespace-nowrap font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-[#5F6672]" />
                            Client type
                          </span>
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3.5 border-r border-[#E2E5EA] whitespace-nowrap font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-[#5F6672]" />
                            Preferred slot
                          </span>
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3.5 border-r border-[#E2E5EA] whitespace-nowrap font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <CircleDot className="w-3.5 h-3.5 text-[#5F6672]" />
                            Status
                          </span>
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3.5 border-r border-[#E2E5EA] whitespace-nowrap font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#5F6672]" />
                            Submitted
                          </span>
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3.5 border-r border-[#E2E5EA] whitespace-nowrap font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#5F6672]" />
                            Source
                          </span>
                        </th>
                        <th
                          scope="col"
                          className="px-4 py-3.5 whitespace-nowrap font-medium"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Settings2 className="w-3.5 h-3.5 text-[#5F6672]" />
                            Actions
                          </span>
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {visibleRecords.map((record) => {
                        const isBusy = pendingId === record.id;
                        const isConfirmingDelete = confirmDeleteId === record.id;
                        const isSelected = selectedIds.includes(record.id);
                        const isHighlighted = highlightedRecordId === record.id;
                        const schedule = resolveConsultationSchedule(record);
                        const nextStatus: ConsultationStatus =
                          record.status === 'new' ? 'contacted' : 'new';

                        return (
                          <tr
                            key={record.id}
                            className={`border-b border-[#E2E5EA] last:border-b-0 text-[14px] text-[#091326] transition-colors ${
                              isHighlighted
                                ? 'bg-[#EEF2F6]'
                                : isSelected
                                  ? 'bg-[#F3F5F8]'
                                  : 'hover:bg-[#F8F9FB]'
                            }`}
                          >
                            <td className="px-3 py-3 border-r border-[#E2E5EA] text-center align-middle">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleRowSelection(record.id)}
                                aria-label={`Select consultation for ${record.name}`}
                                className="w-4 h-4 accent-[#1E2947] cursor-pointer align-middle"
                              />
                            </td>

                            <td className="px-4 py-3 border-r border-[#E2E5EA] align-middle whitespace-nowrap">
                              <div className="flex items-center gap-2.5">
                                <span
                                  aria-hidden="true"
                                  className={`w-8 h-8 shrink-0 inline-flex items-center justify-center text-[11px] font-bold tracking-wider ${getAvatarTone(record.name)}`}
                                >
                                  {getInitials(record.name)}
                                </span>
                                <span className="font-semibold text-[#091326]">
                                  {record.name}
                                </span>
                              </div>
                            </td>

                            <td className="px-4 py-3 border-r border-[#E2E5EA] align-middle whitespace-nowrap">
                              {isEmailValue(record.email) ? (
                                <a
                                  href={`mailto:${record.email}`}
                                  className="text-[#091326] underline underline-offset-2 hover:text-[#1E2947]"
                                >
                                  {record.email}
                                </a>
                              ) : (
                                <span className="text-[#5F6672]">
                                  {record.email}
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3 border-r border-[#E2E5EA] align-middle whitespace-nowrap">
                              {isPhoneValue(record.phone) ? (
                                <a
                                  href={`tel:${record.phone.replace(/[^+\d]/g, '')}`}
                                  className="text-[#091326] no-underline hover:underline underline-offset-2"
                                >
                                  {record.phone}
                                </a>
                              ) : (
                                <span className="text-[#5F6672]">
                                  {record.phone}
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3 border-r border-[#E2E5EA] align-middle whitespace-nowrap text-[#091326]">
                              {record.service}
                            </td>

                            <td className="px-4 py-3 border-r border-[#E2E5EA] align-middle text-[#5F6672] max-w-[220px] break-words">
                              {record.businessType}
                            </td>

                            <td className="px-4 py-3 border-r border-[#E2E5EA] align-middle whitespace-nowrap text-[#091326]">
                              <button
                                type="button"
                                onClick={() => {
                                  setCalendarYear(schedule.date.getFullYear());
                                  setCalendarMonth(schedule.date.getMonth());
                                  setSelectedDateKey(schedule.dateKey);
                                  setHighlightedRecordId(record.id);
                                }}
                                title="View this date and time slot on the calendar above"
                                className="bg-transparent border-0 p-0 text-left text-[14px] text-[#091326] hover:text-[#1E2947] hover:underline underline-offset-2 cursor-pointer"
                              >
                                <span className="font-medium">
                                  {schedule.shortDateLabel}
                                </span>{' '}
                                · {schedule.shortTimeLabel}
                              </button>
                            </td>

                            <td className="px-4 py-3 border-r border-[#E2E5EA] align-middle whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#D1D5DB] bg-[#FFFFFF] text-[13px] font-medium text-[#091326]">
                                <span
                                  aria-hidden="true"
                                  className={`w-1.5 h-1.5 inline-block ${
                                    record.status === 'new'
                                      ? 'bg-[#16A34A]'
                                      : 'bg-[#6B7280]'
                                  }`}
                                />
                                {record.status === 'contacted'
                                  ? 'Contacted'
                                  : 'New'}
                              </span>
                            </td>

                            <td className="px-4 py-3 border-r border-[#E2E5EA] align-middle whitespace-nowrap text-[#5F6672]">
                              {record.createdAtLabel}
                            </td>

                            <td className="px-4 py-3 border-r border-[#E2E5EA] align-middle whitespace-nowrap">
                              <span
                                className={`inline-block px-2.5 py-1 text-[13px] font-medium ${
                                  record.source === 'chatbot'
                                    ? 'bg-[#FEF3C7] text-[#92400E]'
                                    : 'bg-[#EEF2F6] text-[#1E2947]'
                                }`}
                              >
                                {record.source === 'contact-form'
                                  ? 'Contact Form'
                                  : 'Chat Assistant'}
                              </span>
                            </td>

                            <td className="px-4 py-3 align-middle whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleToggleStatus(record.id, nextStatus)
                                  }
                                  className="h-[34px] px-3 border border-[#D1D5DB] bg-[#FFFFFF] text-[#091326] hover:bg-[#1E2947] hover:text-[#FFFFFF] hover:border-[#1E2947] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-200"
                                >
                                  {record.status === 'new' ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" />
                                      Mark Contacted
                                    </>
                                  ) : (
                                    <>
                                      <Pencil className="w-3.5 h-3.5" />
                                      Mark New
                                    </>
                                  )}
                                </button>

                                {staffRole === 'owner' &&
                                  (isConfirmingDelete ? (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleDelete(record.id)}
                                        className="h-[34px] px-3 bg-[#1E2947] border border-[#1E2947] text-[#FFFFFF] hover:bg-[#091326] text-[13px] font-medium inline-flex items-center cursor-pointer transition-colors duration-200"
                                      >
                                        {isBusy ? 'Deleting...' : 'Confirm'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="h-[34px] px-2.5 border border-[#D1D5DB] bg-[#FFFFFF] text-[#5F6672] hover:text-[#091326] text-[13px] font-medium inline-flex items-center cursor-pointer transition-colors duration-200"
                                      >
                                        Cancel
                                      </button>
                                    </>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        setConfirmDeleteId(record.id)
                                      }
                                      aria-label={`Delete consultation for ${record.name}`}
                                      className="h-[34px] px-3 border border-[#D1D5DB] bg-[#FFFFFF] text-[#091326] hover:bg-[#091326] hover:text-[#FFFFFF] hover:border-[#091326] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-200"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      Delete
                                    </button>
                                  ))}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
                </>
              )}

              {/* Owner-Only Team Role Permissions */}
              {staffRole === 'owner' && (
                <div
                  className="bg-[#FFFFFF] border border-[#091326]"
                  style={{
                    marginTop: 'clamp(40px, 3.3333vw, 64px)',
                    padding: 'clamp(24px, 2.5vw, 44px)',
                  }}
                >
                  <p className="type-eyebrow text-[#1E2947] mb-2">
                    Owner Controls — Team Role Permissions
                  </p>
                  <h2 className="type-h3 text-[#091326] mb-3">
                    Manage Staff Access
                  </h2>
                  <p className="type-body text-[#5F6672] max-w-[680px] mb-6">
                    Assign accounts as <strong>Staff</strong> (view and mark
                    contacted) or <strong>Owner</strong> (full export, delete,
                    and team permissions).
                  </p>

                  <form
                    onSubmit={handleSaveStaffMember}
                    className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-6"
                  >
                    <div>
                      <label htmlFor="staff-uid-input" className="sr-only">
                        Firebase User ID
                      </label>
                      <input
                        id="staff-uid-input"
                        type="text"
                        required
                        value={staffUidInput}
                        onChange={(e) => setStaffUidInput(e.target.value)}
                        placeholder="Firebase UID"
                        className="w-full h-[44px] px-[12px] text-[15px] bg-[#FFFFFF] text-[#091326] border border-[#091326] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="staff-email-input" className="sr-only">
                        Staff Google Email
                      </label>
                      <input
                        id="staff-email-input"
                        type="email"
                        required
                        value={staffEmailInput}
                        onChange={(e) => setStaffEmailInput(e.target.value)}
                        placeholder="Staff email"
                        className="w-full h-[44px] px-[12px] text-[15px] bg-[#FFFFFF] text-[#091326] border border-[#091326] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="staff-role-select" className="sr-only">
                        Role
                      </label>
                      <select
                        id="staff-role-select"
                        value={staffRoleInput}
                        onChange={(e) =>
                          setStaffRoleInput(
                            e.target.value === 'owner' ? 'owner' : 'staff'
                          )
                        }
                        className="w-full h-[44px] px-[12px] text-[15px] bg-[#FFFFFF] text-[#091326] border border-[#091326] focus:outline-none"
                      >
                        <option value="staff">Staff (View &amp; Update)</option>
                        <option value="owner">
                          Owner (Export &amp; Delete)
                        </option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      disabled={staffBusy}
                      className="btn-base btn-primary h-[44px] px-[18px] text-[15px]"
                    >
                      {staffBusy ? 'Saving...' : 'Grant Access'}
                    </button>
                  </form>

                  {staffFeedback && (
                    <p
                      className="text-[15px] text-[#091326] font-medium mb-4"
                      role="status"
                    >
                      {staffFeedback}
                    </p>
                  )}

                  {loadingStaff ? (
                    <p className="type-body text-[#5F6672]">
                      Loading team permissions...
                    </p>
                  ) : staffMembers.length === 0 ? (
                    <p className="type-body text-[#5F6672]">
                      Only the primary Owner ({BOOTSTRAP_ADMIN_EMAIL}) is
                      currently configured.
                    </p>
                  ) : (
                    <div className="border border-[#E2E5EA] overflow-x-auto">
                      <table className="w-full border-collapse text-left min-w-[680px]">
                        <thead>
                          <tr className="bg-[#F8F9FA] text-[#5F6672] text-[13px] font-medium border-b border-[#E2E5EA]">
                            <th className="px-4 py-3 border-r border-[#E2E5EA] font-medium">
                              Email
                            </th>
                            <th className="px-4 py-3 border-r border-[#E2E5EA] font-medium">
                              Firebase UID
                            </th>
                            <th className="px-4 py-3 border-r border-[#E2E5EA] font-medium">
                              Role
                            </th>
                            <th className="px-4 py-3 border-r border-[#E2E5EA] font-medium">
                              2F Auth
                            </th>
                            <th className="px-4 py-3 font-medium">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {staffMembers.map((member) => (
                            <tr
                              key={member.uid}
                              className="border-b border-[#E2E5EA] last:border-b-0 text-[14px] hover:bg-[#F8F9FB]"
                            >
                              <td className="px-4 py-3 border-r border-[#E2E5EA] font-medium text-[#091326]">
                                {member.email}
                              </td>
                              <td className="px-4 py-3 border-r border-[#E2E5EA] text-[#5F6672] font-mono text-[13px]">
                                {member.uid}
                              </td>
                              <td className="px-4 py-3 border-r border-[#E2E5EA]">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#D1D5DB] bg-[#FFFFFF] text-[13px] font-medium text-[#091326]">
                                  <span
                                    aria-hidden="true"
                                    className="w-1.5 h-1.5 inline-block bg-[#16A34A]"
                                  />
                                  {member.role === 'owner' ? 'Owner' : 'Staff'}
                                </span>
                              </td>
                              <td className="px-4 py-3 border-r border-[#E2E5EA]">
                                <span className="inline-block px-2.5 py-1 bg-[#FEF3C7] text-[#92400E] text-[13px] font-medium">
                                  Required
                                </span>
                              </td>
                              <td className="px-4 py-3">
                                <button
                                  type="button"
                                  disabled={staffBusy}
                                  onClick={() =>
                                    handleRemoveStaffMember(member.uid)
                                  }
                                  className="h-[34px] px-3 border border-[#D1D5DB] bg-[#FFFFFF] text-[#091326] hover:bg-[#091326] hover:text-[#FFFFFF] hover:border-[#091326] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors duration-200"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Remove
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
