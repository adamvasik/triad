import { Processor } from '@nestjs/bullmq';
import { Job } from 'bullmq';

@Processor('pdf-generation')
export class PdfGenerationJob {
  @Process('generate-pdf')
  async generatePdf(job: Job<{}>) {
    // ... processing logic ...
  }
}
