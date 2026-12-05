import { IsString, IsNotEmpty, IsOptional, IsBoolean, Matches } from 'class-validator';

export class CreateDomainDto {
  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$|^([a-zA-Z0-9-]+\.)?localhost$/, {
    message: 'Invalid hostname format.',
  })
  hostname: string;

  @IsString()
  @IsNotEmpty()
  configId: string;
}

export class VerifyDomainDto {
  @IsBoolean()
  @IsOptional()
  devBypass?: boolean;
}
