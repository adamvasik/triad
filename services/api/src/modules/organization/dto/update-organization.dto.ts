import { IsString, IsOptional, IsUrl, ValidateIf } from 'class-validator';

export class UpdateOrganizationDto {
  @IsString()
  @IsOptional()
  name?: string;

  @ValidateIf((_, v) => v !== undefined && v !== null && v !== '')
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @IsOptional()
  webhookUrl?: string | null;
}
