'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowLeft, Loader2, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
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

function Verify2FAContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tempToken = searchParams.get('tempToken') || '';
  const { verifyTwoFactor } = useAuth();

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tempToken) {
      setError('Missing 2FA session challenge token. Please sign in again.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await verifyTwoFactor(tempToken, code.trim());
      router.replace('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Invalid verification code');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="border-slate-800 bg-slate-900/90 text-slate-100 shadow-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl text-white">
          <ShieldCheck className="h-5 w-5 text-blue-400" />
          Two-Factor Authentication
        </CardTitle>
        <CardDescription className="text-slate-400">
          Enter the 6-digit TOTP code from your authenticator app or an 8-character recovery backup code.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <Alert variant="destructive" className="border-red-500/40 bg-red-500/10 text-red-200">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="totp-code" className="text-slate-200">
              Authenticator / Recovery Code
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
              className="border-slate-700 bg-slate-950 text-center font-mono text-lg tracking-widest text-white"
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
                Verifying...
              </>
            ) : (
              'Verify & Continue'
            )}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="border-t border-slate-800 pt-4">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign In
        </Link>
      </CardFooter>
    </Card>
  );
}

export default function VerifyTwoFactorPage() {
  return (
    <Suspense fallback={<div className="text-center text-sm text-slate-400">Loading...</div>}>
      <Verify2FAContent />
    </Suspense>
  );
}
