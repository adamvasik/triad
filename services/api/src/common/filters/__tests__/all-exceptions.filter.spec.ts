import { BadRequestException, HttpStatus } from '@nestjs/common';
import { AllExceptionsFilter } from '../all-exceptions.filter';

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  function createMockHost() {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host: any = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ method: 'POST', url: '/v1/org/1/configs' }),
      }),
    };
    return { host, status, json };
  }

  it('passes through Nest HttpException payloads', () => {
    const { host, status, json } = createMockHost();
    filter.catch(new BadRequestException('Invalid field'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Invalid field',
        path: '/v1/org/1/configs',
      }),
    );
  });

  it('maps Prisma P2002 to 409 Conflict', () => {
    const { host, status, json } = createMockHost();
    filter.catch({ code: 'P2002', message: 'Unique constraint failed' }, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.CONFLICT,
      }),
    );
  });

  it('maps Prisma P2025 to 404 Not Found', () => {
    const { host, status, json } = createMockHost();
    filter.catch({ code: 'P2025', message: 'Record not found' }, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.NOT_FOUND,
      }),
    );
  });

  it('sanitizes unexpected errors to 500 Internal server error', () => {
    const { host, status, json } = createMockHost();
    filter.catch(new Error('SELECT * FROM sensitive_table failed'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Internal server error',
      }),
    );
  });
});
