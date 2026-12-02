'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  ExtendedUserProfile,
  resolveDefaultWorkspace,
} from '@/components/layout/workspace-config';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';

function EnterpriseTwoFactorContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tempToken = searchParams.get('tempToken') || '';
  const { user, isAuthenticated, verifyTwoFactor, refreshProfile } = useAuth();

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const extUser = user as ExtendedUserProfile | null;
  const activeWorkspace = resolveDefaultWorkspace(extUser);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempToken) {
      setError(
        'No active 2FA challenge token present in URL. Sign in via /auth/login with a 2FA-enabled account first.',
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await verifyTwoFactor(tempToken, code.trim());
      await refreshProfile();
      const profile = await apiFetch<ExtendedUserProfile>('/auth/me').catch(() => null);
      router.replace(resolveDefaultWorkspace(profile).defaultHref);
    } catch (err: any) {
      setError(err?.message || 'Invalid RFC 6238 TOTP or backup recovery code');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="border-slate-800 bg-slate-900/95 text-slate-100 shadow-2xl">
      <CardHeader className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-xl text-white">
            <ShieldCheck className="h-5 w-5 text-blue-400" />
            Two-Factor Authentication (TOTP)
          </CardTitle>
          <Badge
            variant="outline"
            className="border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-300"
          >
            RFC 6238
          </Badge>
        </div>
        <CardDescription className="text-slate-400">
          Enter the 6-digit time-based code from your authenticator app or an 8-character single-use backup code.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {!tempToken && isAuthenticated && extUser && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3.5 py-2.5 text-xs text-blue-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-400" />
              <span>
                Session active for <strong>{extUser.email}</strong>. Configure TOTP enrollment in{' '}
                <Link href="/settings/security" className="underline font-semibold">
                  Security Settings
                </Link>
                .
              </span>
            </div>
          </div>
        )}

        {error && (
          <Alert variant="destructive" className="border-red-500/40 bg-red-500/10 text-red-200">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="totp-code" className="text-slate-200">
              6-Digit TOTP or Recovery Code
            </Label>
            <Input
              id="totp-code"
              type="text"
              autoComplete="one-time-code"
              required
              maxLength={12}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              className="border-slate-700 bg-slate-950 text-center font-mono text-lg tracking-widest text-white placeholder:text-slate-600"
            />
          </div>

          <Button
            type="submit"
            disabled={submitting || code.trim().length < 6}
            className="w-full bg-blue-600 text-white hover:bg-blue-500"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Verifying Challenge...
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                Verify & Continue
              </>
            )}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="flex items-center justify-between border-t border-slate-800 pt-4">
        <Link
          href="/auth/login"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Enterprise Sign In
        </Link>

        {isAuthenticated && (
          <Link
            href={activeWorkspace.defaultHref}
            className="text-xs font-medium text-blue-400 hover:underline"
          >
            Return to {activeWorkspace.code} →
          </Link>
        )}
      </CardFooter>
    </Card>
  );
}

export default function GlobalAuthTwoFactorPage() {
  return (
    <Suspense fallback={<div className="text-center text-sm text-slate-400">Loading 2FA...</div>}>
      <EnterpriseTwoFactorContent />
    </Suspense>
  );
}
