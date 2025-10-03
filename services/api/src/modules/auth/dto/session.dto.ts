export class SessionDto {
  id: string;
  ip: string | null;
  userAgent: string | null;
  isValid: boolean;
  createdAt: Date;
  lastSeenAt: Date;
}