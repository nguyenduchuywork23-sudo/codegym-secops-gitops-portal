'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  GitBranch,
  KeyRound,
  Laptop,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Terminal,
  Trash2,
} from 'lucide-react';
import { ExtendedUserProfile } from '@/components/layout/workspace-config';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';

interface ActiveSessionItem {
  id: string;
  deviceName: string;
  userAgent?: string | null;
  ipAddress: string;
  lastUsedAt: string;
  expiresAt: string;
  createdAt: string;
  isCurrent: boolean;
}

interface TotpSetupState {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

interface PatRecord {
  id: string;
  name: string;
  tokenPrefix: string;
  scopes: string[];
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
}

interface MintedPatResponse extends PatRecord {
  token: string;
}

const AVAILABLE_PAT_SCOPES = [
  { code: 'git:read', label: 'git:read (Clone & Pull)' },
  { code: 'git:write', label: 'git:write (Push & PRs)' },
  { code: 'cicd:read', label: 'cicd:read (Pipeline Logs)' },
  { code: 'vuln:read', label: 'vuln:read (Scanner CLI)' },
];

function decodeBase32(base32: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const cleaned = base32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const ch of cleaned) {
    const val = alphabet.indexOf(ch);
    if (val >= 0) {
      bits += val.toString(2).padStart(5, '0');
    }
  }
  const bytes = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  }
  return bytes;
}

