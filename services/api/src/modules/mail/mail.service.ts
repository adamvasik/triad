import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly isConfiguredSmtp: boolean;
  private readonly fromAddress: string;
  private readonly adminUiHost: string;

  constructor(private readonly configService: ConfigService) {
    const smtpHost = this.configService.get<string>('SMTP_HOST');
    const smtpPort = parseInt(this.configService.get<string>('SMTP_PORT', '587'), 10);
    const smtpSecure =
      this.configService.get<string>('SMTP_SECURE') === 'true' || smtpPort === 465;
    const smtpUser = this.configService.get<string>('SMTP_USER');
    const smtpPass = this.configService.get<string>('SMTP_PASS');

    this.fromAddress = this.configService.get<string>(
      'SMTP_FROM',
      'Triad 3D <no-reply@triad.local>',
    );
    this.adminUiHost = this.configService
      .get<string>('ADMIN_UI_HOST', 'http://localhost:3000')
      .replace(/\/$/, '');

    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';

    if (smtpHost) {
      this.isConfiguredSmtp = true;
      this.transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number.isFinite(smtpPort) ? smtpPort : 587,
        secure: smtpSecure,
        ...(smtpUser && smtpPass
          ? { auth: { user: smtpUser, pass: smtpPass } }
          : {}),
      });
    } else {
      this.isConfiguredSmtp = false;
      if (isProduction) {
        this.logger.error(
          'SMTP_HOST is not configured in production; transactional emails cannot be delivered.',
        );
      }
      this.transporter = nodemailer.createTransport({ jsonTransport: true });
    }
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private async sendMail(options: {
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<boolean> {
    const isProduction =
      this.configService.get<string>('NODE_ENV') === 'production' ||
      process.env.NODE_ENV === 'production';

    if (!this.isConfiguredSmtp && isProduction) {
      this.logger.error(
        `Refusing to send "${options.subject}" to ${options.to}: SMTP_HOST is not configured in production.`,
      );
      return false;
    }

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
      });

      if (!this.isConfiguredSmtp) {
        this.logger.log(`[JSON Mail Transport] Sent "${options.subject}" to ${options.to}`);
      }
      return true;
    } catch (err: any) {
      this.logger.warn(
        `Failed to send email "${options.subject}" to ${options.to}: ${err?.message || String(err)}`,
      );
      return false;
    }
  }

  async sendEmailVerification(to: string, token: string): Promise<boolean> {
    const verifyUrl = `${this.adminUiHost}/verify-email?token=${encodeURIComponent(token)}`;
    return this.sendMail({
      to,
      subject: 'Verify your Triad 3D email address',
      text: `Welcome to Triad 3D! Verify your email address by opening:\n\n${verifyUrl}\n\nThis link expires in 24 hours.`,
      html: `
        <p>Welcome to <strong>Triad 3D</strong>!</p>
        <p>Please verify your email address by clicking the link below (valid for 24 hours):</p>
        <p><a href="${this.escapeHtml(verifyUrl)}">Verify Email Address</a></p>
      `,
    });
  }

  async sendPasswordReset(to: string, token: string): Promise<boolean> {
    const resetUrl = `${this.adminUiHost}/reset-password?token=${encodeURIComponent(token)}`;
    return this.sendMail({
      to,
      subject: 'Reset your Triad 3D password',
      text: `We received a request to reset your password. Open this link within 1 hour:\n\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
      html: `
        <p>We received a request to reset your <strong>Triad 3D</strong> password.</p>
        <p><a href="${this.escapeHtml(resetUrl)}">Reset Password</a> (valid for 1 hour)</p>
        <p>If you did not request this, you can safely ignore this email.</p>
      `,
    });
  }

  async sendOrganizationInvite(
    to: string,
    orgName: string,
    inviterEmail: string,
    token: string,
    role: string,
  ): Promise<boolean> {
    const acceptUrl = `${this.adminUiHost}/setup-account?invite=${encodeURIComponent(token)}`;
    return this.sendMail({
      to,
      subject: `You're invited to join ${orgName} on Triad 3D`,
      text: `${inviterEmail} invited you to join ${orgName} as ${role}.\n\nInvitation code: ${token}\nAccept invite: ${acceptUrl}`,
      html: `
        <p><strong>${this.escapeHtml(inviterEmail)}</strong> invited you to join <strong>${this.escapeHtml(orgName)}</strong> as <strong>${this.escapeHtml(role)}</strong>.</p>
        <p>Invitation code: <code>${this.escapeHtml(token)}</code></p>
        <p><a href="${this.escapeHtml(acceptUrl)}">Accept Invitation</a></p>
      `,
    });
  }

  async sendQuoteConfirmation(
    to: string,
    details: {
      quoteId: string;
      productName: string;
      totalFormatted: string;
      orgName: string;
      pdfUrl?: string;
    },
  ): Promise<boolean> {
    const pdfLine = details.pdfUrl ? `\nQuote PDF: ${details.pdfUrl}` : '';
    return this.sendMail({
      to,
      subject: `Your quote #${details.quoteId} from ${details.orgName}`,
      text: `Thank you for configuring ${details.productName} with ${details.orgName}.\n\nQuote ID: ${details.quoteId}\nTotal: ${details.totalFormatted}${pdfLine}`,
      html: `
        <p>Thank you for configuring <strong>${this.escapeHtml(details.productName)}</strong> with <strong>${this.escapeHtml(details.orgName)}</strong>.</p>
        <p><strong>Quote ID:</strong> ${this.escapeHtml(details.quoteId)}<br/>
        <strong>Total:</strong> ${this.escapeHtml(details.totalFormatted)}</p>
        ${details.pdfUrl ? `<p><a href="${this.escapeHtml(details.pdfUrl)}">Download Quote PDF</a></p>` : ''}
      `,
    });
  }

  async sendMerchantQuoteNotification(
    to: string,
    details: {
      quoteId: string;
      productName: string;
      totalFormatted: string;
      orgName: string;
      customerName?: string;
      customerEmail?: string;
      customerPhone?: string;
      customerCompany?: string;
      adminQuoteUrl: string;
    },
  ): Promise<boolean> {
    const customerLines = [
      details.customerName ? `Name: ${details.customerName}` : null,
      details.customerEmail ? `Email: ${details.customerEmail}` : null,
      details.customerPhone ? `Phone: ${details.customerPhone}` : null,
      details.customerCompany ? `Company: ${details.customerCompany}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    const customerHtml = [
      details.customerName
        ? `<li><strong>Name:</strong> ${this.escapeHtml(details.customerName)}</li>`
        : null,
      details.customerEmail
        ? `<li><strong>Email:</strong> ${this.escapeHtml(details.customerEmail)}</li>`
        : null,
      details.customerPhone
        ? `<li><strong>Phone:</strong> ${this.escapeHtml(details.customerPhone)}</li>`
        : null,
      details.customerCompany
        ? `<li><strong>Company:</strong> ${this.escapeHtml(details.customerCompany)}</li>`
        : null,
    ]
      .filter(Boolean)
      .join('');

    return this.sendMail({
      to,
      subject: `New quote request #${details.quoteId} (${details.totalFormatted}) — ${details.productName}`,
      text: `A customer submitted a new quote request on ${details.orgName}.\n\nProduct: ${details.productName}\nQuote ID: ${details.quoteId}\nTotal: ${details.totalFormatted}\n\n${customerLines}\n\nView quotes in Admin Studio: ${details.adminQuoteUrl}`,
      html: `
        <p>A customer submitted a new quote request on <strong>${this.escapeHtml(details.orgName)}</strong>.</p>
        <p><strong>Product:</strong> ${this.escapeHtml(details.productName)}<br/>
        <strong>Quote ID:</strong> ${this.escapeHtml(details.quoteId)}<br/>
        <strong>Total:</strong> ${this.escapeHtml(details.totalFormatted)}</p>
        ${customerHtml ? `<ul>${customerHtml}</ul>` : ''}
        <p><a href="${this.escapeHtml(details.adminQuoteUrl)}">Open Quotes in Admin Studio</a></p>
      `,
    });
  }
}
