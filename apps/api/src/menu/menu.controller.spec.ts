import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readCatalog } from '../../prisma/catalog.js';
import { CoffeeService } from '../coffee/coffee.service.js';
import { MenuController } from './menu.controller.js';
import { MenuService } from './menu.service.js';

describe('Public menu drink options', () => {
  let app: INestApplication;
  const product = readCatalog()[0];
  const coffees = {
    findAll: vi.fn().mockResolvedValue([product]),
    findOne: vi.fn().mockResolvedValue(product),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [MenuController],
      providers: [MenuService, { provide: CoffeeService, useValue: coffees }],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
  });
  it.each(['/menu', `/menu/${product.id}`])(
    'includes sizes, temperatures and add-ons in %s without internal image metadata',
    async (path) => {
      const { body } = await request(app.getHttpServer()).get(path).expect(200);
      const drink = Array.isArray(body) ? body[0] : body;
      expect(drink.options).toEqual(product.options);
      expect(drink.imageUrl).toBe(product.imageUrl);
      expect(drink).not.toHaveProperty('imagePublicId');
      expect(drink).not.toHaveProperty('photo');
    },
  );
  it('preserves an explicit unconfigured state', async () => {
    coffees.findOne.mockResolvedValueOnce({ ...product, options: null });
    const { body } = await request(app.getHttpServer())
      .get(`/menu/${product.id}`)
      .expect(200);
    expect(body.options).toBeNull();
  });
});
