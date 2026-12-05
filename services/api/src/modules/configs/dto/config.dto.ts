import { IsString, IsNotEmpty, IsOptional, IsObject, MaxLength, IsInt, Min } from 'class-validator';

export class CreateTemplateConfigDto {
  @IsString()
  @IsOptional()
  @MaxLength(120)
  name?: string;
}

export class CreateConfigDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsOptional()
  slug?: string;

  @IsObject()
  @IsNotEmpty()
  jsonConfig: Record<string, any>;
}

export class UpdateConfigDto {
  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  slug?: string;

  @IsObject()
  @IsOptional()
  jsonConfig?: Record<string, any>;
}

export class RollbackConfigDto {
  @IsInt()
  @Min(1)
  version: number;
}
