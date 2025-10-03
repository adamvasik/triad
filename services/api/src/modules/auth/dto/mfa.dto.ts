import { IsString, IsNotEmpty, Length } from 'class-validator';

export class MfaConfirmationDto {
  @IsString()
  @IsNotEmpty()
  @Length(6, 6)
  code: string;
}

export class MfaVerifyDto {
  @IsString()
  @IsNotEmpty()
  tempSessionId: string;

  @IsString()
  @IsNotEmpty()
  @Length(6, 6)
  code: string;
}