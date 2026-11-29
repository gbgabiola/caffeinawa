import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SITE_SETTINGS } from '@caffeinawa/types';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../database/prisma.service.js';
import { SiteService } from './site.service.js';
import { UpdateSiteDto } from './update-site.dto.js';
function harness() {
  const row = {
    ...DEFAULT_SITE_SETTINGS,
    id: 'main',
    updatedAt: new Date('2026-11-30T00:00:00Z'),
    internalSecret: 'never public',
  };
  const store = {
    findUnique: vi.fn().mockResolvedValue(row),
    createMany: vi.fn(),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    findUniqueOrThrow: vi.fn().mockResolvedValue({ ...row, revision: 1 }),
  };
  const prisma = {
    siteSettings: store,
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) =>
      fn({ siteSettings: store }),
    ),
  };
  return {
    store,
    service: new SiteService(prisma as unknown as PrismaService),
  };
}
describe('Site settings', () => {
  it('returns defaults without creating a row on public reads', async () => {
    const { store, service } = harness();
    store.findUnique.mockResolvedValue(null);
    expect(await service.get()).toEqual(DEFAULT_SITE_SETTINGS);
    expect(store.createMany).not.toHaveBeenCalled();
  });
  it('exposes only the public content contract', async () => {
    const { service } = harness();
    const result = await service.get();
    expect(result.updatedAt).toBe('2026-11-30T00:00:00.000Z');
    expect(result).not.toHaveProperty('internalSecret');
    expect(result).not.toHaveProperty('id');
  });
  it('claims the supplied revision and increments it atomically', async () => {
    const { store, service } = harness();
    await service.update({ ...DEFAULT_SITE_SETTINGS });
    expect(store.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'main', revision: 0 },
        data: expect.objectContaining({ revision: { increment: 1 } }),
      }),
    );
  });
  it('rejects a stale write without returning apparent success', async () => {
    const { store, service } = harness();
    store.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.update({ ...DEFAULT_SITE_SETTINGS })).rejects.toThrow(
      'Site details changed',
    );
    expect(store.findUniqueOrThrow).not.toHaveBeenCalled();
  });
  it('accepts existing public defaults', async () => {
    expect(
      await validate(plainToInstance(UpdateSiteDto, DEFAULT_SITE_SETTINGS)),
    ).toHaveLength(0);
  });
  it.each([
    { heroImageUrl: 'javascript:alert(1)' },
    { heroImageUrl: 'https://user:password@example.com/image.jpg' },
    { facebookUrl: 'https://facebook.com.evil.example/page' },
    { homeTitle: '   ' },
    { revision: -1 },
    { contactPhone: '123' },
  ])('rejects unsafe or invalid content %j', async (patch) => {
    expect(
      await validate(
        plainToInstance(UpdateSiteDto, { ...DEFAULT_SITE_SETTINGS, ...patch }),
      ),
    ).not.toHaveLength(0);
  });
});
