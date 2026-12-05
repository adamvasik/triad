import {
  BadRequestException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const TURNSTILE_VERIFY_URL =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';

@Injectable()
export class TurnstileService {
  private readonly logger = new Logger(TurnstileService.name);

  constructor(@Optional() private readonly configService?: ConfigService) {}

  isConfigured(): boolean {
    const secret =
      this.configService?.get<string>('TURNSTILE_SECRET_KEY') ||
      process.env.TURNSTILE_SECRET_KEY;
    return Boolean(secret && secret.trim().length > 0);
  }

  async verify(token?: string, remoteIp?: string): Promise<void> {
    const secret =
      this.configService?.get<string>('TURNSTILE_SECRET_KEY') ||
      process.env.TURNSTILE_SECRET_KEY;

    if (!secret || !secret.trim()) {
      return;
    }

    if (!token || typeof token !== 'string' || !token.trim()) {
      throw new BadRequestException('CAPTCHA verification is required.');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const params = new URLSearchParams();
      params.set('secret', secret.trim());
      params.set('response', token.trim());
      if (remoteIp) {
        params.set('remoteip', remoteIp);
      }

      const response = await fetch(TURNSTILE_VERIFY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
        signal: controller.signal,
      });

      if (!response.ok) {
        this.logger.warn(`Turnstile siteverify returned HTTP ${response.status}`);
        throw new BadRequestException('CAPTCHA verification failed.');
      }

      const data = (await response.json()) as {
        success?: boolean;
        'error-codes'?: string[];
      };

      if (!data?.success) {
        this.logger.debug(
          `Turnstile rejected token: ${(data?.['error-codes'] || []).join(', ')}`,
        );
        throw new BadRequestException('CAPTCHA verification failed.');
      }
    } catch (err) {
      if (err instanceof BadRequestException) {
        throw err;
      }
      this.logger.warn(`Turnstile verification request failed: ${String(err)}`);
      throw new BadRequestException('Unable to verify CAPTCHA at this time.');
    } finally {
      clearTimeout(timer);
    }
  }
}
