import { IsInt, IsNotEmpty, IsString, Max, MaxLength, Min } from 'class-validator';

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export class CreatePresignedUploadDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName: string;

  @IsInt()
  @Min(1)
  @Max(MAX_UPLOAD_BYTES)
  sizeBytes: number;
}

export class ConfirmPresignedUploadDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  assetId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName: string;
}
