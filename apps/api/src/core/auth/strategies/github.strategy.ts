import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Profile, Strategy } from 'passport-github2';
import { OAuthProfileInput } from '../auth.service';

@Injectable()
export class GithubStrategy extends PassportStrategy(Strategy, 'github') {
  constructor(configService: ConfigService) {
    super({
      clientID: configService.get<string>('GITHUB_CLIENT_ID', 'mock-github-client-id'),
      clientSecret: configService.get<string>('GITHUB_CLIENT_SECRET', 'mock-github-client-secret'),
      callbackURL: configService.get<string>(
        'GITHUB_CALLBACK_URL',
        'http://localhost:4000/api/auth/github/callback',
      ),
      scope: ['user:email'],
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: (err: any, user?: any) => void,
  ): void {
    const email =
      profile.emails?.[0]?.value ?? `${profile.username || profile.id}@github-oauth.local`;
    const oauthUser: OAuthProfileInput = {
      provider: 'github',
      providerId: String(profile.id),
      email,
      fullName: profile.displayName || profile.username || email.split('@')[0],
      avatarUrl: profile.photos?.[0]?.value,
    };
    done(null, oauthUser);
  }
}
