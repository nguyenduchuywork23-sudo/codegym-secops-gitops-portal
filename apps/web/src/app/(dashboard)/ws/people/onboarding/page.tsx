'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileArchive,
  FolderGit2,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, apiFetch } from '@/lib/api-client';
import {
  PeopleForbiddenBanner,
  PeopleWorkspaceHeader,
} from '../_components/people-subnav';

interface ReadyCandidateItem {
  id: string;
  fullName: string;
  email: string;
  stage: string;
  job: { id: string; code: string; title: string; department: string };
  targetDepartment?: { id: string; code: string; name: string; giteaOrgName: string } | null;
  offers: Array<{
    id: string;
    title: string;
    baseSalary: number;
    currency: string;
    status: string;
    startDate: string;
    offeredRole?: { id: string; name: string; displayName: string } | null;
    targetDepartment?: { id: string; code: string; name: string; giteaOrgName: string } | null;
    approvalRequest?: {
      id: string;
      status: string;
      currentStep: number;
      totalSteps: number;
    } | null;
  }>;
}

interface OnboardedEmployeeItem {
  id: string;
  fullName: string;
  email: string;
  giteaAccessGranted: boolean;
  onboardedAt: string | null;
  job: { code: string; title: string };
  targetDepartment?: { code: string; name: string; giteaOrgName: string } | null;
  onboardedUser?: {
    id: string;
    employeeCode: string | null;
    email: string;
    fullName: string;
    jobTitle: string | null;
    giteaUsername: string | null;
    primaryDepartment?: { code: string; name: string; giteaOrgName: string } | null;
    userRoles: Array<{ role: { name: string; displayName: string } }>;
  } | null;
  dmsDocuments: Array<{
    id: string;
    code: string;
    title: string;
    category: string;
    folder?: { path: string } | null;
  }>;
}

interface OnboardingOverviewResponse {
  readyCandidates: ReadyCandidateItem[];
  pendingOfferCandidates: ReadyCandidateItem[];
  onboardedEmployees: OnboardedEmployeeItem[];
  summary: {
    readyToOnboardCount: number;
    pendingApprovalCount: number;
    totalOnboardedCount: number;
  };
}

interface OnboardingReceipt {
  user: {
    id: string;
    employeeCode: string | null;
    email: string;
    fullName: string;
    jobTitle: string | null;
    temporaryPassword: string;
    role: { name: string; displayName: string };
    department: { code: string; name: string; giteaOrgName: string; workspacePath: string };
  };
  gitea: {
    giteaUsername: string | null;
    giteaUserId: number | null;
    orgGranted: string | null;
    giteaAccessGranted: boolean;
    webUrl: string;
  };
  archivedDocuments: {
    folderPath: string;
    cvDocument: { id: string; code: string; title: string; downloadUrl: string | null };
    offerNdaDocument: { id: string; code: string; title: string; downloadUrl: string | null };
  };
}

