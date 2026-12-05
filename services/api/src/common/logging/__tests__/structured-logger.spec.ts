import { Writable } from 'node:stream';
import { createAppPinoLogger } from '../structured-logger.service';

describe('StructuredLoggerService', () => {
  const prevLogLevel = process.env.LOG_LEVEL;

  afterEach(() => {
    if (prevLogLevel === undefined) {
      delete process.env.LOG_LEVEL;
    } else {
      process.env.LOG_LEVEL = prevLogLevel;
    }
  });

  it('outputs structured JSON logs and redacts sensitive fields', () => {
    process.env.LOG_LEVEL = 'info';
    const chunks: string[] = [];
    const dest = new Writable({
      write(chunk, _encoding, cb) {
        chunks.push(chunk.toString('utf8'));
        cb();
      },
    });

    const logger = createAppPinoLogger('triad-api-test', dest as any);
    logger.info(
      {
        requestId: 'req-12345678',
        authorization: 'Bearer top-secret-jwt',
        password: 'MyPlaintextPassword!',
        token: 'refresh-secret-value',
      },
      'auth_event',
    );

    expect(chunks).toHaveLength(1);
    const parsed = JSON.parse(chunks[0]);
    expect(parsed.service).toBe('triad-api-test');
    expect(parsed.requestId).toBe('req-12345678');
    expect(parsed.authorization).toBe('[REDACTED]');
    expect(parsed.password).toBe('[REDACTED]');
    expect(parsed.token).toBe('[REDACTED]');
    expect(chunks[0]).not.toContain('top-secret-jwt');
    expect(chunks[0]).not.toContain('MyPlaintextPassword!');
  });
});
