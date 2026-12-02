'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  DollarSign,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Users,
  X,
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

type RequisitionStatus =
  | 'DRAFT'
  | 'OPEN'
  | 'APPROVED'
  | 'ON_HOLD'
  | 'FILLED'
  | 'CANCELLED';

interface RequisitionItem {
  id: string;
  code: string;
  title: string;
  departmentId: string;
  employmentType: string;
  headcount: number;
  filledCount: number;
  budgetMin: number | null;
  budgetMax: number | null;
  currency: string;
  priority: string;
  status: RequisitionStatus;
  justification: string | null;
  targetStartDate: string | null;
  createdAt: string;
  department: {
    id: string;
    code: string;
    name: string;
    giteaOrgName: string;
    workspacePath: string;
  };
  targetRole: {
    id: string;
    name: string;
    displayName: string;
  } | null;
  requestedBy: {
    id: string;
    email: string;
    fullName: string;
  };
  approvedBy: {
    id: string;
    email: string;
    fullName: string;
  } | null;
  jobs: Array<{
    id: string;
    code: string;
    title: string;
    status: string;
    _count?: { candidates: number };
  }>;
}

interface RequisitionsResponse {
  items: RequisitionItem[];
  summary: {
    total: number;
    draft: number;
    open: number;
    approved: number;
    filled: number;
    totalHeadcount: number;
    totalFilled: number;
    totalBudgetMax: number;
  };
}

interface ReferencePayload {
  departments: Array<{ id: string; code: string; name: string; giteaOrgName: string }>;
  roles: Array<{ id: string; name: string; displayName: string }>;
}

const STATUS_TRANSITIONS: RequisitionStatus[] = [
  'DRAFT',
  'OPEN',
  'APPROVED',
  'FILLED',
  'ON_HOLD',
  'CANCELLED',
];

function statusBadgeClass(status: RequisitionStatus): string {
  switch (status) {
    case 'APPROVED':
      return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
    case 'OPEN':
      return 'border-blue-500/40 bg-blue-500/10 text-blue-700 dark:text-blue-300';
    case 'FILLED':
      return 'border-purple-500/40 bg-purple-500/10 text-purple-700 dark:text-purple-300';
    case 'DRAFT':
      return 'border-slate-400/40 bg-slate-500/10 text-slate-700 dark:text-slate-300';
    case 'ON_HOLD':
      return 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300';
    case 'CANCELLED':
      return 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300';
    default:
      return '';
  }
}

