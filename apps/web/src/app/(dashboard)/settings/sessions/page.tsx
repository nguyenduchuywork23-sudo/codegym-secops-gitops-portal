'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Laptop,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Trash2,
} from 'lucide-react';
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

export default function ActiveSessionsAndSecurityPage() {
  const { user, refreshProfile } = useAuth();
  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  // TOTP state
  const [totpSetup, setTotpSetup] = useState<TotpSetupState | null>(null);
  const [liveTotpToken, setLiveTotpToken] = useState<string>('');
  const [totpCode, setTotpCode] = useState('');
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [disableCode, setDisableCode] = useState('');
  const [busyTotp, setBusyTotp] = useState(false);

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    try {
      const list = await apiFetch<ActiveSessionItem[]>('/auth/sessions');
      setSessions(list);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to load sessions' });
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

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
      await loadSessions();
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
      await loadSessions();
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
        message: 'Two-factor authentication enabled! Save your backup codes now.',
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

  if (!user) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Active Sessions & 2FA Security</h1>
        <p className="text-sm text-muted-foreground">
          Monitor signed-in devices, revoke compromised tokens, and configure TOTP MFA.
        </p>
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

      {/* Active Sessions Card */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-lg">Active Device Sessions</CardTitle>
            <CardDescription>
              Refresh tokens rotate automatically and are SHA-256 hashed in Redis & PostgreSQL.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadSessions} disabled={loadingSessions}>
              <RefreshCw className={`h-4 w-4 ${loadingSessions ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            {sessions.length > 1 && (
              <Button
                variant="destructive"
                size="sm"
                onClick={handleRevokeOthers}
                disabled={revokingId === 'others'}
              >
                Revoke All Others
              </Button>
            )}
          </div>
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
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{s.deviceName}</span>
                        {s.isCurrent && <Badge variant="success">Current Device</Badge>}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        IP: <span className="font-mono">{s.ipAddress}</span> • Last active:{' '}
                        {new Date(s.lastUsedAt).toLocaleString()}
                      </p>
                      {s.userAgent && (
                        <p className="mt-0.5 max-w-lg truncate text-[11px] text-muted-foreground">
                          {s.userAgent}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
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
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* TOTP Two-Factor Authentication Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg">Authenticator App (TOTP 2FA)</CardTitle>
              <CardDescription>
                Strongly recommended for privileged roles (`ADMIN`, `SECURITY_LEAD`).
              </CardDescription>
            </div>
            {user.totpEnabled ? (
              <Badge variant="success" className="gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                Enabled
              </Badge>
            ) : (
              <Badge variant="secondary" className="gap-1">
                <ShieldOff className="h-3.5 w-3.5" />
                Disabled
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {backupCodes && (
            <Alert variant="warning">
              <AlertTitle>Save Your Recovery Backup Codes</AlertTitle>
              <AlertDescription>
                <p className="mb-2 text-xs">
                  Each backup code can be used once on <code>/verify-2fa</code> or to disable 2FA if you lose access to your authenticator device:
                </p>
                <div
                  data-testid="backup-codes-list"
                  className="grid grid-cols-2 gap-2 rounded bg-background/80 p-3 font-mono text-xs sm:grid-cols-4"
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

          {!user.totpEnabled && !totpSetup && (
            <Button data-testid="setup-totp-btn" onClick={handleStartTotpSetup} disabled={busyTotp}>
              <QrCode className="h-4 w-4" />
              Configure Authenticator App
            </Button>
          )}

          {!user.totpEnabled && totpSetup && (
            <div className="space-y-4 rounded-lg border p-4">
              <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={totpSetup.qrCodeDataUrl}
                  alt="TOTP QR Code"
                  className="h-44 w-44 rounded-lg border bg-white p-2"
                />
                <div className="space-y-2.5">
                  <p className="text-sm font-medium">
                    1. Scan QR code in Google Authenticator, 1Password, or Authy
                  </p>
                  <p className="text-xs text-muted-foreground">Manual Base32 setup key:</p>
                  <code
                    data-testid="totp-secret-code"
                    className="block rounded bg-muted px-2.5 py-1.5 font-mono text-xs"
                  >
                    {totpSetup.secret}
                  </code>

                  {liveTotpToken && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <span className="text-xs text-muted-foreground">
                        Current RFC 6238 Code:
                      </span>
                      <code
                        data-testid="live-totp-token"
                        className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-xs font-bold text-primary"
                      >
                        {liveTotpToken}
                      </code>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 px-2 text-xs"
                        onClick={() => setTotpCode(liveTotpToken)}
                      >
                        <KeyRound className="h-3 w-3" />
                        Fill Code
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              <Separator />

              <form onSubmit={handleEnableTotp} className="flex max-w-sm items-end gap-3">
                <div className="flex-1 space-y-1.5">
                  <Label htmlFor="enable-totp-code">2. Enter 6-digit verification code</Label>
                  <Input
                    id="enable-totp-code"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    placeholder="123456"
                    maxLength={6}
                    required
                  />
                </div>
                <Button type="submit" disabled={busyTotp || totpCode.trim().length !== 6}>
                  Activate 2FA
                </Button>
              </form>
            </div>
          )}

          {user.totpEnabled && (
            <form onSubmit={handleDisableTotp} className="flex max-w-md items-end gap-3">
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="disable-totp-code">
                  Enter current TOTP or backup code to disable 2FA
                </Label>
                <Input
                  id="disable-totp-code"
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value)}
                  placeholder="6-digit code or backup code"
                  required
                />
              </div>
              <Button type="submit" variant="destructive" disabled={busyTotp}>
                Disable 2FA
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
