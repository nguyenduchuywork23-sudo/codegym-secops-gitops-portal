'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  GitPullRequest,
  Loader2,
  RefreshCw,
  Rocket,
  ShieldAlert,
  UserPlus,
  Workflow,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { apiFetch } from '@/lib/api-client';
import { cn } from '@/lib/utils';

type NotificationType =
  | 'SLA_BREACH'
  | 'PR_MENTION'
  | 'APPROVAL_PENDING'
  | 'APPROVAL_DECIDED'
  | 'PIPELINE_FAILED'
  | 'DEPLOYMENT_STATUS'
  | 'ONBOARDING'
  | 'SYSTEM';

interface NotificationItem {
  id: string;
  userId: string;
  departmentId?: string | null;
  type: NotificationType;
  severity: string;
  title: string;
  message: string;
  linkUrl?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
  department?: {
    id: string;
    code: string;
    name: string;
    slug: string;
    workspacePath: string;
  } | null;
}

interface NotificationsPayload {
  items: NotificationItem[];
  total: number;
  unreadCount: number;
  countsByType: Record<string, number>;
}

const FILTER_TABS: Array<{ key: 'ALL' | 'UNREAD' | NotificationType; label: string }> = [
  { key: 'ALL', label: 'All Alerts' },
  { key: 'UNREAD', label: 'Unread' },
  { key: 'SLA_BREACH', label: 'SLA Breaches' },
  { key: 'APPROVAL_PENDING', label: 'Pending Approvals' },
  { key: 'PIPELINE_FAILED', label: 'Pipeline Failures' },
  { key: 'PR_MENTION', label: 'PR Mentions' },
  { key: 'DEPLOYMENT_STATUS', label: 'CD Deployments' },
  { key: 'ONBOARDING', label: 'Onboarding' },
];

function resolveNotificationDeepLink(item: NotificationItem): string {
  const raw = item.linkUrl?.trim();
  if (raw) {
    if (raw === '/vulns') return '/ws/sec/vulnerabilities';
    if (raw === '/approvals') return '/ws/exec/approvals';
    if (raw === '/ats') return '/ws/people/ats';
    if (raw === '/dms') return '/ws/people/dms';
    return raw;
  }
  switch (item.type) {
    case 'SLA_BREACH':
      return '/ws/sec/vulnerabilities';
    case 'APPROVAL_PENDING':
    case 'APPROVAL_DECIDED':
      return '/ws/exec/approvals';
    case 'PIPELINE_FAILED':
      return '/ws/eng/pipelines';
    case 'PR_MENTION':
      return '/ws/eng/repos/core-payment-gateway/pulls';
    case 'DEPLOYMENT_STATUS':
      return '/ws/infra/deployments';
    case 'ONBOARDING':
      return '/ws/people/onboarding';
    default:
      return '/ws/exec/cockpit';
  }
}

function getNotificationMeta(type: NotificationType) {
  switch (type) {
    case 'SLA_BREACH':
      return {
        icon: ShieldAlert,
        badgeVariant: 'destructive' as const,
        accent: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
      };
    case 'APPROVAL_PENDING':
      return {
        icon: Clock,
        badgeVariant: 'warning' as const,
        accent: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      };
    case 'APPROVAL_DECIDED':
      return {
        icon: CheckCircle2,
        badgeVariant: 'success' as const,
        accent: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      };
    case 'PIPELINE_FAILED':
      return {
        icon: Workflow,
        badgeVariant: 'destructive' as const,
        accent: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
      };
    case 'PR_MENTION':
      return {
        icon: GitPullRequest,
        badgeVariant: 'default' as const,
        accent: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
      };
    case 'DEPLOYMENT_STATUS':
      return {
        icon: Rocket,
        badgeVariant: 'secondary' as const,
        accent: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
      };
    case 'ONBOARDING':
      return {
        icon: UserPlus,
        badgeVariant: 'success' as const,
        accent: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
      };
    default:
      return {
        icon: Bell,
        badgeVariant: 'secondary' as const,
        accent: 'bg-slate-500/10 text-slate-600 dark:text-slate-400',
      };
  }
}

