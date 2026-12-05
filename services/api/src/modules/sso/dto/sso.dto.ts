import { IsBoolean, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class UpsertSsoConnectionDto {
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  issuerUrl: string;

  @IsString()
  @MaxLength(256)
  clientId: string;

  @IsString()
  @IsOptional()
  @MaxLength(512)
  clientSecret?: string;

  @IsString()
  @IsOptional()
  @MaxLength(255)
  emailDomain?: string;

  @IsBoolean()
  @IsOptional()
  enabled?: boolean;
}
