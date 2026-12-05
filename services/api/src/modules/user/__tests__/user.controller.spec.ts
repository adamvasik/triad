import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { UserController } from '../user.controller';
import { UserService } from '../user.service';
import { UserRole } from '../../../common/enums/user-role.enum';

describe('UserController & UserService security', () => {
  const mockPrisma: any = {
    user: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    session: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    refreshToken: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    $transaction: jest.fn(async (fn: any) => fn(mockPrisma)),
  };

  let userService: UserService;
  let controller: UserController;

  beforeEach(() => {
    jest.clearAllMocks();
    userService = new UserService(mockPrisma);
    controller = new UserController(userService);
  });

  it('findAll queries with SAFE_USER_SELECT (never selecting passwordHash)', async () => {
    mockPrisma.user.findMany.mockResolvedValue([
      { id: 'u-1', email: 'a@example.com' },
    ]);

    const users = await controller.findAll();
    expect(users).toEqual([{ id: 'u-1', email: 'a@example.com' }]);
    const callArg = mockPrisma.user.findMany.mock.calls[0][0];
    expect(callArg.select).toBeDefined();
    expect(callArg.select.passwordHash).toBeUndefined();
  });

  it('prevents non-admin user from reading or modifying another user', async () => {
    const req = { user: { id: 'u-1', roles: [{ role: { name: UserRole.USER } }] } };

    await expect(controller.findOne('u-2', req)).rejects.toThrow(ForbiddenException);
    await expect(
      controller.update('u-2', { firstName: 'Hack' }, req),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows user to read own record and strips passwordHash', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'u-1',
      email: 'me@example.com',
      passwordHash: '$argon2id$secret',
      firstName: 'Ada',
    });

    const req = { user: { id: 'u-1', roles: [] } };
    const result = await controller.findOne('u-1', req);

    expect(result).toEqual({
      id: 'u-1',
      email: 'me@example.com',
      firstName: 'Ada',
    });
    expect((result as any).passwordHash).toBeUndefined();
  });

  it('allows global admin to read any user without passwordHash', async () => {
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'u-2',
      email: 'other@example.com',
      passwordHash: '$argon2id$secret',
    });

    const req = { user: { id: 'admin-1', roles: [{ role: { name: UserRole.ADMIN } }] } };
    const result = await controller.findOne('u-2', req);

    expect(result).toEqual({ id: 'u-2', email: 'other@example.com' });
    expect((result as any).passwordHash).toBeUndefined();
  });

  it('rejects non-admin self-update attempting to change email', async () => {
    const req = { user: { id: 'u-1', roles: [] } };
    await expect(
      controller.update('u-1', { email: 'new@example.com' }, req),
    ).rejects.toThrow(ForbiddenException);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it('requires valid currentPassword when non-admin updates password and revokes active sessions', async () => {
    const existingHash = await argon2.hash('old-password-123');
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'u-1',
      email: 'me@example.com',
      passwordHash: existingHash,
    });
    const req = { user: { id: 'u-1', roles: [] } };

    await expect(
      controller.update('u-1', { password: 'new-password-456' }, req),
    ).rejects.toThrow(UnauthorizedException);

    await expect(
      controller.update(
        'u-1',
        { password: 'new-password-456', currentPassword: 'wrong-password' },
        req,
      ),
    ).rejects.toThrow(UnauthorizedException);

    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'u-1',
      email: 'me@example.com',
      passwordHash: 'new-hash',
    });

    const updated = await controller.update(
      'u-1',
      { password: 'new-password-456', currentPassword: 'old-password-123' },
      req,
    );
    expect(updated).toEqual({ id: 'u-1', email: 'me@example.com' });
    expect(mockPrisma.session.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u-1' },
      data: { isValid: false },
    });
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u-1' },
      data: { revoked: true },
    });
  });

  it('allows global admin to update another user without currentPassword', async () => {
    const req = { user: { id: 'admin-1', roles: [{ role: { name: UserRole.ADMIN } }] } };
    mockPrisma.user.update.mockResolvedValueOnce({
      id: 'u-2',
      email: 'normalized@example.com',
      passwordHash: 'new-hash',
    });

    const updated = await controller.update(
      'u-2',
      { email: '  Normalized@Example.com ', password: 'admin-set-password' },
      req,
    );
    expect(updated).toEqual({ id: 'u-2', email: 'normalized@example.com' });
    expect(mockPrisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'u-2' },
        data: expect.objectContaining({ email: 'normalized@example.com' }),
      }),
    );
  });
});
