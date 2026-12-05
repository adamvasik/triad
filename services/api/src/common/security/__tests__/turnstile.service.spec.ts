import { BadRequestException } from '@nestjs/common';
import { TurnstileService } from '../turnstile.service';

describe('TurnstileService', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('is a no-op when TURNSTILE_SECRET_KEY is not configured', async () => {
    const configService: any = { get: jest.fn(() => undefined) };
    const service = new TurnstileService(configService);
    await expect(service.verify(undefined, '127.0.0.1')).resolves.toBeUndefined();
  });

  it('throws BadRequestException when configured and captchaToken is missing', async () => {
    const configService: any = { get: jest.fn(() => 'turnstile-secret') };
    const service = new TurnstileService(configService);
    await expect(service.verify('', '127.0.0.1')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('verifies valid tokens and rejects failed siteverify responses', async () => {
    const configService: any = { get: jest.fn(() => 'turnstile-secret') };
    const service = new TurnstileService(configService);

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true }),
    }) as any;
    await expect(service.verify('good-token', '1.2.3.4')).resolves.toBeUndefined();

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: false, 'error-codes': ['invalid-input-response'] }),
    }) as any;
    await expect(service.verify('bad-token', '1.2.3.4')).rejects.toThrow(
      BadRequestException,
    );
  });
});
