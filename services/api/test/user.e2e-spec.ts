import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { User, Organization } from '@prisma/client';

describe('UserController (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let organization: Organization;
  let user: User;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe());
    await app.init();

    prisma = moduleFixture.get<PrismaService>(PrismaService);
  });

  beforeEach(async () => {
    // Clean up database before each test
    await prisma.user.deleteMany({});
    await prisma.organization.deleteMany({});

    // Create an organization for the user
    organization = await prisma.organization.create({
      data: {
        name: 'Test Organization',
      },
    });
  });

  afterAll(async () => {
    // Clean up database after all tests
    await prisma.user.deleteMany({});
    await prisma.organization.deleteMany({});
    await app.close();
  });

  it('/users (POST)', async () => {
    const createUserDto = {
      email: 'test@example.com',
      password: 'password123',
      organizationId: organization.id,
    };

    return request(app.getHttpServer())
      .post('/users')
      .send(createUserDto)
      .expect(201)
      .then((res) => {
        expect(res.body).toHaveProperty('id');
        expect(res.body.email).toEqual(createUserDto.email);
        user = res.body;
      });
  });

  it('/users (GET)', async () => {
    await prisma.user.create({
      data: {
        email: 'test1@example.com',
        passwordHash: 'password123',
        organizationId: organization.id,
      },
    });
    await prisma.user.create({
      data: {
        email: 'test2@example.com',
        passwordHash: 'password123',
        organizationId: organization.id,
      },
    });

    return request(app.getHttpServer())
      .get('/users')
      .expect(200)
      .then((res) => {
        expect(res.body).toBeInstanceOf(Array);
        expect(res.body.length).toBe(2);
      });
  });

  it('/users/:id (GET)', async () => {
    const createdUser = await prisma.user.create({
      data: {
        email: 'test@example.com',
        passwordHash: 'password123',
        organizationId: organization.id,
      },
    });

    return request(app.getHttpServer())
      .get(`/users/${createdUser.id}`)
      .expect(200)
      .then((res) => {
        expect(res.body).toHaveProperty('id', createdUser.id);
        expect(res.body.email).toEqual(createdUser.email);
      });
  });

  it('/users/:id (PATCH)', async () => {
    const createdUser = await prisma.user.create({
      data: {
        email: 'test@example.com',
        passwordHash: 'password123',
        firstName: 'Old',
        organizationId: organization.id,
      },
    });

    const updateUserDto = {
      firstName: 'New',
    };

    return request(app.getHttpServer())
      .patch(`/users/${createdUser.id}`)
      .send(updateUserDto)
      .expect(200)
      .then((res) => {
        expect(res.body).toHaveProperty('id', createdUser.id);
        expect(res.body.firstName).toEqual(updateUserDto.firstName);
      });
  });

  it('/users/:id (DELETE)', async () => {
    const createdUser = await prisma.user.create({
      data: {
        email: 'test@example.com',
        passwordHash: 'password123',
        organizationId: organization.id,
      },
    });

    return request(app.getHttpServer())
      .delete(`/users/${createdUser.id}`)
      .expect(200)
      .then(async () => {
        const deletedUser = await prisma.user.findUnique({
          where: { id: createdUser.id },
        });
        expect(deletedUser).toBeNull();
      });
  });
});