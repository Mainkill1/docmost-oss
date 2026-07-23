import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { EnvironmentService } from './environment.service';

describe('EnvironmentService', () => {
  let service: EnvironmentService;
  let values: Record<string, string>;

  beforeEach(async () => {
    values = {};
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EnvironmentService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, fallback?: string) =>
              values[key] === undefined ? fallback : values[key],
            ),
          },
        },
      ],
    }).compile();

    service = module.get<EnvironmentService>(EnvironmentService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('extracts a normalized application base path', () => {
    values.APP_URL = 'http://127.0.0.1:3112/wiki/';
    expect(service.getAppBasePath()).toBe('/wiki');
  });

  it('uses an empty base path for root installations', () => {
    values.APP_URL = 'http://127.0.0.1:3112/';
    expect(service.getAppBasePath()).toBe('');
  });

  it('keeps local authentication enabled unless managed mode is enforced', () => {
    expect(service.isLocalAuthEnabled()).toBe(true);

    values.PLANE_AUTH_MODE = 'managed';
    expect(service.isLocalAuthEnabled()).toBe(false);

    values.PLANE_BREAK_GLASS_AUTH = 'true';
    expect(service.isLocalAuthEnabled()).toBe(true);
  });
});
