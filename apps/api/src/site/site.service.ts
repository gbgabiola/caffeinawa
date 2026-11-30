import { ConflictException, Injectable } from '@nestjs/common';
import { DEFAULT_SITE_SETTINGS } from '@caffeinawa/types';
import type { SiteSettings } from '@caffeinawa/types';
import { PrismaService } from '../database/prisma.service.js';
import type { UpdateSiteDto } from './update-site.dto.js';
const CONTENT_FIELDS = [
  'homeTitle',
  'homeDescription',
  'heroImageUrl',
  'footerTagline',
  'location',
  'contactEmail',
  'contactPhone',
  'openingHours',
  'facebookUrl',
  'facebookPostUrl1',
  'facebookPostUrl2',
  'facebookPostUrl3',
  'instagramUrl',
  'tiktokUrl',
  'xUrl',
] as const;
@Injectable()
export class SiteService {
  constructor(private readonly prisma: PrismaService) {}
  private entity(
    row: { revision: number; updatedAt: Date } & Record<
      (typeof CONTENT_FIELDS)[number],
      string
    >,
  ): SiteSettings {
    return {
      homeTitle: row.homeTitle,
      homeDescription: row.homeDescription,
      heroImageUrl: row.heroImageUrl,
      footerTagline: row.footerTagline,
      location: row.location,
      contactEmail: row.contactEmail,
      contactPhone: row.contactPhone,
      openingHours: row.openingHours,
      facebookUrl: row.facebookUrl,
      facebookPostUrl1: row.facebookPostUrl1,
      facebookPostUrl2: row.facebookPostUrl2,
      facebookPostUrl3: row.facebookPostUrl3,
      instagramUrl: row.instagramUrl,
      tiktokUrl: row.tiktokUrl,
      xUrl: row.xUrl,
      revision: row.revision,
      updatedAt: row.updatedAt.toISOString(),
    };
  }
  async get(): Promise<SiteSettings> {
    const row = await this.prisma.siteSettings.findUnique({
      where: { id: 'main' },
    });
    return row ? this.entity(row) : { ...DEFAULT_SITE_SETTINGS };
  }
  async update(dto: UpdateSiteDto): Promise<SiteSettings> {
    const content = Object.fromEntries(
      CONTENT_FIELDS.filter((k) => dto[k] !== undefined).map((k) => [
        k,
        dto[k],
      ]),
    ) as Record<(typeof CONTENT_FIELDS)[number], string>;
    return this.prisma.$transaction(async (tx) => {
      const {
        revision: _revision,
        updatedAt: _updatedAt,
        ...defaults
      } = DEFAULT_SITE_SETTINGS;
      await tx.siteSettings.createMany({
        data: { id: 'main', ...defaults },
        skipDuplicates: true,
      });
      const result = await tx.siteSettings.updateMany({
        where: { id: 'main', revision: dto.revision },
        data: { ...content, revision: { increment: 1 } },
      });
      if (result.count !== 1)
        throw new ConflictException(
          'Site details changed. Refresh before saving again.',
        );
      return this.entity(
        await tx.siteSettings.findUniqueOrThrow({ where: { id: 'main' } }),
      );
    });
  }
}
