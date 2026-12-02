'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Github,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Mail,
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
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/context/auth-context';
import { apiFetch } from '@/lib/api-client';

const SIX_DEPT_DEMO_ACCOUNTS = [
  { dept: 'EXEC-GRC', label: 'Exec Admin', email: 'admin@secops.local' },
  { dept: 'EXEC-GRC', label: 'GRC Auditor', email: 'auditor@secops.local' },
  { dept: 'ENG-PROD', label: 'Eng Lead', email: 'englead@secops.local' },
  { dept: 'ENG-PROD', label: 'Developer', email: 'developer@secops.local' },
  { dept: 'CYBER-SEC', label: 'Sec Lead', email: 'seclead@secops.local' },
  { dept: 'CYBER-SEC', label: 'Pentester', email: 'pentester@secops.local' },
  { dept: 'INFRA-SRE', label: 'Infra SRE', email: 'infra@secops.local' },
  { dept: 'QA-REL', label: 'QA Lead', email: 'qa@secops.local' },
  { dept: 'PEOPLE-OPS', label: 'People HR', email: 'hr@secops.local' },
];

function EnterpriseLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, isAuthenticated, login, acceptOAuthAccessToken, refreshProfile } = useAuth();

  const [email, setEmail] = useState('admin@secops.local');
  const [password, setPassword] = useState('Password123!');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const extUser = user as ExtendedUserProfile | null;
  const activeWorkspace = resolveDefaultWorkspace(extUser);

  useEffect(() => {
    const oauthToken = searchParams.get('accessToken');
    if (!oauthToken) return;

    acceptOAuthAccessToken(oauthToken)
      .then(async () => {
        const profile = await apiFetch<ExtendedUserProfile>('/auth/me').catch(() => null);
        const nextHref =
          searchParams.get('next') || resolveDefaultWorkspace(profile).defaultHref;
        router.replace(nextHref);
      })
      .catch((err) => setError(err?.message || 'OAuth2 SSO callback failed'));
  }, [searchParams, acceptOAuthAccessToken, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await login(email, password);
      if (res.requiresTwoFactor && res.tempToken) {
        router.push(`/auth/2fa?tempToken=${encodeURIComponent(res.tempToken)}`);
        return;
      }

      await refreshProfile();
      const profile = await apiFetch<ExtendedUserProfile>('/auth/me').catch(() => null);
      const targetHref =
        searchParams.get('next') || resolveDefaultWorkspace(profile).defaultHref;
      router.replace(targetHref);
    } catch (err: any) {
      setError(err?.message || 'Invalid corporate credentials');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="border-slate-800 bg-slate-900/95 text-slate-100 shadow-2xl">
      <CardHeader className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-xl text-white">Enterprise SSO & Local Sign-In</CardTitle>
          <Badge
            variant="outline"
            className="border-blue-500/40 bg-blue-500/10 font-mono text-[10px] text-blue-300"
          >
            OAuth2 + JWT + 2FA
          </Badge>
        </div>
        <CardDescription className="text-slate-400">
          Authenticate into your assigned Corporate Department Workspace & Gitea Organization.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {isAuthenticated && extUser && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="truncate">
                Signed in as <strong>{extUser.fullName}</strong> ({activeWorkspace.code})
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              asChild
              className="h-7 shrink-0 border-emerald-500/40 bg-slate-950 px-2.5 text-xs text-emerald-300 hover:bg-emerald-500/20"
            >
              <Link href={activeWorkspace.defaultHref}>
                Open {activeWorkspace.code}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        )}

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
            <div className="flex items-center justify-between">
              <Label htmlFor="password" className="text-slate-200">
                Password
              </Label>
              <Link
                href="/auth/2fa"
                className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:underline"
              >
                <ShieldCheck className="h-3 w-3" />
                TOTP 2FA Verification
              </Link>
            </div>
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

          <Button
            type="submit"
            className="w-full bg-blue-600 text-white hover:bg-blue-500"
            disabled={submitting}
          >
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
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-slate-900 px-2 text-[11px] uppercase tracking-wider text-slate-500">
            Federated OAuth2 SSO
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            className="border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800 hover:text-white"
            asChild
          >
            <a href="/api/auth/google" data-testid="oauth-google-btn">
              <Globe className="h-4 w-4 text-sky-400" />
              Google OAuth2
            </a>
          </Button>
          <Button
            type="button"
            variant="outline"
            className="border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800 hover:text-white"
            asChild
          >
            <a href="/api/auth/github" data-testid="oauth-github-btn">
              <Github className="h-4 w-4" />
              GitHub OAuth2
            </a>
          </Button>
        </div>
      </CardContent>

      <CardFooter className="flex flex-col items-start gap-2.5 border-t border-slate-800 pt-4">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          6-Department Seeded Demo Accounts (Password: Password123!)
        </p>
        <div className="grid w-full grid-cols-2 gap-1.5 sm:grid-cols-3">
          {SIX_DEPT_DEMO_ACCOUNTS.map((acct) => {
            const selected = email.toLowerCase() === acct.email.toLowerCase();
            return (
              <button
                key={acct.email}
                type="button"
                data-testid={`demo-pill-${acct.email}`}
                onClick={() => {
                  setEmail(acct.email);
                  setPassword('Password123!');
                  setError(null);
                }}
                className={`flex flex-col items-start rounded-md border px-2.5 py-1.5 text-left transition ${
                  selected
                    ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                <span className="font-mono text-[9px] font-bold uppercase text-slate-400">
                  {acct.dept}
                </span>
                <span className="truncate text-xs font-medium">{acct.label}</span>
              </button>
            );
          })}
        </div>
      </CardFooter>
    </Card>
  );
}

export default function GlobalAuthLoginPage() {
  return (
    <Suspense fallback={<div className="text-center text-sm text-slate-400">Loading SSO...</div>}>
      <EnterpriseLoginContent />
    </Suspense>
  );
}