export default function EnterpriseNotificationsPage() {
  const [data, setData] = useState<NotificationsPayload>({
    items: [],
    total: 0,
    unreadCount: 0,
    countsByType: {},
  });
  const [activeTab, setActiveTab] = useState<'ALL' | 'UNREAD' | NotificationType>('ALL');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<NotificationsPayload>('/exec/notifications?limit=100');
      setData(res);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to load enterprise notifications',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const filteredItems = useMemo(() => {
    return data.items.filter((item) => {
      if (activeTab === 'ALL') return true;
      if (activeTab === 'UNREAD') return !item.isRead;
      return item.type === activeTab;
    });
  }, [data.items, activeTab]);

  const handleMarkRead = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      await apiFetch(`/exec/notifications/${id}/read`, { method: 'PATCH' });
      await loadNotifications();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Could not mark notification read' });
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ updatedCount: number }>('/exec/notifications/read-all', {
        method: 'POST',
      });
      setFeedback({
        type: 'success',
        message: `Marked ${res.updatedCount} notification(s) as read.`,
      });
      await loadNotifications();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to mark all as read' });
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Real-Time Enterprise Alerts & Notifications
            </h1>
            {data.unreadCount > 0 ? (
              <Badge variant="destructive" className="font-mono">
                {data.unreadCount} Unread
              </Badge>
            ) : (
              <Badge variant="success">Inbox Zero</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Unified telemetry feed for vulnerability SLA breaches, PR code review mentions, CI/CD failures, and polymorphic approval steps.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadNotifications()}
            disabled={loading}
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
          </Button>
          <Button
            size="sm"
            data-testid="mark-all-read-btn"
            onClick={handleMarkAllRead}
            disabled={markingAll || data.unreadCount === 0}
          >
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </Button>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type === 'error' ? 'destructive' : 'success'}>
          {feedback.type === 'error' ? (
            <AlertCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}

      {/* KPI Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Unread Alerts</p>
              <p className="mt-1 font-mono text-2xl font-bold">{data.unreadCount}</p>
            </div>
            <div className="rounded-lg bg-blue-500/10 p-2.5 text-blue-600 dark:text-blue-400">
              <Bell className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">SLA Breaches</p>
              <p className="mt-1 font-mono text-2xl font-bold text-rose-600 dark:text-rose-400">
                {data.countsByType.SLA_BREACH ?? 0}
              </p>
            </div>
            <div className="rounded-lg bg-rose-500/10 p-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Pending Approvals</p>
              <p className="mt-1 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                {data.countsByType.APPROVAL_PENDING ?? 0}
              </p>
            </div>
            <div className="rounded-lg bg-amber-500/10 p-2.5 text-amber-600 dark:text-amber-400">
              <Clock className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs font-medium text-muted-foreground">CI/CD & PR Events</p>
              <p className="mt-1 font-mono text-2xl font-bold">
                {(data.countsByType.PIPELINE_FAILED ?? 0) +
                  (data.countsByType.PR_MENTION ?? 0) +
                  (data.countsByType.DEPLOYMENT_STATUS ?? 0)}
              </p>
            </div>
            <div className="rounded-lg bg-indigo-500/10 p-2.5 text-indigo-600 dark:text-indigo-400">
              <Workflow className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs & Inbox List */}
      <Card>
        <CardHeader className="space-y-3 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">Alert Stream</CardTitle>
              <CardDescription>
                Filter notifications by operational domain or inspect deep-linked entities.
              </CardDescription>
            </div>
            <span className="font-mono text-xs text-muted-foreground">
              Showing {filteredItems.length} of {data.total}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {FILTER_TABS.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-xs font-medium transition',
                    active
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading enterprise alerts...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed py-12 text-center">
              <Bell className="mx-auto h-8 w-8 text-muted-foreground/50" />
              <p className="mt-2 text-sm font-medium">No notifications match this filter</p>
              <p className="text-xs text-muted-foreground">
                SLA breach warnings, PR reviews, and approval triggers appear here automatically.
              </p>
            </div>
          ) : (
            <div className="divide-y">
              {filteredItems.map((item) => {
                const meta = getNotificationMeta(item.type);
                const Icon = meta.icon;
                const deepLink = resolveNotificationDeepLink(item);

                return (
                  <div
                    key={item.id}
                    className={cn(
                      'flex flex-col justify-between gap-4 py-4 transition sm:flex-row sm:items-center',
                      !item.isRead && 'rounded-lg bg-blue-500/[0.04] px-3',
                    )}
                  >
                    <div className="flex items-start gap-3.5">
                      <div
                        className={cn(
                          'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                          meta.accent,
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {!item.isRead && (
                            <span
                              className="inline-block h-2 w-2 rounded-full bg-blue-600"
                              title="Unread"
                            />
                          )}
                          <span className="text-sm font-semibold">{item.title}</span>
                          <Badge variant={meta.badgeVariant} className="font-mono text-[10px]">
                            {item.type}
                          </Badge>
                          {item.department && (
                            <Badge variant="outline" className="font-mono text-[10px]">
                              {item.department.code}
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">{item.message}</p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                          {new Date(item.createdAt).toLocaleString()}
                          {item.readAt && ` • Read ${new Date(item.readAt).toLocaleTimeString()}`}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button variant="outline" size="sm" asChild>
                        <Link href={deepLink}>
                          Inspect
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </Button>
                      {!item.isRead && (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={busyId === item.id}
                          onClick={() => handleMarkRead(item.id)}
                        >
                          <Check className="h-3.5 w-3.5" />
                          Mark Read
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
