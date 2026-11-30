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
  it('preserves social links when an older client omits them', async () => {
    const { store, service } = harness();
    const {
      instagramUrl: _i,
      tiktokUrl: _t,
      xUrl: _x,
      ...legacy
    } = DEFAULT_SITE_SETTINGS;
    await service.update(legacy);
    expect(store.updateMany.mock.calls[0][0].data).not.toHaveProperty(
      'instagramUrl',
    );
    expect(store.updateMany.mock.calls[0][0].data).not.toHaveProperty(
      'tiktokUrl',
    );
    expect(store.updateMany.mock.calls[0][0].data).not.toHaveProperty('xUrl');
  });
  it.each([
    { facebookUrl: '', instagramUrl: '', tiktokUrl: '', xUrl: '' },
    {
      instagramUrl: 'https://www.instagram.com/caffeinawa',
      tiktokUrl: 'https://www.tiktok.com/@caffeinawa',
      xUrl: 'https://x.com/caffeinawa',
    },
  ])('accepts optional social profiles %j', async (patch) => {
    expect(
      await validate(
        plainToInstance(UpdateSiteDto, { ...DEFAULT_SITE_SETTINGS, ...patch }),
      ),
    ).toHaveLength(0);
  });
  it('preserves selected posts when an older client omits the fields', async () => {
    const { store, service } = harness();
    const {
      facebookPostUrl1: _p1,
      facebookPostUrl2: _p2,
      facebookPostUrl3: _p3,
      ...legacy
    } = DEFAULT_SITE_SETTINGS;
    await service.update(legacy);
    for (const field of [
      'facebookPostUrl1',
      'facebookPostUrl2',
      'facebookPostUrl3',
    ])
      expect(store.updateMany.mock.calls[0][0].data).not.toHaveProperty(field);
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
    { instagramUrl: 'https://instagram.com.evil.example/profile' },
    { tiktokUrl: 'javascript:alert(1)' },
    { xUrl: 'https://user:password@x.com/profile' },
    { instagramUrl: null },
    { facebookPostUrl1: 'https://evil.example/post' },
    { facebookPostUrl2: 'https://www.facebook.com/caffeinawa' },
    { facebookPostUrl3: 'https://www.facebook.com/share/p/short-link/' },
    { facebookPostUrl1: null },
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
