import { IsString, IsNotEmpty, Length } from 'class-validator';

export class MfaConfirmationDto {
  @IsString()
  @IsNotEmpty()
  @Length(6, 16)
  code: string;
}

export class MfaVerifyDto {
  @IsString()
  @IsNotEmpty()
  tempSessionId: string;

  @IsString()
  @IsNotEmpty()
  @Length(6, 16)
  code: string;
}