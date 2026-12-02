import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import * as OTPAuth from 'otpauth';
import * as QRCode from 'qrcode';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class TotpService {
  private readonly issuer = 'SEC-OPS Portal';

  constructor(private readonly prisma: PrismaService) {}

  async generateSetup(userId: string, email: string) {
    const secret = new OTPAuth.Secret({ size: 20 });
    const totp = new OTPAuth.TOTP({
      issuer: this.issuer,
      label: email,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret,
    });

    const otpauthUrl = totp.toString();
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        totpSecret: secret.base32,
        totpEnabled: false,
      },
    });

    return {
      secret: secret.base32,
      otpauthUrl,
      qrCodeDataUrl,
    };
  }

  verifyCodeWithSecret(base32Secret: string, code: string): boolean {
    const cleanCode = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      return false;
    }

    const totp = new OTPAuth.TOTP({
      issuer: this.issuer,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(base32Secret),
    });

    const delta = totp.validate({ token: cleanCode, window: 1 });
    return delta !== null;
  }

  generateCurrentToken(base32Secret: string): string {
    const totp = new OTPAuth.TOTP({
      issuer: this.issuer,
      algorithm: 'SHA1',
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(base32Secret),
    });
    return totp.generate();
  }

  async enableTotp(userId: string, code: string): Promise<{ enabled: boolean; backupCodes: string[] }> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });

    if (!user || !user.totpSecret) {
      throw new BadRequestException('TOTP setup has not been initialized for this account');
    }

    if (!this.verifyCodeWithSecret(user.totpSecret, code)) {
      throw new UnauthorizedException('Invalid TOTP verification code');
    }

    const rawBackupCodes = Array.from({ length: 8 }, () =>
      randomBytes(4).toString('hex').toUpperCase(),
    );
    const hashedBackupCodes = await Promise.all(
      rawBackupCodes.map((bc) => bcrypt.hash(bc, 10)),
    );

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        totpEnabled: true,
        totpBackupCodes: hashedBackupCodes,
      },
    });

    return {
      enabled: true,
      backupCodes: rawBackupCodes,
    };
  }

  async verifyUserTotpOrBackup(userId: string, code: string): Promise<boolean> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });

    if (!user || !user.totpEnabled || !user.totpSecret) {
      throw new BadRequestException('Two-factor authentication is not enabled for this user');
    }

    const trimmed = code.trim();
    if (this.verifyCodeWithSecret(user.totpSecret, trimmed)) {
      return true;
    }

    const storedHashes = Array.isArray(user.totpBackupCodes)
      ? (user.totpBackupCodes as string[])
      : [];

    for (let idx = 0; idx < storedHashes.length; idx++) {
      const matched = await bcrypt.compare(trimmed.toUpperCase(), storedHashes[idx]);
      if (matched) {
        const remaining = storedHashes.filter((_, i) => i !== idx);
        await this.prisma.user.update({
          where: { id: userId },
          data: { totpBackupCodes: remaining },
        });
        return true;
      }
    }

    return false;
  }

  async disableTotp(userId: string, code: string): Promise<{ enabled: boolean }> {
    const valid = await this.verifyUserTotpOrBackup(userId, code);
    if (!valid) {
      throw new UnauthorizedException('Invalid TOTP or backup code');
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        totpEnabled: false,
        totpSecret: null,
        totpBackupCodes: [],
      },
    });

    return { enabled: false };
  }
}
