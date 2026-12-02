import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Request, Response } from 'express';

@Injectable()
export class GoogleOAuthGuard extends AuthGuard('google') {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (process.env.OAUTH_DEV_MODE === 'true') {
      const http = context.switchToHttp();
      const req = http.getRequest<Request>();
      const res = http.getResponse<Response>();
      const path = (req.originalUrl || req.url || '').split('?')[0];

      // If no real external Google code is present, run deterministic offline SSO flow
      if (!path.endsWith('/callback')) {
        const emailParam =
          typeof req.query?.email === 'string' && req.query.email.trim()
            ? `&email=${encodeURIComponent(req.query.email.trim())}`
            : '';
        res.redirect(`/api/auth/google/callback?dev_oauth=1${emailParam}`);
        return false;
      }

      if (!req.query?.code) {
        const email =
          typeof req.query?.email === 'string' && req.query.email.trim()
            ? req.query.email.trim().toLowerCase()
            : 'developer@secops.local';
        (req as any).user = {
          provider: 'google',
          providerId: `google-dev-${email}`,
          email,
          fullName: 'Devon Lin (Google SSO)',
          avatarUrl: null,
        };
        return true;
      }
    }

    return (await super.canActivate(context)) as boolean;
  }
}

@Injectable()
export class GithubOAuthGuard extends AuthGuard('github') {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (process.env.OAUTH_DEV_MODE === 'true') {
      const http = context.switchToHttp();
      const req = http.getRequest<Request>();
      const res = http.getResponse<Response>();
      const path = (req.originalUrl || req.url || '').split('?')[0];

      if (!path.endsWith('/callback')) {
        const emailParam =
          typeof req.query?.email === 'string' && req.query.email.trim()
            ? `&email=${encodeURIComponent(req.query.email.trim())}`
            : '';
        res.redirect(`/api/auth/github/callback?dev_oauth=1${emailParam}`);
        return false;
      }

      if (!req.query?.code) {
        const email =
          typeof req.query?.email === 'string' && req.query.email.trim()
            ? req.query.email.trim().toLowerCase()
            : 'developer@secops.local';
        (req as any).user = {
          provider: 'github',
          providerId: `github-dev-${email}`,
          email,
          fullName: 'Devon Lin (GitHub SSO)',
          avatarUrl: null,
        };
        return true;
      }
    }

    return (await super.canActivate(context)) as boolean;
  }
}
