import { RequestIdMiddleware } from '../request-id.middleware';

describe('RequestIdMiddleware', () => {
  const middleware = new RequestIdMiddleware();

  function createRes() {
    const headers: Record<string, string> = {};
    const listeners: Record<string, Function[]> = {};
    return {
      statusCode: 200,
      setHeader: jest.fn((k: string, v: string) => {
        headers[k.toLowerCase()] = v;
      }),
      on: jest.fn((ev: string, fn: Function) => {
        listeners[ev] = listeners[ev] || [];
        listeners[ev].push(fn);
      }),
      emitFinish: () => {
        for (const fn of listeners['finish'] || []) fn();
      },
      headers,
    };
  }

  it('generates a UUID when X-Request-Id header is missing', () => {
    const req: any = { method: 'GET', path: '/v1/public/config', headers: {}, ip: '127.0.0.1' };
    const res = createRes();
    const next = jest.fn();

    middleware.use(req, res as any, next);

    expect(typeof req.requestId).toBe('string');
    expect(req.requestId.length).toBeGreaterThanOrEqual(8);
    expect(res.setHeader).toHaveBeenCalledWith('X-Request-Id', req.requestId);
    expect(next).toHaveBeenCalled();
    res.emitFinish();
  });

  it('preserves valid caller X-Request-Id and rejects malformed values', () => {
    const reqValid: any = {
      method: 'GET',
      path: '/v1/public/config',
      headers: { 'x-request-id': 'req-trace-abc12345' },
      ip: '127.0.0.1',
    };
    const resValid = createRes();
    middleware.use(reqValid, resValid as any, jest.fn());
    expect(reqValid.requestId).toBe('req-trace-abc12345');

    const reqInvalid: any = {
      method: 'GET',
      path: '/v1/public/config',
      headers: { 'x-request-id': 'bad\r\ninjection attempt' },
      ip: '127.0.0.1',
    };
    const resInvalid = createRes();
    middleware.use(reqInvalid, resInvalid as any, jest.fn());
    expect(reqInvalid.requestId).not.toBe('bad\r\ninjection attempt');
    expect(reqInvalid.requestId).toMatch(/^[a-zA-Z0-9._-]+$/);
  });
});