export default function PeopleRequisitionsPage() {
  const [data, setData] = useState<RequisitionsResponse | null>(null);
  const [reference, setReference] = useState<ReferencePayload>({
    departments: [],
    roles: [],
  });
  const [loading, setLoading] = useState(true);
  const [forbiddenMsg, setForbiddenMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<RequisitionStatus | 'ALL'>('ALL');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Create form state
  const [formTitle, setFormTitle] = useState('');
  const [formDeptCode, setFormDeptCode] = useState('CYBER-SEC');
  const [formRoleName, setFormRoleName] = useState('PENTESTER');
  const [formHeadcount, setFormHeadcount] = useState(1);
  const [formBudgetMin, setFormBudgetMin] = useState(140000);
  const [formBudgetMax, setFormBudgetMax] = useState(180000);
  const [formPriority, setFormPriority] = useState('HIGH');
  const [formStatus, setFormStatus] = useState<RequisitionStatus>('OPEN');
  const [formJustification, setFormJustification] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setForbiddenMsg(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (deptFilter !== 'ALL') params.set('department', deptFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const qs = params.toString();

      const [reqRes, refRes] = await Promise.all([
        apiFetch<RequisitionsResponse>(
          `/people/requisitions${qs ? `?${qs}` : ''}`,
        ),
        apiFetch<ReferencePayload>('/people/reference').catch(() => ({
          departments: [],
          roles: [],
        })),
      ]);

      setData(reqRes);
      setReference(refRes);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 403) {
        setForbiddenMsg(err.message);
      } else {
        setFeedback({
          type: 'error',
          message: err.message || 'Failed to load headcount requisitions',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, deptFilter, searchQuery]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateRequisition = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await apiFetch<RequisitionItem>('/people/requisitions', {
        method: 'POST',
        body: JSON.stringify({
          title: formTitle,
          departmentCode: formDeptCode,
          targetRoleName: formRoleName,
          headcount: Number(formHeadcount),
          budgetMin: Number(formBudgetMin),
          budgetMax: Number(formBudgetMax),
          currency: 'USD',
          priority: formPriority,
          status: formStatus,
          justification: formJustification,
        }),
      });
      setShowCreateModal(false);
      setFormTitle('');
      setFormJustification('');
      setFeedback({
        type: 'success',
        message: `Created headcount requisition ${created.code} (${created.title}).`,
      });
      await loadData();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to create requisition',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (req: RequisitionItem) => {
    setActionBusyId(req.id);
    setFeedback(null);
    try {
      await apiFetch(`/people/requisitions/${req.id}/approve`, {
        method: 'POST',
      });
      setFeedback({
        type: 'success',
        message: `Approved requisition ${req.code}. Ready to publish ATS Job Opening.`,
      });
      await loadData();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to approve requisition',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleStatusChange = async (reqId: string, nextStatus: RequisitionStatus) => {
    setActionBusyId(reqId);
    setFeedback(null);
    try {
      await apiFetch(`/people/requisitions/${reqId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setFeedback({
        type: 'success',
        message: `Updated requisition status to ${nextStatus}.`,
      });
      await loadData();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to transition status',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handlePublishJob = async (req: RequisitionItem) => {
    setActionBusyId(req.id);
    setFeedback(null);
    try {
      const res = await apiFetch<{ job: { code: string; title: string } }>(
        `/people/requisitions/${req.id}/publish-job`,
        {
          method: 'POST',
          body: JSON.stringify({}),
        },
      );
      setFeedback({
        type: 'success',
        message: `Published ATS Job Opening ${res.job.code} (${res.job.title}) from ${req.code}!`,
      });
      await loadData();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err.message || 'Failed to publish ATS job opening',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  if (forbiddenMsg) {
    return (
      <div className="space-y-6">
        <PeopleWorkspaceHeader
          title="Department Headcount Requisitions"
          subtitle="Corporate workforce planning, compensation bands, and 1-click ATS job publishing."
        />
        <PeopleForbiddenBanner message={forbiddenMsg} />
      </div>
    );
  }

  const items = data?.items ?? [];
  const summary = data?.summary;

  return (
    <div className="space-y-6" data-testid="people-requisitions-page">
      <PeopleWorkspaceHeader
        title="Department Headcount Requisitions"
        subtitle="Govern cross-department hiring plans, salary bands, approval states, and 1-click ATS Job Opening publication."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void loadData()}>
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Refresh
            </Button>
            <Button
              size="sm"
              data-testid="new-requisition-btn"
              onClick={() => setShowCreateModal(true)}
            >
              <Plus className="mr-1.5 h-4 w-4" />
              New Requisition
            </Button>
          </>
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

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Total Requisitions
              </p>
              <p className="mt-1 text-2xl font-bold">{summary?.total ?? 0}</p>
              <p className="mt-0.5 text-xs text-slate-500">
                {summary?.open ?? 0} Open · {summary?.draft ?? 0} Draft
              </p>
            </div>
            <Briefcase className="h-8 w-8 text-slate-400" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Approved & Active
              </p>
              <p className="mt-1 text-2xl font-bold text-emerald-600">
                {summary?.approved ?? 0}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {summary?.filled ?? 0} Filled requisitions
              </p>
            </div>
            <CheckCircle2 className="h-8 w-8 text-emerald-500" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Headcount Capacity
              </p>
              <p className="mt-1 text-2xl font-bold">
                {summary?.totalFilled ?? 0} / {summary?.totalHeadcount ?? 0}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Filled vs Target Seats</p>
            </div>
            <Users className="h-8 w-8 text-blue-500" />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Budget Ceiling (USD)
              </p>
              <p className="mt-1 text-2xl font-bold">
                ${((summary?.totalBudgetMax ?? 0) / 1000).toFixed(0)}k
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Annualized Max Allocation</p>
            </div>
            <DollarSign className="h-8 w-8 text-amber-500" />
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search by code (REQ-2026-SEC-01), role title, or justification..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9"
            />
          </div>
          <select
            aria-label="Filter by Department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-950"
          >
            <option value="ALL">All 6 Departments</option>
            {reference.departments.map((d) => (
              <option key={d.id} value={d.code}>
                {d.code} — {d.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as RequisitionStatus | 'ALL')}
            className="h-10 rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-950"
          >
            <option value="ALL">All Statuses</option>
            {STATUS_TRANSITIONS.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {/* Requisitions Table */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Corporate Headcount Requisitions Ledger</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" />
              Loading department headcount requisitions...
            </div>
          ) : items.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No headcount requisitions match the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                    <th className="py-3 pr-4">Code & Title</th>
                    <th className="px-3 py-3">Target Dept & Role</th>
                    <th className="px-3 py-3">Seats</th>
                    <th className="px-3 py-3">Budget Band</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Published ATS Jobs</th>
                    <th className="py-3 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {items.map((req) => {
                    const isBusy = actionBusyId === req.id;
                    return (
                      <tr key={req.id} data-testid={`requisition-row-${req.code}`}>
                        <td className="py-3.5 pr-4 align-top">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {req.code}
                            </span>
                            <Badge variant="outline" className="text-[10px]">
                              {req.priority}
                            </Badge>
                          </div>
                          <div className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
                            {req.title}
                          </div>
                          {req.justification && (
                            <p className="mt-1 line-clamp-2 max-w-md text-xs text-slate-500">
                              {req.justification}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          <Badge variant="secondary" className="font-mono text-xs">
                            {req.department.code}
                          </Badge>
                          <div className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                            Role:{' '}
                            <span className="font-mono font-medium">
                              {req.targetRole?.name ?? 'UNSPECIFIED'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Req by {req.requestedBy.fullName}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 align-top font-mono text-xs">
                          {req.filledCount} / {req.headcount}
                          <div className="text-[11px] font-sans text-slate-400">
                            {req.employmentType}
                          </div>
                        </td>
                        <td className="px-3 py-3.5 align-top font-mono text-xs">
                          {req.budgetMin != null && req.budgetMax != null ? (
                            <>
                              {req.currency} ${req.budgetMin.toLocaleString()} – $
                              {req.budgetMax.toLocaleString()}
                            </>
                          ) : (
                            <span className="text-slate-400">TBD</span>
                          )}
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          <div className="flex flex-col gap-1.5">
                            <Badge
                              variant="outline"
                              className={`w-fit ${statusBadgeClass(req.status)}`}
                            >
                              {req.status}
                            </Badge>
                            <select
                              aria-label={`Status transition for ${req.code}`}
                              disabled={isBusy}
                              value={req.status}
                              onChange={(e) =>
                                void handleStatusChange(
                                  req.id,
                                  e.target.value as RequisitionStatus,
                                )
                              }
                              className="h-7 rounded border border-slate-200 bg-transparent px-1.5 text-xs dark:border-slate-700"
                            >
                              {STATUS_TRANSITIONS.map((st) => (
                                <option key={st} value={st}>
                                  Move → {st}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          {req.jobs && req.jobs.length > 0 ? (
                            <div className="flex flex-col gap-1">
                              {req.jobs.map((j) => (
                                <Link
                                  key={j.id}
                                  href="/ws/people/ats"
                                  className="inline-flex items-center gap-1 font-mono text-xs text-blue-600 hover:underline dark:text-blue-400"
                                >
                                  {j.code}
                                  <ExternalLink className="h-3 w-3" />
                                </Link>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">No job published</span>
                          )}
                        </td>
                        <td className="py-3.5 pl-3 text-right align-top">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {(req.status === 'DRAFT' || req.status === 'OPEN') && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isBusy}
                                data-testid={`approve-req-btn-${req.code}`}
                                onClick={() => void handleApprove(req)}
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5 text-emerald-600" />
                                Approve
                              </Button>
                            )}
                            {req.status === 'APPROVED' && (
                              <Button
                                size="sm"
                                disabled={isBusy}
                                data-testid={`publish-job-btn-${req.code}`}
                                onClick={() => void handlePublishJob(req)}
                              >
                                <Rocket className="mr-1 h-3.5 w-3.5" />
                                Publish ATS Job Opening
                              </Button>
                            )}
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

      {/* Create Requisition Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-950">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <h2 className="text-lg font-semibold">New Department Headcount Requisition</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRequisition} className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="req-title">Position / Requisition Title</Label>
                <Input
                  id="req-title"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Principal DevSecOps & GitOps Architect"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="req-dept">Target Department</Label>
                  <select
                    id="req-dept"
                    value={formDeptCode}
                    onChange={(e) => setFormDeptCode(e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-950"
                  >
                    {(reference.departments.length > 0
                      ? reference.departments
                      : [
                          { id: '1', code: 'CYBER-SEC', name: 'Cybersecurity & AppSec', giteaOrgName: 'cyber-sec' },
                          { id: '2', code: 'ENG-PROD', name: 'Product Engineering', giteaOrgName: 'eng-prod' },
                          { id: '3', code: 'INFRA-SRE', name: 'Infrastructure & GitOps', giteaOrgName: 'infra-sre' },
                          { id: '4', code: 'QA-REL', name: 'QA & Release', giteaOrgName: 'qa-rel' },
                          { id: '5', code: 'PEOPLE-OPS', name: 'People Ops', giteaOrgName: 'people-ops' },
                        ]
                    ).map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="req-role">Target RBAC Role</Label>
                  <select
                    id="req-role"
                    value={formRoleName}
                    onChange={(e) => setFormRoleName(e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-950"
                  >
                    {(reference.roles.length > 0
                      ? reference.roles
                      : [
                          { id: '1', name: 'PENTESTER', displayName: 'Pentester' },
                          { id: '2', name: 'DEVELOPER', displayName: 'Developer' },
                          { id: '3', name: 'INFRA_LEAD', displayName: 'Infra Lead' },
                          { id: '4', name: 'QA_LEAD', displayName: 'QA Lead' },
                          { id: '5', name: 'HR', displayName: 'HR' },
                        ]
                    ).map((r) => (
                      <option key={r.name} value={r.name}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="req-headcount">Headcount</Label>
                  <Input
                    id="req-headcount"
                    type="number"
                    min={1}
                    value={formHeadcount}
                    onChange={(e) => setFormHeadcount(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="req-min">Budget Min ($)</Label>
                  <Input
                    id="req-min"
                    type="number"
                    min={0}
                    value={formBudgetMin}
                    onChange={(e) => setFormBudgetMin(Number(e.target.value))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="req-max">Budget Max ($)</Label>
                  <Input
                    id="req-max"
                    type="number"
                    min={0}
                    value={formBudgetMax}
                    onChange={(e) => setFormBudgetMax(Number(e.target.value))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="req-priority">Priority</Label>
                  <select
                    id="req-priority"
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value)}
                    className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-950"
                  >
                    <option value="CRITICAL">CRITICAL</option>
                    <option value="HIGH">HIGH</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="LOW">LOW</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="req-init-status">Initial Status</Label>
                  <select
                    id="req-init-status"
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as RequisitionStatus)}
                    className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm dark:border-slate-800 dark:bg-slate-950"
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="OPEN">OPEN</option>
                    <option value="APPROVED">APPROVED</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="req-justification">Business Justification</Label>
                <textarea
                  id="req-justification"
                  rows={3}
                  value={formJustification}
                  onChange={(e) => setFormJustification(e.target.value)}
                  placeholder="Describe headcount impact, SLA targets, and repository ownership..."
                  className="w-full rounded-md border border-slate-200 bg-transparent p-2.5 text-sm dark:border-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                  Create Requisition
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
