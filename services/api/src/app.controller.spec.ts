import { ServiceUnavailableException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { AppService } from './app.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [AppService],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root & health', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });

    it('returns liveness payload on /health', () => {
      const res = appController.getHealth();
      expect(res.status).toBe('ok');
      expect(typeof res.timestamp).toBe('string');
    });

    it('returns ready status when all dependencies are healthy', async () => {
      const controller = new AppController(
        new AppService(),
        { $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]) } as any,
        { checkHealth: jest.fn().mockResolvedValue(true) } as any,
        { ping: jest.fn().mockResolvedValue(true) } as any,
      );

      const res = await controller.getReadiness();
      expect(res.status).toBe('ready');
      expect(res.checks).toEqual({
        database: 'up',
        redis: 'up',
        storage: 'up',
      });
    });

    it('throws 503 ServiceUnavailableException when a dependency is down', async () => {
      const controller = new AppController(
        new AppService(),
        { $queryRaw: jest.fn().mockRejectedValue(new Error('db down')) } as any,
        { checkHealth: jest.fn().mockResolvedValue(true) } as any,
        { ping: jest.fn().mockResolvedValue(false) } as any,
      );

      await expect(controller.getReadiness()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });
});
