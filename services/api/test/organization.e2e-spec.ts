import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
const request = require('supertest');
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { OrganizationRole, User, Organization } from '@prisma/client';
import { AuthService } from '../src/modules/auth/auth.service';
import * as argon2 from 'argon2';

describe('OrganizationController (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let authService: AuthService;

  const createAuthenticatedUser = async (email: string, orgId: string, role: OrganizationRole = OrganizationRole.OWNER, password = 'password123') => {
    const passwordHash = await argon2.hash(password);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        emailVerified: new Date(),
        memberships: {
          create: {
            organizationId: orgId,
            role,
          },
        },
      },
    });

    const loginResponse = await authService.login(email, password);
    return { user, accessToken: loginResponse.accessToken };
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.init();

    prisma = moduleFixture.get<PrismaService>(PrismaService);
    authService = moduleFixture.get<AuthService>(AuthService);

    await prisma.organizationMembership.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.organization.deleteMany({});
  });

  afterAll(async () => {
    await prisma.organizationMembership.deleteMany({});
    await prisma.user.deleteMany({});
    await prisma.organization.deleteMany({});
    await app.close();
  });

  describe('Organization Endpoints', () => {
    let owner: User;
    let ownerToken: string;
    let organization: Organization;

    beforeEach(async () => {
      const org = await prisma.organization.create({
        data: { name: 'Owner Corp', plan: 'TRIAL', status: 'IN_TRIAL' },
      });
      organization = org;

      const { user, accessToken } = await createAuthenticatedUser('owner@example.com', organization.id);
      owner = user;
      ownerToken = accessToken;
    });

    afterEach(async () => {
        await prisma.organizationMembership.deleteMany({});
        await prisma.user.deleteMany({});
        await prisma.organization.deleteMany({});
    });

    it('POST /org - should create a new organization and assign the creator as owner', async () => {
      const res = await request(app.getHttpServer())
        .post('/org')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'My New Org' })
        .expect(201);

      expect(res.body.name).toBe('My New Org');

      const membership = await prisma.organizationMembership.findFirst({
        where: {
          organizationId: res.body.id,
          userId: owner.id,
        },
      });
      expect(membership).toBeDefined();
      expect(membership.role).toBe(OrganizationRole.OWNER);
    });

    it('GET /org - should return organizations the user is a member of', async () => {
        const res = await request(app.getHttpServer())
            .get('/org')
            .set('Authorization', `Bearer ${ownerToken}`)
            .expect(200);

        expect(res.body).toBeInstanceOf(Array);
        expect(res.body.length).toBe(1);
        expect(res.body[0].name).toBe('Owner Corp');
    });

    it('GET /org/:id - should return organization details if user is a member', async () => {
        const res = await request(app.getHttpServer())
            .get(`/org/${organization.id}`)
            .set('Authorization', `Bearer ${ownerToken}`)
            .expect(200);
        
        expect(res.body.name).toBe('Owner Corp');
    });

    it('GET /org/:id - should return 403 if user is not a member', async () => {
        const otherOrg = await prisma.organization.create({
          data: { name: 'Other Corp', plan: 'TRIAL', status: 'IN_TRIAL' },
        });
        const { accessToken: outsiderToken } = await createAuthenticatedUser('outsider@example.com', otherOrg.id);
        await request(app.getHttpServer())
            .get(`/org/${organization.id}`)
            .set('Authorization', `Bearer ${outsiderToken}`)
            .expect(403);
    });

    describe('Membership Endpoints', () => {
        let member: User;

        beforeEach(async () => {
            const { user } = await createAuthenticatedUser('member@example.com', organization.id, OrganizationRole.MEMBER);
            member = user;
        });

        it('POST /org/:id/members - should reject direct member addition for non-global-admin org owners and require invitations', async () => {
            const { user: anotherUser, accessToken: anotherToken } = await createAuthenticatedUser(
                'another@example.com',
                organization.id,
                OrganizationRole.MEMBER,
            );
            await prisma.organizationMembership.delete({
                where: { userId_organizationId: { userId: anotherUser.id, organizationId: organization.id } },
            });

            await request(app.getHttpServer())
                .post(`/org/${organization.id}/members`)
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({ email: anotherUser.email, userId: anotherUser.id, role: OrganizationRole.MEMBER })
                .expect(403);

            const inviteRes = await request(app.getHttpServer())
                .post(`/org/${organization.id}/invitations`)
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({ email: anotherUser.email, role: OrganizationRole.MEMBER })
                .expect(201);

            await request(app.getHttpServer())
                .post('/org/join')
                .set('Authorization', `Bearer ${anotherToken}`)
                .send({ invitationCode: inviteRes.body.token })
                .expect(200);

            const membership = await prisma.organizationMembership.findFirst({
                where: {
                    organizationId: organization.id,
                    userId: anotherUser.id,
                },
            });
            expect(membership).toBeDefined();
            expect(membership.role).toBe(OrganizationRole.MEMBER);
        });

        it('GET /org/:id/members - should list members of an organization', async () => {
            const res = await request(app.getHttpServer())
                .get(`/org/${organization.id}/members`)
                .set('Authorization', `Bearer ${ownerToken}`)
                .expect(200);

            expect(res.body).toBeInstanceOf(Array);
            expect(res.body.length).toBe(2); // Owner and member from beforeEach
        });

        it('PATCH /org/:id/members/:memberId - should update a member role', async () => {
            await request(app.getHttpServer())
                .patch(`/org/${organization.id}/members/${member.id}`)
                .set('Authorization', `Bearer ${ownerToken}`)
                .send({ role: OrganizationRole.ADMIN })
                .expect(200);

            const membership = await prisma.organizationMembership.findFirst({
                where: {
                    organizationId: organization.id,
                    userId: member.id,
                },
            });
            expect(membership.role).toBe(OrganizationRole.ADMIN);
        });

        it('DELETE /org/:id/members/:memberId - should remove a member from an organization', async () => {
            await request(app.getHttpServer())
                .delete(`/org/${organization.id}/members/${member.id}`)
                .set('Authorization', `Bearer ${ownerToken}`)
                .expect(200);

            const membership = await prisma.organizationMembership.findFirst({
                where: {
                    organizationId: organization.id,
                    userId: member.id,
                },
            });
            expect(membership).toBeNull();
        });

        it('POST /org/:id/members - should return 403 if a non-admin tries to add a member', async () => {
            const { accessToken: nonAdminToken } = await createAuthenticatedUser('nonadmin@example.com', organization.id, OrganizationRole.MEMBER);
            const { user: anotherUser } = await createAuthenticatedUser('another@example.com', organization.id);

            await request(app.getHttpServer())
                .post(`/org/${organization.id}/members`)
                .set('Authorization', `Bearer ${nonAdminToken}`)
                .send({ userId: anotherUser.id, role: OrganizationRole.MEMBER })
                .expect(403);
        });

        it('DELETE /org/:id/members/:memberId - should not allow removing the last owner', async () => {
            await request(app.getHttpServer())
                .delete(`/org/${organization.id}/members/${owner.id}`)
                .set('Authorization', `Bearer ${ownerToken}`)
                .expect(403);
        });
    });

    describe('HostTenantMiddleware', () => {
        it('should attach tenant info to the request if Host header matches a verified domain', async () => {
            const config = await prisma.config.create({
                data: {
                    name: 'Test Config',
                    jsonConfig: {},
                    organizationId: organization.id,
                },
            });
            
            const domain = await prisma.domain.create({
                data: {
                    hostname: 'test.triad.test',
                    organizationId: organization.id,
                    configId: config.id,
                    verificationStatus: 'VERIFIED',
                },
            });

            const res = await request(app.getHttpServer())
                .get('/test-tenant')
                .set('Host', 'test.triad.test')
                .expect(200);

            expect(res.body).toBeDefined();
            expect(res.body.orgId).toBe(organization.id);
            expect(res.body.domainId).toBe(domain.id);
        });
    });
  });
});