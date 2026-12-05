import { MailService } from '../mail.service';

describe('MailService', () => {
  const buildConfig = (overrides: Record<string, string | undefined> = {}): any => ({
    get: jest.fn((key: string, def?: string) =>
      Object.prototype.hasOwnProperty.call(overrides, key) ? overrides[key] : def,
    ),
  });

  it('delivers verification, password reset, invite, and quote emails via dev JSON transport', async () => {
    const service = new MailService(buildConfig({ ADMIN_UI_HOST: 'https://studio.example.com' }));

    await expect(service.sendEmailVerification('user@example.com', 'tok123')).resolves.toBe(true);
    await expect(service.sendPasswordReset('user@example.com', 'reset456')).resolves.toBe(true);
    await expect(
      service.sendOrganizationInvite('new@example.com', 'Acme', 'owner@acme.com', 'inv789', 'MEMBER'),
    ).resolves.toBe(true);
    await expect(
      service.sendQuoteConfirmation('buyer@example.com', {
        quoteId: 'q-1',
        productName: 'Pergola',
        totalFormatted: '€5,000.00',
        orgName: 'Acme',
      }),
    ).resolves.toBe(true);
    await expect(
      service.sendMerchantQuoteNotification('owner@acme.com', {
        quoteId: 'q-1',
        productName: 'Pergola',
        totalFormatted: '€5,000.00',
        orgName: 'Acme',
        customerName: 'Alice',
        customerEmail: 'buyer@example.com',
        adminQuoteUrl: 'https://studio.example.com/quotes',
      }),
    ).resolves.toBe(true);
  });

  it('refuses unconfigured SMTP in production without throwing', async () => {
    const service = new MailService(buildConfig({ NODE_ENV: 'production' }));
    await expect(service.sendEmailVerification('user@example.com', 'tok')).resolves.toBe(false);
  });
});
