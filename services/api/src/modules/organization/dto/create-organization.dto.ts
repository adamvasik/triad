import { IsString, IsNotEmpty, IsOptional, IsEnum } from 'class-validator';
import { PlanType, OrganizationStatus } from '@prisma/client';

export class CreateOrganizationDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEnum(PlanType)
  @IsOptional()
  plan?: PlanType;

  @IsEnum(OrganizationStatus)
  @IsOptional()
  status?: OrganizationStatus;

  @IsString()
  @IsOptional()
  stripeCustomerId?: string;
}