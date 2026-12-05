import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import * as PDFDocument from 'pdfkit';
import {
  assertSafePathSegment,
  createWorkerS3Client,
  uploadBuffer,
} from '../storage/s3.helper';
import { updateQuotePdfPath } from '../storage/db.helper';
import { captureWorkerException } from '../observability';

export interface PdfGenerationPayload {
  quoteId: string;
  orgId: string;
  leadId: string;
  configName?: string;
  customerInfo?: Record<string, any>;
  fields?: Record<string, any>;
  lineItems?: Array<{ label: string; amount_cents: number }>;
  totalPriceCents: number;
  currency: string;
}

const MAX_RENDERED_FIELDS = 100;
const MAX_TEXT_LEN = 250;

function formatSafeValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value).slice(0, MAX_TEXT_LEN);
    } catch {
      return '[object]';
    }
  }
  return String(value).slice(0, MAX_TEXT_LEN);
}

@Processor('pdf-generation', {
  concurrency: parseInt(process.env.WORKER_CONCURRENCY || '2', 10),
  lockDuration: 60_000,
})
export class PdfGenerationJob extends WorkerHost {
  private readonly logger = new Logger(PdfGenerationJob.name);
  private readonly s3Client = createWorkerS3Client();

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error) {
    this.logger.error(
      `[pdf-generation] job ${job?.id} failed on attempt ${job?.attemptsMade}: ${error?.message}`,
    );
    captureWorkerException(error, {
      queue: 'pdf-generation',
      jobId: job?.id,
      attemptsMade: job?.attemptsMade,
    });
  }

  async process(job: Job<PdfGenerationPayload>): Promise<{ pdfKey: string }> {
    const data = job.data;
    const safeOrgId = assertSafePathSegment(data.orgId, 'orgId');
    const safeQuoteId = assertSafePathSegment(data.quoteId, 'quoteId');
    const pdfKey = `quotes/${safeOrgId}/${safeQuoteId}/quote.pdf`;

    try {
      this.logger.log(`Generating PDF for quote ${safeQuoteId}`);
      const pdfBuffer = await this.renderQuotePdf(data);
      await uploadBuffer(this.s3Client, pdfKey, pdfBuffer, 'application/pdf');
      await updateQuotePdfPath(safeQuoteId, safeOrgId, pdfKey);
      this.logger.log(`Uploaded quote PDF to ${pdfKey}`);
      return { pdfKey };
    } catch (error) {
      this.logger.error(`PDF generation failed for quote ${safeQuoteId}: ${String(error)}`);
      throw error;
    }
  }

  private renderQuotePdf(data: PdfGenerationPayload): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const DocConstructor: any = (PDFDocument as any).default || PDFDocument;
      const doc = new DocConstructor({ margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const safeCurrency =
        typeof data.currency === 'string' && /^[A-Z]{3}$/.test(data.currency)
          ? data.currency
          : 'EUR';

      const fmt = (cents: number) => {
        const safeCents = typeof cents === 'number' && Number.isFinite(cents) ? cents : 0;
        return new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: safeCurrency,
        }).format(safeCents / 100);
      };

      doc.fontSize(20).text(formatSafeValue(data.configName || 'Triad 3D Quote'));
      doc.moveDown(0.3);
      doc.fontSize(11).fillColor('#475569').text(`Quote ID: ${data.quoteId}`);
      doc.text(`Generated: ${new Date().toISOString()}`);
      doc.moveDown();

      if (data.customerInfo && typeof data.customerInfo === 'object') {
        doc.fillColor('#0f172a').fontSize(14).text('Customer');
        doc.fontSize(11).fillColor('#334155');
        for (const [k, v] of Object.entries(data.customerInfo).slice(0, MAX_RENDERED_FIELDS)) {
          if (v !== undefined && v !== null && v !== '') {
            doc.text(`${formatSafeValue(k)}: ${formatSafeValue(v)}`);
          }
        }
        doc.moveDown();
      }

      if (data.fields && typeof data.fields === 'object') {
        doc.fillColor('#0f172a').fontSize(14).text('Configuration');
        doc.fontSize(11).fillColor('#334155');
        for (const [k, v] of Object.entries(data.fields).slice(0, MAX_RENDERED_FIELDS)) {
          if (v !== undefined && v !== null) {
            doc.text(`• ${formatSafeValue(k)}: ${formatSafeValue(v)}`);
          }
        }
        doc.moveDown();
      }

      doc.fillColor('#0f172a').fontSize(14).text('Pricing Breakdown');
      doc.fontSize(11).fillColor('#334155');
      for (const item of (data.lineItems || []).slice(0, MAX_RENDERED_FIELDS)) {
        doc.text(`${formatSafeValue(item.label)}: ${fmt(item.amount_cents)}`);
      }
      doc.moveDown(0.5);
      doc
        .fontSize(14)
        .fillColor('#0f172a')
        .text(`Total: ${fmt(data.totalPriceCents)}`, { underline: true });

      doc.end();
    });
  }
}
