import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
const request = require('supertest');
const cookieParser = require('cookie-parser');
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { User, Organization } from '@prisma/client';
import { UserService } from '../src/modules/user/user.service';
import { authenticator } from 'otplib';

describe('MFA (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let userService: UserService;
  let organization: Organization;
  let testUser: User;
  let accessToken: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.use(cookieParser());
    await app.init();

    prisma = moduleFixture.get<PrismaService>(PrismaService);
    userService = moduleFixture.get<UserService>(UserService);
  });

  beforeEach(async () => {
    // Clean up database before each test
    await prisma.user.deleteMany({});
    await prisma.organization.deleteMany({});

    // Create an organization for the user
    organization = await prisma.organization.create({
      data: { name: 'MFA Test Org' },
    });

    // Create and log in a user
    const user = await userService.create({
      email: 'mfa-test@example.com',
      password: 'password123',
      organizationId: organization.id,
    });
    testUser = await prisma.user.update({
        where: { id: user.id },
        data: { emailVerified: new Date() },
    });

    const loginRes = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: testUser.email, password: 'password123' });
    
    accessToken = loginRes.body.accessToken;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({});
    await prisma.organization.deleteMany({});
    await app.close();
  });

  describe('MFA Setup and Verification', () => {
    let unconfirmedSecret: string;

    it('should initiate MFA setup and return a QR code', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/mfa/setup')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.qrCodeDataUrl).toBeDefined();
      
      // For testing, we need to extract the secret from the OTP URL
      const otpUrl = new URL(res.body.qrCodeDataUrl.replace('data:image/png;base64,', ''));
      unconfirmedSecret = otpUrl.searchParams.get('secret');
      expect(unconfirmedSecret).toBeDefined();
    });

    it('should confirm MFA with a valid code', async () => {
        // First, initiate setup
        const setupRes = await request(app.getHttpServer())
            .post('/auth/mfa/setup')
            .set('Authorization', `Bearer ${accessToken}`);
        const otpUrl = new URL(setupRes.body.qrCodeDataUrl.replace('data:image/png;base64,', ''));
        const secret = otpUrl.searchParams.get('secret');

        const code = authenticator.generate(secret);

        const confirmRes = await request(app.getHttpServer())
            .post('/auth/mfa/confirm')
            .set('Authorization', `Bearer ${accessToken}`)
            .send({ code })
            .expect(200);
        
        expect(confirmRes.body.success).toBe(true);
        expect(confirmRes.body.confirmed).toBe(true);

        const mfaDevice = await prisma.mfaDevice.findFirst({ where: { userId: testUser.id } });
        expect(mfaDevice.confirmed).toBe(true);
    });

    it('should fail to confirm MFA with an invalid code', async () => {
        await request(app.getHttpServer())
            .post('/auth/mfa/setup')
            .set('Authorization', `Bearer ${accessToken}`);

        await request(app.getHttpServer())
            .post('/auth/mfa/confirm')
            .set('Authorization', `Bearer ${accessToken}`)
            .send({ code: '000000' })
            .expect(401);
    });

    it('should require MFA on login after confirmation', async () => {
        // Setup and confirm MFA
        const setupRes = await request(app.getHttpServer())
            .post('/auth/mfa/setup')
            .set('Authorization', `Bearer ${accessToken}`);
        const otpUrl = new URL(setupRes.body.qrCodeDataUrl.replace('data:image/png;base64,', ''));
        const secret = otpUrl.searchParams.get('secret');
        const code = authenticator.generate(secret);
        await request(app.getHttpServer())
            .post('/auth/mfa/confirm')
            .set('Authorization', `Bearer ${accessToken}`)
            .send({ code });

        // Attempt to log in again
        const loginRes = await request(app.getHttpServer())
            .post('/auth/login')
            .send({ email: testUser.email, password: 'password123' })
            .expect(200);

        expect(loginRes.body.mfaRequired).toBe(true);
        expect(loginRes.body.tempSessionId).toBeDefined();
        expect(loginRes.body.accessToken).toBeUndefined();
    });

     it('should complete login with a valid MFA code', async () => {
        // Setup and confirm MFA
        const setupRes = await request(app.getHttpServer())
            .post('/auth/mfa/setup')
            .set('Authorization', `Bearer ${accessToken}`);
        const otpUrl = new URL(setupRes.body.qrCodeDataUrl.replace('data:image/png;base64,', ''));
        const secret = otpUrl.searchParams.get('secret');
        let code = authenticator.generate(secret);
        await request(app.getHttpServer())
            .post('/auth/mfa/confirm')
            .set('Authorization', `Bearer ${accessToken}`)
            .send({ code });

        // Step 1: Login with password
        const loginRes = await request(app.getHttpServer())
            .post('/auth/login')
            .send({ email: testUser.email, password: 'password123' });
        
        const { tempSessionId } = loginRes.body;

        // Step 2: Verify with MFA code
        code = authenticator.generate(secret); // Generate a new code for verification
        const verifyRes = await request(app.getHttpServer())
            .post('/auth/mfa/verify')
            .send({ tempSessionId, code })
            .expect(200);
        
        expect(verifyRes.body.success).toBe(true);
        expect(verifyRes.body.accessToken).toBeDefined();
        expect(verifyRes.headers['set-cookie']).toBeDefined();
    });
  });
});