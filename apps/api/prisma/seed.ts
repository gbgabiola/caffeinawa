import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { seedCatalog } from './catalog.js';
const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is not configured');
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});
try {
  await seedCatalog(prisma);
  console.log('Official menu seeded without duplicate products.');
} catch {
  console.error('Catalog seed failed. Existing data was not reset.');
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
