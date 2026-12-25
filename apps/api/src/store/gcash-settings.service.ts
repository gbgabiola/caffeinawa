import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import type {
  GcashSettings as GcashSettingsRecord,
  Prisma,
} from '@prisma/client';
import sharp from 'sharp';

import { PrismaService } from '../database/prisma.service.js';

import type {
  GcashAccount,
  GcashSettings,
  GcashSettingsInput,
} from '@caffeinawa/types';

const SETTINGS_ID = 'main';
const INCOMPLETE =
  'Add the account name, and a mobile number or QR code, before offering GCash.';

@Injectable()
export class GcashSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<GcashSettings> {
    return this.toEntity(
      await this.prisma.gcashSettings.findUnique({
        where: { id: SETTINGS_ID },
      }),
    );
  }

  async account(): Promise<GcashAccount> {
    const { accountName, accountNumber, qrImage } = await this.get();
    return { name: accountName, number: accountNumber, qrImage };
  }

  update(input: GcashSettingsInput): Promise<GcashSettings> {
    return this.save({
      enabled: input.enabled,
      accountName: input.accountName,
      accountNumber: input.accountNumber,
    });
  }

  async setQrImage(bytes: unknown): Promise<GcashSettings> {
    if (!Buffer.isBuffer(bytes) || bytes.length === 0)
      throw new BadRequestException('Choose a QR code image.');
    let image: Buffer;
    try {
      const input = sharp(bytes, {
        limitInputPixels: 16_000_000,
        failOn: 'warning',
      });
      const { format, pages = 1 } = await input.metadata();
      if (!['jpeg', 'png', 'webp'].includes(format) || pages !== 1)
        throw new Error('Unsupported image format or animation');
      // PNG keeps the code's edges sharp, and GCash can open a saved copy.
      image = await input
        .rotate()
        .resize({
          width: 1600,
          height: 1600,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .png({ palette: true })
        .toBuffer();
    } catch {
      throw new BadRequestException(
        'Use a valid, non-animated JPEG, PNG or WebP image up to 16 megapixels.',
      );
    }
    return this.save({ qrImage: new Uint8Array(image) });
  }

  removeQrImage(): Promise<GcashSettings> {
    return this.save({ qrImage: null });
  }

  async assertEnabled(tx: Prisma.TransactionClient): Promise<void> {
    const settings = await tx.gcashSettings.findUnique({
      where: { id: SETTINGS_ID },
      select: { enabled: true },
    });
    if (!settings?.enabled)
      throw new ConflictException(
        'GCash is currently unavailable. Please choose another payment method.',
      );
  }

  private save(
    data: Prisma.GcashSettingsUncheckedUpdateInput,
  ): Promise<GcashSettings> {
    return this.prisma.$transaction(async (tx) => {
      await tx.gcashSettings.createMany({
        data: { id: SETTINGS_ID },
        skipDuplicates: true,
      });
      const saved = await tx.gcashSettings.update({
        where: { id: SETTINGS_ID },
        data,
      });
      // Throwing undoes the save, so GCash is never offered without an account.
      if (
        saved.enabled &&
        (!saved.accountName || (!saved.accountNumber && !saved.qrImage))
      )
        throw new BadRequestException(INCOMPLETE);
      return this.toEntity(saved);
    });
  }

  private toEntity(settings: GcashSettingsRecord | null): GcashSettings {
    return {
      enabled: settings?.enabled ?? false,
      accountName: settings?.accountName ?? '',
      accountNumber: settings?.accountNumber ?? '',
      qrImage: settings?.qrImage
        ? `data:image/png;base64,${Buffer.from(settings.qrImage).toString('base64')}`
        : null,
      updatedAt: settings?.updatedAt.toISOString() ?? null,
    };
  }
}
