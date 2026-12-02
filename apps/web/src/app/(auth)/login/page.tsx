'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, Github, KeyRound, Loader2, Lock, Mail } from 'lucide-react';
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
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/context/auth-context';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@secops.local' },
  { label: 'HR', email: 'hr@secops.local' },
  { label: 'Sec Lead', email: 'seclead@secops.local' },
  { label: 'Pentester', email: 'pentester@secops.local' },
  { label: 'Developer', email: 'developer@secops.local' },
];

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, acceptOAuthAccessToken, isAuthenticated } = useAuth();

  const [email, setEmail] = useState('admin@secops.local');
  const [password, setPassword] = useState('Password123!');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const oauthToken = searchParams.get('accessToken');
    if (oauthToken) {
      acceptOAuthAccessToken(oauthToken)
        .then(() => router.replace('/dashboard'))
        .catch((err) => setError(err.message || 'OAuth authentication failed'));
      return;
    }
    if (isAuthenticated) {
      router.replace('/dashboard');
    }
  }, [searchParams, acceptOAuthAccessToken, isAuthenticated, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await login(email, password);
      if (res.requiresTwoFactor && res.tempToken) {
        router.push(`/verify-2fa?tempToken=${encodeURIComponent(res.tempToken)}`);
        return;
      }
      router.replace('/dashboard');
    } catch (err: any) {
      setError(err?.message || 'Invalid credentials');
    } finally {
      setSubmitting(false);
    }
  };

  const apiOAuthBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

  return (
    <Card className="border-slate-800 bg-slate-900/90 text-slate-100 shadow-2xl">
      <CardHeader className="space-y-1">
        <CardTitle className="text-xl text-white">Sign in to your account</CardTitle>
        <CardDescription className="text-slate-400">
          Authenticate with corporate credentials or federated SSO
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <Alert variant="destructive" className="border-red-500/40 bg-red-500/10 text-red-200">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email" className="text-slate-200">
              Corporate Email
            </Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@secops.local"
                className="border-slate-700 bg-slate-950 pl-9 text-white placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="password" className="text-slate-200">
              Password
            </Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <Input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="border-slate-700 bg-slate-950 pl-9 text-white"
              />
            </div>
          </div>

          <Button type="submit" className="w-full bg-blue-600 text-white hover:bg-blue-500" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Authenticating...
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                Sign In
              </>
            )}
          </Button>
        </form>

        <div className="relative py-1">
          <Separator className="bg-slate-800" />
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-slate-900 px-2 text-xs text-slate-500">
            OR CONTINUE WITH OAUTH2
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            className="border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800 hover:text-white"
            asChild
          >
            <a href={`${apiOAuthBase}/auth/google`}>Google SSO</a>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800 hover:text-white"
            asChild
          >
            <a href={`${apiOAuthBase}/auth/github`}>
              <Github className="h-4 w-4" />
              GitHub SSO
            </a>
          </Button>
        </div>
      </CardContent>

      <CardFooter className="flex flex-col items-start gap-2 border-t border-slate-800 pt-4">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
          Seeded Role Accounts (Password: Password123!)
        </p>
        <div className="flex flex-wrap gap-1.5">
          {DEMO_ACCOUNTS.map((acct) => (
            <button
              key={acct.email}
              type="button"
              onClick={() => {
                setEmail(acct.email);
                setPassword('Password123!');
                setError(null);
              }}
              className="rounded border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-300 transition hover:border-blue-500 hover:text-blue-300"
            >
              {acct.label}
            </button>
          ))}
        </div>
      </CardFooter>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="text-center text-sm text-slate-400">Loading...</div>}>
      <LoginFormContent />
    </Suspense>
  );
}