async function generateBrowserRfc6238Totp(base32Secret: string): Promise<string> {
  const keyBytes = decodeBase32(base32Secret);
  const counter = Math.floor(Date.now() / 1000 / 30);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const cryptoKey = await window.crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await window.crypto.subtle.sign('HMAC', cryptoKey, counterBuf));
  const offset = sig[sig.length - 1] & 0x0f;
  const binary =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export default function UnifiedSecuritySettingsPage() {
  const { user, refreshProfile } = useAuth();
  const extUser = user as ExtendedUserProfile | null;

  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // 1. Sessions State
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  // 2. TOTP 2FA State
  const [totpSetup, setTotpSetup] = useState<TotpSetupState | null>(null);
  const [liveTotpToken, setLiveTotpToken] = useState<string>('');
  const [totpCode, setTotpCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [disableCode, setDisableCode] = useState('');
  const [busyTotp, setBusyTotp] = useState(false);

  // 3. Personal Access Tokens (PAT) State
  const [pats, setPats] = useState<PatRecord[]>([]);
  const [loadingPats, setLoadingPats] = useState(true);
  const [patName, setPatName] = useState('');
  const [patDays, setPatDays] = useState('90');
  const [selectedScopes, setSelectedScopes] = useState<string[]>(['git:read', 'git:write']);
  const [mintingPat, setMintingPat] = useState(false);
  const [newlyMintedPat, setNewlyMintedPat] = useState<MintedPatResponse | null>(null);
  const [copiedPat, setCopiedPat] = useState(false);
  const [revokingPatId, setRevokingPatId] = useState<string | null>(null);

  const loadSecurityData = useCallback(async () => {
    setLoadingSessions(true);
    setLoadingPats(true);
    try {
      const [sessRes, patRes] = await Promise.all([
        apiFetch<ActiveSessionItem[]>('/auth/sessions'),
        apiFetch<PatRecord[]>('/auth/pats'),
      ]);
      setSessions(sessRes ?? []);
      setPats(patRes ?? []);
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to load sessions and personal access tokens',
      });
    } finally {
      setLoadingSessions(false);
      setLoadingPats(false);
    }
  }, []);

  useEffect(() => {
    void loadSecurityData();
  }, [loadSecurityData]);

  useEffect(() => {
    if (!totpSetup?.secret || typeof window === 'undefined' || !window.crypto?.subtle) {
      setLiveTotpToken('');
      return;
    }
    let cancelled = false;
    const updateToken = () => {
      generateBrowserRfc6238Totp(totpSetup.secret)
        .then((tok) => {
          if (!cancelled) setLiveTotpToken(tok);
        })
        .catch(() => undefined);
    };
    updateToken();
    const id = window.setInterval(updateToken, 5000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [totpSetup]);

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingId(sessionId);
    setFeedback(null);
    try {
      await apiFetch(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
      setFeedback({ type: 'success', message: 'Device session revoked.' });
      await loadSecurityData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Could not revoke session' });
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeOthers = async () => {
    setRevokingId('others');
    setFeedback(null);
    try {
      const res = await apiFetch<{ revokedCount: number }>('/auth/sessions/revoke-others', {
        method: 'POST',
      });
      setFeedback({
        type: 'success',
        message: `Revoked ${res.revokedCount} other active session(s).`,
      });
      await loadSecurityData();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to revoke other sessions' });
    } finally {
      setRevokingId(null);
    }
  };

  const handleStartTotpSetup = async () => {
    setBusyTotp(true);
    setFeedback(null);
    try {
      const data = await apiFetch<TotpSetupState>('/auth/2fa/setup', { method: 'POST' });
      setTotpSetup(data);
      setBackupCodes(null);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to initialize TOTP setup' });
    } finally {
      setBusyTotp(false);
    }
  };

  const handleEnableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyTotp(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{ enabled: boolean; backupCodes: string[] }>('/auth/2fa/enable', {
        method: 'POST',
        body: JSON.stringify({ code: totpCode.trim() }),
      });
      setBackupCodes(res.backupCodes);
      setTotpSetup(null);
      setTotpCode('');
      await refreshProfile();
      setFeedback({
        type: 'success',
        message: 'Two-factor authentication enabled! Store your single-use backup codes securely.',
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Invalid TOTP verification code' });
    } finally {
      setBusyTotp(false);
    }
  };

  const handleDisableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyTotp(true);
    setFeedback(null);
    try {
      await apiFetch('/auth/2fa/disable', {
        method: 'POST',
        body: JSON.stringify({ code: disableCode.trim() }),
      });
      setDisableCode('');
      setBackupCodes(null);
      await refreshProfile();
      setFeedback({ type: 'success', message: 'Two-factor authentication has been disabled.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Invalid TOTP or backup code' });
    } finally {
      setBusyTotp(false);
    }
  };

  const toggleScope = (scopeCode: string) => {
    setSelectedScopes((prev) =>
      prev.includes(scopeCode) ? prev.filter((s) => s !== scopeCode) : [...prev, scopeCode],
    );
  };

  const handleMintPat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patName.trim()) return;
    setMintingPat(true);
    setFeedback(null);
    try {
      const res = await apiFetch<MintedPatResponse>('/auth/pats', {
        method: 'POST',
        body: JSON.stringify({
          name: patName.trim(),
          scopes: selectedScopes.length > 0 ? selectedScopes : ['git:read'],
          expiresInDays: Number(patDays) || 90,
        }),
      });
      setNewlyMintedPat(res);
      setPatName('');
      await loadSecurityData();
      setFeedback({
        type: 'success',
        message: `Minted Personal Access Token "${res.name}". Copy the raw secret now — it is hashed at rest and shown only once.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to mint PAT' });
    } finally {
      setMintingPat(false);
    }
  };

  const handleRevokePat = async (patId: string) => {
    setRevokingPatId(patId);
    setFeedback(null);
    try {
      await apiFetch(`/auth/pats/${patId}`, { method: 'DELETE' });
      if (newlyMintedPat?.id === patId) {
        setNewlyMintedPat(null);
      }
      await loadSecurityData();
      setFeedback({ type: 'success', message: 'Personal Access Token revoked.' });
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to revoke PAT' });
    } finally {
      setRevokingPatId(null);
    }
  };

  const handleCopyToken = (raw: string) => {
    navigator.clipboard?.writeText(raw);
    setCopiedPat(true);
    setTimeout(() => setCopiedPat(false), 1800);
  };

  if (!extUser) return null;

  const activePats = pats.filter((p) => !p.revokedAt);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              Security, Sessions, TOTP 2FA & Git PATs
            </h1>
            {extUser.totpEnabled ? (
              <Badge variant="success" className="gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                RFC 6238 2FA Active
              </Badge>
            ) : (
              <Badge variant="secondary">2FA Not Enrolled</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage signed-in devices, enroll RFC 6238 TOTP MFA, and mint scoped Personal Access Tokens for Gitea CLI operations.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => void loadSecurityData()}
          disabled={loadingSessions || loadingPats}
        >
          <RefreshCw
            className={`h-4 w-4 ${loadingSessions || loadingPats ? 'animate-spin' : ''}`}
          />
          Refresh Security State
        </Button>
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

      {/* SECTION 1: Active Device Sessions */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg">1. Active Device Sessions & IP Telemetry</CardTitle>
            <CardDescription>
              Refresh tokens rotate on every silent renewal and are stored hashed in Redis & PostgreSQL (`sessions`).
            </CardDescription>
          </div>
          {sessions.length > 1 && (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleRevokeOthers}
              disabled={revokingId === 'others'}
            >
              Revoke All Other Devices
            </Button>
          )}
        </CardHeader>

        <CardContent>
          {loadingSessions ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading active sessions...
            </div>
          ) : sessions.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">No active sessions found.</p>
          ) : (
            <div className="divide-y">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg bg-secondary">
                      <Laptop className="h-4 w-4 text-foreground" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{s.deviceName || 'Browser Session'}</span>
                        {s.isCurrent && <Badge variant="success">Current Device</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        IP: <span className="font-mono">{s.ipAddress || '127.0.0.1'}</span> • Last used:{' '}
                        {new Date(s.lastUsedAt).toLocaleString()}
                      </p>
                      {s.userAgent && (
                        <p className="mt-0.5 max-w-xl truncate text-[11px] text-muted-foreground">
                          {s.userAgent}
                        </p>
                      )}
                    </div>
                  </div>

                  <Button
                    variant={s.isCurrent ? 'outline' : 'destructive'}
                    size="sm"
                    disabled={revokingId === s.id}
                    onClick={() => handleRevokeSession(s.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {s.isCurrent ? 'End Session' : 'Revoke'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* SECTION 2: TOTP 2FA Enrollment */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-lg">2. Authenticator App (RFC 6238 TOTP 2FA)</CardTitle>
              <CardDescription>
                Enforced security posture for privileged roles (`SUPER_ADMIN`, `EXEC_AUDITOR`, `SECURITY_LEAD`, `INFRA_LEAD`).
              </CardDescription>
            </div>
            {extUser.totpEnabled ? (
              <Badge variant="success" className="gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                Enabled
              </Badge>
            ) : (
              <Badge variant="warning" className="gap-1">
                <ShieldOff className="h-3.5 w-3.5" />
                Disabled
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {backupCodes && backupCodes.length > 0 && (
            <Alert variant="warning">
              <KeyRound className="h-4 w-4" />
              <AlertTitle>Recovery Backup Codes (Save Immediately)</AlertTitle>
              <AlertDescription>
                <p className="mb-2 text-xs">
                  Each recovery code works once if you lose access to your authenticator device:
                </p>
                <div
                  data-testid="backup-codes-list"
                  className="grid grid-cols-2 gap-2 rounded-lg bg-slate-950 p-3 font-mono text-xs text-emerald-300 sm:grid-cols-4"
                >
                  {backupCodes.map((c) => (
                    <span key={c} data-testid="backup-code-item">
                      {c}
                    </span>
                  ))}
                </div>
              </AlertDescription>
            </Alert>
          )}

          {!extUser.totpEnabled ? (
            !totpSetup ? (
              <div className="flex flex-col items-start justify-between gap-3 rounded-xl border bg-muted/30 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <p className="text-sm font-medium">Protect your account with TOTP MFA</p>
                  <p className="text-xs text-muted-foreground">
                    Generate a QR code compatible with Google Authenticator, 1Password, or Authy.
                  </p>
                </div>
                <Button
                  type="button"
                  data-testid="setup-totp-btn"
                  onClick={handleStartTotpSetup}
                  disabled={busyTotp}
                >
                  <QrCode className="h-4 w-4" />
                  Setup Authenticator 2FA
                </Button>
              </div>
            ) : (
              <div className="grid gap-6 rounded-xl border p-4 md:grid-cols-2">
                <div className="flex flex-col items-center justify-center space-y-3 rounded-lg bg-white p-4 text-slate-900 border">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={totpSetup.qrCodeDataUrl}
                    alt="TOTP Enrollment QR Code"
                    className="h-44 w-44 rounded"
                  />
                  <div className="text-center">
                    <p className="text-[11px] uppercase tracking-wider text-slate-500">
                      Base32 Secret Key
                    </p>
                    <code
                      data-testid="totp-secret-code"
                      className="mt-0.5 block select-all rounded bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-900"
                    >
                      {totpSetup.secret}
                    </code>
                  </div>
                </div>

                <form onSubmit={handleEnableTotp} className="flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <h4 className="text-sm font-semibold">Verify Enrollment Code</h4>
                    <p className="text-xs text-muted-foreground">
                      Scan the QR code with your authenticator app and enter the 6-digit code below to activate 2FA.
                    </p>

                    {liveTotpToken && (
                      <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2 text-xs">
                        <span>
                          Current RFC 6238 Window:{' '}
                          <strong data-testid="live-totp-token" className="font-mono text-sm">
                            {liveTotpToken}
                          </strong>
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setTotpCode(liveTotpToken)}
                        >
                          Fill Code
                        </Button>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="enable-totp-code">6-Digit Authenticator Code</Label>
                      <Input
                        id="enable-totp-code"
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        placeholder="123456"
                        maxLength={8}
                        required
                        className="font-mono tracking-widest"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button type="submit" disabled={busyTotp || totpCode.trim().length < 6}>
                      Activate 2FA
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setTotpSetup(null)}
                      disabled={busyTotp}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              </div>
            )
          ) : (
            <form
              onSubmit={handleDisableTotp}
              className="flex flex-col gap-3 rounded-xl border bg-muted/20 p-4 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="disable-totp-code">
                  Enter current TOTP or Backup Code to disable 2FA
                </Label>
                <Input
                  id="disable-totp-code"
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value)}
                  placeholder="6-digit TOTP or 8-char backup code"
                  required
                  className="max-w-sm font-mono"
                />
              </div>
              <Button
                type="submit"
                variant="destructive"
                disabled={busyTotp || disableCode.trim().length < 6}
              >
                Disable 2FA
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* SECTION 3: Personal Access Tokens (PAT) for Git & CLI */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-lg">
                <GitBranch className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                3. Personal Access Tokens (PAT) for Git & CLI Operations
              </CardTitle>
              <CardDescription>
                Mint scoped bearer tokens (`secops_pat_...`) for headless Gitea `git clone`/`git push` and CI scanner scripts.
              </CardDescription>
            </div>
            <Badge variant="outline" className="font-mono text-xs">
              {activePats.length} Active Token{activePats.length === 1 ? '' : 's'}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {newlyMintedPat && (
            <div
              data-testid="minted-pat-banner"
              className="space-y-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                  New Personal Access Token Minted — Copy Now (Shown Only Once)
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleCopyToken(newlyMintedPat.token)}
                >
                  {copiedPat ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedPat ? 'Copied' : 'Copy Token'}
                </Button>
              </div>
              <code
                data-testid="minted-pat-secret"
                className="block select-all break-all rounded-lg bg-slate-950 p-3 font-mono text-xs text-emerald-300"
              >
                {newlyMintedPat.token}
              </code>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Terminal className="h-3.5 w-3.5 shrink-0" />
                <span className="font-mono truncate">
                  git clone http://{extUser.giteaUsername || 'git'}:{newlyMintedPat.token}
                  @localhost:3002/eng-prod/core-payment-gateway.git
                </span>
              </div>
            </div>
          )}

          {/* Mint PAT Form */}
          <form onSubmit={handleMintPat} className="space-y-4 rounded-xl border bg-muted/20 p-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="pat-name">Token Description / Workstation *</Label>
                <Input
                  id="pat-name"
                  value={patName}
                  onChange={(e) => setPatName(e.target.value)}
                  placeholder="e.g. MacBook Pro GitOps CLI / Semgrep Runner"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pat-days">Expiration Window</Label>
                <select
                  id="pat-days"
                  value={patDays}
                  onChange={(e) => setPatDays(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                >
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                  <option value="180">180 days</option>
                  <option value="365">365 days</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Token Scopes</Label>
              <div className="flex flex-wrap gap-2">
                {AVAILABLE_PAT_SCOPES.map((sc) => {
                  const checked = selectedScopes.includes(sc.code);
                  return (
                    <label
                      key={sc.code}
                      className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                        checked
                          ? 'border-blue-600 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                          : 'border-border bg-background text-muted-foreground'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleScope(sc.code)}
                        className="rounded"
                      />
                      <span>{sc.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                size="sm"
                data-testid="mint-pat-btn"
                disabled={mintingPat || !patName.trim()}
              >
                {mintingPat ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Minting...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Mint Personal Access Token
                  </>
                )}
              </Button>
            </div>
          </form>

          <Separator />

          {/* Existing PATs List */}
          {loadingPats ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading Personal Access Tokens...
            </div>
          ) : pats.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No Personal Access Tokens minted yet. Create one above for Git CLI operations.
            </p>
          ) : (
            <div className="divide-y">
              {pats.map((p) => {
                const isRevoked = Boolean(p.revokedAt);
                return (
                  <div
                    key={p.id}
                    className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{p.name}</span>
                        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                          {p.tokenPrefix}...
                        </code>
                        {isRevoked ? (
                          <Badge variant="destructive">Revoked</Badge>
                        ) : (
                          <Badge variant="success">Active</Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span>Scopes:</span>
                        {p.scopes.map((s) => (
                          <Badge key={s} variant="secondary" className="font-mono text-[10px]">
                            {s}
                          </Badge>
                        ))}
                        <span>• Created {new Date(p.createdAt).toLocaleDateString()}</span>
                        {p.expiresAt && (
                          <span>• Expires {new Date(p.expiresAt).toLocaleDateString()}</span>
                        )}
                      </div>
                    </div>

                    {!isRevoked && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        disabled={revokingPatId === p.id}
                        onClick={() => handleRevokePat(p.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Revoke
                      </Button>
                    )}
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
