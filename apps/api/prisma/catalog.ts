import { readFileSync } from 'node:fs';
import { isDrinkOptions } from '@caffeinawa/types';
import type { CoffeeCategory, DrinkOptions } from '@caffeinawa/types';
import type { PrismaClient, Prisma } from '@prisma/client';
export interface CatalogProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: CoffeeCategory;
  price: number;
  available: boolean;
  options: DrinkOptions;
  imageUrl: string;
  imagePublicId: string;
  photo: {
    source: string;
    download: string;
    photographer: string;
    license: string;
    illustrative: boolean;
  };
}
export function readCatalog(): CatalogProduct[] {
  const rows: unknown = JSON.parse(
    readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'),
  );
  if (!Array.isArray(rows) || rows.length !== 13)
    throw new Error('The official catalog must contain 13 drinks.');
  const ids = new Set<string>();
  for (const row of rows) {
    if (
      !row ||
      typeof row !== 'object' ||
      typeof row.id !== 'string' ||
      ids.has(row.id) ||
      !isDrinkOptions(row.options) ||
      !['coffee', 'matcha', 'non_coffee'].includes(row.category) ||
      row.price !== row.options.price12oz ||
      !/^https:\/\/res\.cloudinary\.com\/gbgabiola\/image\/upload\//.test(
        row.imageUrl ?? '',
      ) ||
      !row.imagePublicId?.startsWith('caffeinawa/catalog/')
    )
      throw new Error('Invalid or incomplete catalog entry.');
    ids.add(row.id);
  }
  return rows as CatalogProduct[];
}
export function catalogData(product: CatalogProduct) {
  const { slug: _slug, photo: _photo, ...data } = product;
  return { ...data, options: data.options as unknown as Prisma.InputJsonValue };
}
export async function seedCatalog(prisma: PrismaClient): Promise<void> {
  const rows = readCatalog();
  await prisma.$transaction(async (tx) => {
    for (const product of rows) {
      const data = catalogData(product);
      await tx.coffee.upsert({
        where: { id: data.id },
        create: data,
        update: data,
      });
    }
  });
}
