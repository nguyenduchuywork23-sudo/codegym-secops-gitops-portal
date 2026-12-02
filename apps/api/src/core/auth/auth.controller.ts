import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuditAction, AuditEntity } from '../common/decorators/audit-entity.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { AuthenticatedUser } from '../common/types/authenticated-user.interface';
import { AuthService, OAuthProfileInput } from './auth.service';
import {
  CreatePersonalAccessTokenDto,
  LoginDto,
  RefreshTokenBodyDto,
  RegisterUserDto,
} from './dto/login.dto';
import { DisableTotpDto, EnableTotpDto, VerifyTotpLoginDto } from './dto/totp.dto';
import { GithubOAuthGuard, GoogleOAuthGuard } from './guards/oauth.guards';
import { SessionService } from './session.service';
import { TotpService } from './totp.service';

export const REFRESH_COOKIE_NAME = 'secops_refresh_token';

@ApiTags('Core Auth & Sessions')
@Controller('auth')
@AuditEntity('AUTH')
export class AuthController {
  private readonly cookieSecure: boolean;
  private readonly refreshDays: number;
  private readonly frontendUrl: string;

  constructor(
    private readonly authService: AuthService,
    private readonly sessionService: SessionService,
    private readonly totpService: TotpService,
    configService: ConfigService,
  ) {
    this.cookieSecure = configService.get<string>('COOKIE_SECURE', 'false') === 'true';
    this.refreshDays = Number(configService.get<string>('JWT_REFRESH_EXPIRES_DAYS', '7'));
    this.frontendUrl = configService.get<string>('FRONTEND_URL', 'http://localhost:3000');
  }

