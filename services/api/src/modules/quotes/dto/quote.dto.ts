import {
  IsString,
  IsOptional,
  IsObject,
  IsNotEmpty,
  IsEnum,
  IsEmail,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { QuoteStatus } from '@prisma/client';

export class CustomerInfoDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEmail()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  company?: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

export class CreatePublicQuoteDto {
  @IsString()
  @IsOptional()
  configId?: string;

  @IsObject()
  @IsNotEmpty()
  fields: Record<string, any>;

  @ValidateNested()
  @Type(() => CustomerInfoDto)
  @IsNotEmpty()
  customerInfo: CustomerInfoDto;

  @IsString()
  @IsOptional()
  captchaToken?: string;
}

export class UpdateQuoteStatusDto {
  @IsEnum(QuoteStatus)
  status: QuoteStatus;
}
