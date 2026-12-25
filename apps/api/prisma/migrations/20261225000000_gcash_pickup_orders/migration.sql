-- AlterEnum
ALTER TYPE "PaymentProvider" ADD VALUE 'GCASH';

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "contactPhone" TEXT,
ADD COLUMN     "note" TEXT;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "gcashExpiresAt" TIMESTAMP(3),
ADD COLUMN     "gcashReference" TEXT,
ADD COLUMN     "gcashRejectedAt" TIMESTAMP(3),
ADD COLUMN     "gcashSubmittedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "GcashSettings" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "accountName" TEXT NOT NULL DEFAULT '',
    "accountNumber" TEXT NOT NULL DEFAULT '',
    "qrImage" BYTEA,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GcashSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Payment_gcashReference_key" ON "Payment"("gcashReference");