  private extractClientMeta(req: Request) {
    const forwarded = req.headers['x-forwarded-for'];
    const ipAddress =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]?.trim()) ||
      req.ip ||
      req.socket?.remoteAddress;
    const userAgent = req.headers['user-agent'];
    return { ipAddress, userAgent };
  }

  private setRefreshCookie(res: Response, refreshToken: string): void {
    res.cookie(REFRESH_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      secure: this.cookieSecure,
      sameSite: 'lax',
      path: '/',
      maxAge: this.refreshDays * 24 * 60 * 60 * 1000,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: this.cookieSecure,
      sameSite: 'lax',
      path: '/',
    });
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @AuditAction('AUTH_LOGIN')
  @ApiOperation({
    summary: 'Authenticate via email/password (issues JWT + HttpOnly refresh cookie or 2FA challenge)',
  })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.login(dto, this.extractClientMeta(req));
    if (result.requiresTwoFactor) {
      return result;
    }

    this.setRefreshCookie(res, result.refreshToken);
    return {
      requiresTwoFactor: false,
      accessToken: result.accessToken,
      sessionId: result.sessionId,
      expiresAt: result.expiresAt,
      user: result.user,
    };
  }

  @Public()
  @Post('2fa/verify')
  @HttpCode(HttpStatus.OK)
  @AuditAction('AUTH_2FA_VERIFY')
  @ApiOperation({
    summary: 'Verify TOTP or backup code against tempToken to complete 2FA login',
  })
  async verifyTwoFactor(
    @Body() dto: VerifyTotpLoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.verifyTwoFactorChallenge(
      dto.tempToken,
      dto.code,
      this.extractClientMeta(req),
    );
    this.setRefreshCookie(res, result.refreshToken);
    return {
      requiresTwoFactor: false,
      accessToken: result.accessToken,
      sessionId: result.sessionId,
      expiresAt: result.expiresAt,
      user: result.user,
    };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @AuditAction('AUTH_REFRESH_ROTATE')
  @ApiOperation({
    summary: 'Rotate refresh token from HttpOnly cookie and issue a fresh 15m JWT access token',
  })
  async refresh(
    @Body() body: RefreshTokenBodyDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const incomingToken = req.cookies?.[REFRESH_COOKIE_NAME] || body?.refreshToken;
    if (!incomingToken) {
      throw new UnauthorizedException('Refresh token cookie is missing');
    }

    try {
      const rotated = await this.authService.refresh(
        incomingToken,
        this.extractClientMeta(req),
      );
      this.setRefreshCookie(res, rotated.refreshToken);
      return {
        accessToken: rotated.accessToken,
        expiresAt: rotated.expiresAt,
        user: rotated.user,
      };
    } catch (err) {
      this.clearRefreshCookie(res);
      throw err;
    }
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @AuditAction('AUTH_LOGOUT')
  @ApiOperation({ summary: 'Revoke current session and clear HttpOnly refresh cookie' })
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (user.sessionId) {
      await this.sessionService
        .revokeSession(user.sessionId, user.id, 'LOGOUT')
        .catch(() => undefined);
    }
    this.clearRefreshCookie(res);
    return { loggedOut: true };
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile, roles, permissions, and 2FA state' })
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getCurrentProfile(user);
  }

  @ApiBearerAuth()
  @Post('users')
  @RequirePermissions('iam:write')
  @AuditEntity('USER')
  @ApiOperation({ summary: 'Create a new internal user account (admin/HR capability)' })
  registerInternalUser(@Body() dto: RegisterUserDto) {
    return this.authService.registerUser(dto);
  }

  // --------------------------------------------------------------------------
  // Session Management (Active Devices & IP Revocation)
  // --------------------------------------------------------------------------

  @ApiBearerAuth()
  @Get('sessions')
  @ApiOperation({ summary: 'List active sessions (devices/IPs) for the current user' })
  listSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.sessionService.listUserSessions(user.id, user.sessionId);
  }

  @ApiBearerAuth()
  @Delete('sessions/:sessionId')
  @AuditEntity('SESSION')
  @AuditAction('SESSION_REVOKE')
  @ApiOperation({ summary: 'Revoke a specific session by ID' })
  async revokeSession(
    @Param('sessionId') sessionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.sessionService.revokeSession(sessionId, user.id);
    if (sessionId === user.sessionId) {
      this.clearRefreshCookie(res);
    }
    return result;
  }

  @ApiBearerAuth()
  @Post('sessions/revoke-others')
  @HttpCode(HttpStatus.OK)
  @AuditEntity('SESSION')
  @AuditAction('SESSION_REVOKE_OTHERS')
  @ApiOperation({ summary: 'Revoke all active sessions except the current device' })
  revokeOtherSessions(@CurrentUser() user: AuthenticatedUser) {
    return this.sessionService.revokeOtherSessions(user.id, user.sessionId);
  }

  // --------------------------------------------------------------------------
  // Personal Access Tokens (PAT) for Git & CLI Operations
  // --------------------------------------------------------------------------

  @ApiBearerAuth()
  @Get('pats')
  @ApiOperation({ summary: 'List Personal Access Tokens (PAT) for Git operations' })
  listPats(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.listPersonalAccessTokens(user.id);
  }

  @ApiBearerAuth()
  @Post('pats')
  @AuditEntity('PERSONAL_ACCESS_TOKEN')
  @AuditAction('PAT_CREATE')
  @ApiOperation({ summary: 'Mint a new Personal Access Token (PAT) for Git operations' })
  createPat(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePersonalAccessTokenDto,
  ) {
    return this.authService.createPersonalAccessToken(user.id, dto);
  }

  @ApiBearerAuth()
  @Delete('pats/:patId')
  @AuditEntity('PERSONAL_ACCESS_TOKEN')
  @AuditAction('PAT_REVOKE')
  @ApiOperation({ summary: 'Revoke a Personal Access Token (PAT)' })
  revokePat(@Param('patId') patId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.authService.revokePersonalAccessToken(user.id, patId);
  }

  // --------------------------------------------------------------------------
  // TOTP 2FA Management
  // --------------------------------------------------------------------------

  @ApiBearerAuth()
  @Post('2fa/setup')
  @HttpCode(HttpStatus.OK)
  @AuditAction('AUTH_2FA_SETUP')
  @ApiOperation({ summary: 'Generate TOTP secret and QR code URI for authenticator enrollment' })
  setupTotp(@CurrentUser() user: AuthenticatedUser) {
    return this.totpService.generateSetup(user.id, user.email);
  }

  @ApiBearerAuth()
  @Post('2fa/enable')
  @HttpCode(HttpStatus.OK)
  @AuditAction('AUTH_2FA_ENABLE')
  @ApiOperation({ summary: 'Verify TOTP code to activate 2FA and receive recovery backup codes' })
  enableTotp(@CurrentUser() user: AuthenticatedUser, @Body() dto: EnableTotpDto) {
    return this.totpService.enableTotp(user.id, dto.code);
  }

  @ApiBearerAuth()
  @Post('2fa/disable')
  @HttpCode(HttpStatus.OK)
  @AuditAction('AUTH_2FA_DISABLE')
  @ApiOperation({ summary: 'Verify TOTP/backup code and disable 2FA for the current account' })
  disableTotp(@CurrentUser() user: AuthenticatedUser, @Body() dto: DisableTotpDto) {
    return this.totpService.disableTotp(user.id, dto.code);
  }

  // --------------------------------------------------------------------------
  // OAuth2 Flows (Google & GitHub)
  // --------------------------------------------------------------------------

  @Public()
  @Get('google')
  @UseGuards(GoogleOAuthGuard)
  @ApiOperation({ summary: 'Initiate Google OAuth2 sign-in flow' })
  googleAuth() {
    // Guard initiates redirect
  }

  @Public()
  @Get('google/callback')
  @UseGuards(GoogleOAuthGuard)
  @ApiOperation({ summary: 'Google OAuth2 callback handler' })
  async googleAuthCallback(@Req() req: Request, @Res() res: Response) {
    return this.finishOAuthCallback(req, res);
  }

  @Public()
  @Get('github')
  @UseGuards(GithubOAuthGuard)
  @ApiOperation({ summary: 'Initiate GitHub OAuth2 sign-in flow' })
  githubAuth() {
    // Guard initiates redirect
  }

  @Public()
  @Get('github/callback')
  @UseGuards(GithubOAuthGuard)
  @ApiOperation({ summary: 'GitHub OAuth2 callback handler' })
  async githubAuthCallback(@Req() req: Request, @Res() res: Response) {
    return this.finishOAuthCallback(req, res);
  }

  private async finishOAuthCallback(req: Request, res: Response) {
    const profile = req.user as unknown as OAuthProfileInput;
    const result = await this.authService.handleOAuthLogin(
      profile,
      this.extractClientMeta(req),
    );

    if (result.requiresTwoFactor) {
      return res.redirect(
        `${this.frontendUrl}/verify-2fa?tempToken=${encodeURIComponent(result.tempToken)}`,
      );
    }

    this.setRefreshCookie(res, result.refreshToken);
    return res.redirect(
      `${this.frontendUrl}/login?oauth=success&accessToken=${encodeURIComponent(result.accessToken)}`,
    );
  }
}
