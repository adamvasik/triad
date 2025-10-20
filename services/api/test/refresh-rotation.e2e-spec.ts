import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
const request = require('supertest');
const cookieParser = require('cookie-parser');
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { User } from '@prisma/client';
import { TokensService } from '../src/modules/auth/services/tokens.service';
import { hashToken } from '../src/modules/auth/utils/crypto';
import { UserService } from '../src/modules/user/user.service';

describe('Auth Refresh Token Rotation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userService: UserService;
  let tokensService: TokensService;
  let testUser: User;
  let session;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    await app.init();

    prisma = app.get<PrismaService>(PrismaService);
    userService = app.get<UserService>(UserService);
    tokensService = app.get<TokensService>(TokensService);

    // Clean up database before tests
    await prisma.user.deleteMany({});
    await prisma.organization.deleteMany({});

    // Create a test user
    const organization = await prisma.organization.create({
      data: { name: 'Test Org', plan: 'TRIAL', status: 'IN_TRIAL' },
    });
    const user = await userService.create({
      email: 'test-rotation@example.com',
      password: 'password123',
      organizationId: organization.id,
    });
    
    // Manually mark email as verified for the test
    testUser = await prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: new Date() },
    });

    session = await prisma.session.create({
      data: {
        userId: testUser.id,
        userAgent: 'test-agent',
        ip: '127.0.0.1',
      },
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({});
    await prisma.organization.deleteMany({});
    await app.close();
  });

  describe('Token Rotation and Reuse Detection', () => {
    let firstRefreshToken: string;
    let secondRefreshToken: string;
    let firstAccessToken: string;
    let secondAccessToken: string;
    let csrfToken: string;

    it('should successfully log in and receive tokens', async () => {
        const res = await request(app.getHttpServer())
            .post('/auth/login')
            .send({ email: testUser.email, password: 'password123' });

        expect(res.status).toBe(200);
        expect(res.body.accessToken).toBeDefined();
        expect(res.headers['set-cookie']).toBeDefined();

        firstAccessToken = res.body.accessToken;
        
        const cookies = res.headers['set-cookie'];
        const refreshTokenCookie = cookies.find(c => c.startsWith('refreshToken='));
        const csrfTokenCookie = cookies.find(c => c.startsWith('csrfToken='));

        firstRefreshToken = refreshTokenCookie.split(';')[0].split('=')[1];
        csrfToken = csrfTokenCookie.split(';')[0].split('=')[1];
    });
    
    it('should successfully rotate the refresh token', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', [`refreshToken=${firstRefreshToken}`, `csrfToken=${csrfToken}`])
        .set('x-csrf-token', csrfToken)
        .send();

      expect(res.status).toBe(200);
      expect(res.body.accessToken).toBeDefined();
      expect(res.headers['set-cookie']).toBeDefined();

      secondAccessToken = res.body.accessToken;
      
      const newCookies = res.headers['set-cookie'];
      const newRefreshTokenCookie = newCookies.find(c => c.startsWith('refreshToken='));
      const newCsrfTokenCookie = newCookies.find(c => c.startsWith('csrfToken='));

      secondRefreshToken = newRefreshTokenCookie.split(';')[0].split('=')[1];
      csrfToken = newCsrfTokenCookie.split(';')[0].split('=')[1]; // Update csrfToken

      // Verify the old token is revoked and linked to the new one
      const oldTokenHash = hashToken(firstRefreshToken);
      const oldToken = await prisma.refreshToken.findUnique({
        where: { tokenHash: oldTokenHash },
      });
      const newTokenHash = hashToken(secondRefreshToken);
      const newToken = await prisma.refreshToken.findUnique({
        where: { tokenHash: newTokenHash },
      });
      
      expect(oldToken).toBeDefined();
      expect(oldToken.revoked).toBe(true);
      expect(oldToken.replacedById).toBe(newToken.id);
    });

    it('should detect token reuse and revoke all sessions', async () => {
      // Attempt to use the first (now revoked) refresh token again
      const res = await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', [`refreshToken=${firstRefreshToken}`, `csrfToken=${csrfToken}`])
        .set('x-csrf-token', csrfToken)
        .send();

      expect(res.status).toBe(401);
      
      // Verify all sessions for the user are invalidated
      const userSessions = await prisma.session.findMany({
        where: { userId: testUser.id },
      });
      
      expect(userSessions.every(s => !s.isValid)).toBe(true);

      // Verify all refresh tokens for the user are revoked
       const userTokens = await prisma.refreshToken.findMany({
        where: { userId: testUser.id },
      });
      expect(userTokens.every(t => t.revoked)).toBe(true);
    });

     it('should fail to refresh with a revoked token', async () => {
      // Attempt to use the second refresh token, which should now be revoked
      const res = await request(app.getHttpServer())
        .post('/auth/refresh')
        .set('Cookie', [`refreshToken=${secondRefreshToken}`, `csrfToken=${csrfToken}`])
        .set('x-csrf-token', csrfToken)
        .send();

      expect(res.status).toBe(401);
    });
  });
});