export default function PeopleAtomicOnboardingPage() {
  const [data, setData] = useState<OnboardingOverviewResponse | null>(null);
  const [departments, setDepartments] = useState<
    Array<{ id: string; code: string; name: string; giteaOrgName: string }>
  >([]);
  const [roles, setRoles] = useState<Array<{ id: string; name: string; displayName: string }>>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [forbiddenMsg, setForbiddenMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [executingId, setExecutingId] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<OnboardingReceipt | null>(null);

  // Per-candidate override state
  const [deptOverrides, setDeptOverrides] = useState<Record<string, string>>({});
  const [roleOverrides, setRoleOverrides] = useState<Record<string, string>>({});
  const [passwordOverrides, setPasswordOverrides] = useState<Record<string, string>>({});
  const [giteaUserOverrides, setGiteaUserOverrides] = useState<Record<string, string>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setForbiddenMsg(null);
    try {
      const [overviewRes, refRes] = await Promise.all([
        apiFetch<OnboardingOverviewResponse>('/people/onboarding'),
        apiFetch<{
          departments: Array<{ id: string; code: string; name: string; giteaOrgName: string }>;
          roles: Array<{ id: string; name: string; displayName: string }>;
        }>('/people/reference').catch(() => ({ departments: [], roles: [] })),
      ]);

      setData(overviewRes);
      setDepartments(refRes.departments);
      setRoles(refRes.roles);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 403) {
        setForbiddenMsg(err.message);
      } else {
        setFeedback({
          type: 'error',
          message: err.message || 'Failed to load onboarding queue',
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleExecuteOnboarding = async (cand: ReadyCandidateItem) => {
    setExecutingId(cand.id);
    setFeedback(null);
    const defaultDeptCode =
      cand.offers[0]?.targetDepartment?.code ||
      cand.targetDepartment?.code ||
      'CYBER-SEC';
    const defaultRoleName = cand.offers[0]?.offeredRole?.name || 'PENTESTER';

    try {
      const res = await apiFetch<OnboardingReceipt>(`/people/onboarding/${cand.id}`, {
        method: 'POST',
        body: JSON.stringify({
          departmentCode: deptOverrides[cand.id] || defaultDeptCode,
          roleName: roleOverrides[cand.id] || defaultRoleName,
          temporaryPassword: passwordOverrides[cand.id] || 'WelcomeSecOps123!',
          giteaUsername: giteaUserOverrides[cand.id] || undefined,
        }),
      });

      setReceipt(res);
      setFeedback({
        type: 'success',
        message: `Atomically onboarded ${res.user.fullName} (${res.user.email}) into ${res.user.department.code}, Gitea org ${res.gitea.orgGranted}, and archived CV + Signed Offer/NDA to /hr-onboarding!`,
      });
      await loadData();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Atomic onboarding execution failed',
      });
    } finally {
      setExecutingId(null);
    }
  };

  if (forbiddenMsg) {
    return (
      <div className="space-y-6">
        <PeopleWorkspaceHeader
          title="Atomic Employee Onboarding Console"
          subtitle="Provision IAM User, RBAC Role, DepartmentMember, Gitea Org access, and Corporate DMS CV/NDA archive in one atomic workflow."
        />
        <PeopleForbiddenBanner message={forbiddenMsg} />
      </div>
    );
  }

  const ready = data?.readyCandidates ?? [];
  const pending = data?.pendingOfferCandidates ?? [];
  const onboarded = data?.onboardedEmployees ?? [];

  return (
    <div className="space-y-6" data-testid="people-onboarding-page">
      <PeopleWorkspaceHeader
        title="Atomic Employee Onboarding Console"
        subtitle="Execute 1-click atomic provisioning across PostgreSQL IAM (User + Role + DepartmentMember), Gitea Organization Teams, and MinIO Corporate DMS (/hr-onboarding)."
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadData()}>
            <RefreshCw className="mr-1.5 h-4 w-4" />
            Refresh Queue
          </Button>
        }
      />

      {feedback && (
        <Alert variant={feedback.type === 'error' ? 'destructive' : 'default'}>
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          )}
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Approved Offers Ready
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">{ready.length}</p>
            </div>
            <UserCheck className="h-8 w-8 text-emerald-500" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Awaiting Offer Approval
              </p>
              <p className="mt-1 text-2xl font-bold text-amber-600">{pending.length}</p>
            </div>
            <Clock className="h-8 w-8 text-amber-500" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Onboarded Employees
              </p>
              <p className="mt-1 text-2xl font-bold">{onboarded.length}</p>
            </div>
            <ShieldCheck className="h-8 w-8 text-indigo-500" />
          </CardContent>
        </Card>
      </div>

      {/* Execution Receipt Card */}
      {receipt && (
        <Card
          data-testid="onboarding-receipt"
          className="border-emerald-500/50 bg-emerald-50/40 dark:bg-emerald-950/20"
        >
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
              Atomic Onboarding Provisioning Receipt — {receipt.user.fullName}
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 text-xs md:grid-cols-3">
            <div className="rounded-md border border-emerald-200 bg-white p-3 dark:border-emerald-900 dark:bg-slate-950">
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <KeyRound className="h-3.5 w-3.5 text-indigo-600" />
                Portal Login & RBAC
              </div>
              <div>
                Login: <strong className="font-mono">{receipt.user.email}</strong>
              </div>
              <div>
                Employee Code: <span className="font-mono">{receipt.user.employeeCode}</span>
              </div>
              <div>
                Temp Password:{' '}
                <span className="font-mono">{receipt.user.temporaryPassword}</span>
              </div>
              <div>
                Department: <Badge variant="secondary">{receipt.user.department.code}</Badge>{' '}
                Role: <Badge variant="outline">{receipt.user.role.name}</Badge>
              </div>
            </div>

            <div className="rounded-md border border-emerald-200 bg-white p-3 dark:border-emerald-900 dark:bg-slate-950">
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <FolderGit2 className="h-3.5 w-3.5 text-emerald-600" />
                Gitea Organization Access
              </div>
              <div>
                Gitea Handle:{' '}
                <strong className="font-mono">@{receipt.gitea.giteaUsername}</strong>
              </div>
              <div>
                Granted Org:{' '}
                <Badge className="font-mono">{receipt.gitea.orgGranted}</Badge>
              </div>
              <div>
                giteaAccessGranted:{' '}
                <span className="font-mono font-semibold text-emerald-600">
                  {String(receipt.gitea.giteaAccessGranted)}
                </span>
              </div>
            </div>

            <div className="rounded-md border border-emerald-200 bg-white p-3 dark:border-emerald-900 dark:bg-slate-950">
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <FileArchive className="h-3.5 w-3.5 text-blue-600" />
                Archived Corporate DMS ({receipt.archivedDocuments.folderPath})
              </div>
              <div className="font-mono">
                CV: {receipt.archivedDocuments.cvDocument.code}
              </div>
              <div className="font-mono">
                Offer/NDA: {receipt.archivedDocuments.offerNdaDocument.code}
              </div>
              <Link
                href="/ws/people/dms"
                className="mt-1.5 inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
              >
                Inspect in Corporate DMS
                <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Ready Candidates Queue */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            1. Candidates Ready for Atomic Onboarding (Offer APPROVED)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8 text-sm text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Checking approved offers...
            </div>
          ) : ready.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No un-onboarded candidates currently have an APPROVED offer. Create an offer in{' '}
              <Link href="/ws/people/ats" className="text-blue-600 underline">
                ATS Kanban
              </Link>{' '}
              and approve it in{' '}
              <Link href="/ws/exec/approvals" className="text-blue-600 underline">
                Executive Approvals
              </Link>
              .
            </div>
          ) : (
            <div className="space-y-4">
              {ready.map((cand) => {
                const offer = cand.offers[0];
                const defaultDept =
                  offer?.targetDepartment?.code ||
                  cand.targetDepartment?.code ||
                  'CYBER-SEC';
                const defaultRole = offer?.offeredRole?.name || 'PENTESTER';

                return (
                  <div
                    key={cand.id}
                    data-testid={`ready-onboarding-card-${cand.email}`}
                    className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div className="flex flex-col justify-between gap-2 md:flex-row md:items-center">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-base">{cand.fullName}</span>
                          <Badge className="bg-emerald-600 text-white">OFFER APPROVED</Badge>
                        </div>
                        <p className="font-mono text-xs text-slate-500">
                          {cand.email} · {cand.job.code} ({offer?.currency} $
                          {offer?.baseSalary.toLocaleString()})
                        </p>
                      </div>
                      <Button
                        size="sm"
                        disabled={executingId === cand.id}
                        data-testid={`execute-onboarding-btn-${cand.email}`}
                        onClick={() => void handleExecuteOnboarding(cand)}
                      >
                        {executingId === cand.id ? (
                          <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                        ) : (
                          <UserCheck className="mr-1.5 h-4 w-4" />
                        )}
                        Execute Atomic Onboarding
                      </Button>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
                      <div>
                        <Label className="text-xs">Target Department & Gitea Org</Label>
                        <select
                          value={deptOverrides[cand.id] ?? defaultDept}
                          onChange={(e) =>
                            setDeptOverrides((p) => ({ ...p, [cand.id]: e.target.value }))
                          }
                          className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                        >
                          {departments.map((d) => (
                            <option key={d.code} value={d.code}>
                              {d.code} (gitea: {d.giteaOrgName})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <Label className="text-xs">Assigned RBAC Role</Label>
                        <select
                          value={roleOverrides[cand.id] ?? defaultRole}
                          onChange={(e) =>
                            setRoleOverrides((p) => ({ ...p, [cand.id]: e.target.value }))
                          }
                          className="mt-1 h-9 w-full rounded-md border border-slate-200 bg-white px-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                        >
                          {roles.map((r) => (
                            <option key={r.name} value={r.name}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <Label className="text-xs">Gitea Username Hint</Label>
                        <Input
                          value={
                            giteaUserOverrides[cand.id] ??
                            cand.email.split('@')[0].replace(/[^a-z0-9-]/gi, '-')
                          }
                          onChange={(e) =>
                            setGiteaUserOverrides((p) => ({
                              ...p,
                              [cand.id]: e.target.value,
                            }))
                          }
                          className="mt-1 h-9 text-xs font-mono"
                        />
                      </div>

                      <div>
                        <Label className="text-xs">Initial Portal/Git Password</Label>
                        <Input
                          value={passwordOverrides[cand.id] ?? 'WelcomeSecOps123!'}
                          onChange={(e) =>
                            setPasswordOverrides((p) => ({
                              ...p,
                              [cand.id]: e.target.value,
                            }))
                          }
                          className="mt-1 h-9 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pending Offers Section */}
      {pending.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-amber-700 dark:text-amber-400">
              Offers Pending Polymorphic Approval ({pending.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {pending.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded border border-slate-200 px-3 py-2 dark:border-slate-800"
              >
                <span>
                  <strong>{c.fullName}</strong> ({c.email}) — {c.job.code}
                </span>
                <Link
                  href="/ws/exec/approvals"
                  className="inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
                >
                  Approve in EXEC-GRC Inbox
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Recently Onboarded Employees Ledger */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            2. Recently Onboarded Employees Ledger (IAM + Gitea Org + DMS)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {onboarded.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500">
              No candidates onboarded yet in this session.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                    <th className="py-2.5 pr-3">Employee & Login</th>
                    <th className="px-3 py-2.5">Department & Role</th>
                    <th className="px-3 py-2.5">Gitea Provisioning</th>
                    <th className="py-2.5 pl-3">Archived DMS Dossier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {onboarded.map((emp) => {
                    const usr = emp.onboardedUser;
                    const dept = usr?.primaryDepartment ?? emp.targetDepartment;
                    return (
                      <tr key={emp.id} data-testid={`onboarded-row-${emp.email}`}>
                        <td className="py-3 pr-3">
                          <div className="font-medium">{emp.fullName}</div>
                          <div className="font-mono text-xs text-slate-500">
                            {usr?.email ?? emp.email} · {usr?.employeeCode ?? 'EMP'}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {dept && (
                            <Badge variant="secondary" className="font-mono text-xs">
                              {dept.code}
                            </Badge>
                          )}
                          <div className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                            {usr?.userRoles?.map((ur) => ur.role.name).join(', ') || 'MEMBER'}
                          </div>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs">
                          <div>@{usr?.giteaUsername ?? 'provisioned'}</div>
                          <div className="text-[11px] text-emerald-600">
                            Org: {dept?.giteaOrgName ?? 'people-ops'} (
                            {emp.giteaAccessGranted ? 'Granted' : 'Pending'})
                          </div>
                        </td>
                        <td className="py-3 pl-3">
                          <div className="flex flex-wrap gap-1.5">
                            {emp.dmsDocuments.map((d) => (
                              <Link key={d.id} href="/ws/people/dms">
                                <Badge
                                  variant="outline"
                                  className="cursor-pointer font-mono text-[11px] hover:border-blue-500"
                                >
                                  {d.code} ({d.category})
                                </Badge>
                              </Link>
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
        </CardContent>
      </Card>
    </div>
  );
}
