import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Length } from 'class-validator';

export class VerifyTotpLoginDto {
  @ApiProperty({ description: 'Temporary 2FA challenge token issued by /api/auth/login' })
  @IsString()
  @IsNotEmpty()
  tempToken!: string;

  @ApiProperty({ example: '123456', description: '6-digit TOTP code or 8-char backup code' })
  @IsString()
  @Length(6, 12)
  code!: string;
}

export class EnableTotpDto {
  @ApiProperty({ example: '123456', description: '6-digit TOTP code from authenticator app' })
  @IsString()
  @Length(6, 6)
  code!: string;
}

export class DisableTotpDto {
  @ApiProperty({ example: '123456', description: '6-digit TOTP code or backup code' })
  @IsString()
  @Length(6, 12)
  code!: string;
}
