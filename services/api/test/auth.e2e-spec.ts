import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('AuthController (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let agent: request.SuperTest<request.Test>;

  const testUser = {
    email: 'test-auth-user@example.com',
    password: 'password123',
    firstName: 'Test',
    lastName: 'AuthUser',
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(require('cookie-parser')());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
    await app.init();

    prisma = app.get<PrismaService>(PrismaService);
    agent = request.agent(app.getHttpServer());

    // Clean up database before tests
    await prisma.user.deleteMany({});
    await prisma.organization.deleteMany({});

    // Create a user for login tests
    await agent.post('/auth/signup').send(testUser);
    
    // Manually verify the user's email for testing purposes
    await prisma.user.update({
      where: { email: testUser.email },
      data: { emailVerified: new Date() },
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({});
    await prisma.organization.deleteMany({});
    await app.close();
  });

  describe('Authentication Flow', () => {
    let accessToken: string;
    let csrfToken: string;

    it('should fail to login with invalid credentials', async () => {
      await agent
        .post('/auth/login')
        .send({ email: testUser.email, password: 'wrongpassword' })
        .expect(401);
    });

    it('should login a user and return tokens', async () => {
      const response = await agent
        .post('/auth/login')
        .send({ email: testUser.email, password: testUser.password })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.accessToken).toBeDefined();
      accessToken = response.body.accessToken;

      const cookies = response.headers['set-cookie'];
      expect(cookies.some(c => c.startsWith('refreshToken='))).toBe(true);
      const csrfCookie = cookies.find(c => c.startsWith('csrfToken='));
      expect(csrfCookie).toBeDefined();
      csrfToken = csrfCookie.split(';')[0].split('=')[1];
    });

    it('should get the current user with a valid access token', async () => {
      const meRes = await agent
        .get('/auth/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(meRes.body.success).toBe(true);
      expect(meRes.body.user).toBeDefined();
      expect(meRes.body.user.email).toBe(testUser.email);
    });

    it('should refresh the access token', async () => {
      const refreshRes = await agent
        .post('/auth/refresh')
        .set('x-csrf-token', csrfToken)
        .expect(200);

      expect(refreshRes.body.success).toBe(true);
      const newAccessToken = refreshRes.body.accessToken;
      expect(newAccessToken).toBeDefined();
      expect(newAccessToken).not.toBe(accessToken);
      accessToken = newAccessToken; // Update token for next tests

      const newCookies = refreshRes.headers['set-cookie'];
      const newCsrfCookie = newCookies.find(c => c.startsWith('csrfToken='));
      csrfToken = newCsrfCookie.split(';')[0].split('=')[1]; // Update CSRF token
    });

    it('should logout and clear cookies', async () => {
      const logoutRes = await agent
        .post('/auth/logout')
        .set('Authorization', `Bearer ${accessToken}`)
        .set('x-csrf-token', csrfToken)
        .expect(200);

      const clearedCookie = logoutRes.headers['set-cookie'].find(c => c.startsWith('refreshToken='));
      expect(clearedCookie).toContain('Max-Age=0');
    });
  });
});