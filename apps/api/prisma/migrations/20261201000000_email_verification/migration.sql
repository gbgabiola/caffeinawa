ALTER TABLE "Customer" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);

CREATE TABLE "EmailVerification" (
  "customerId" TEXT NOT NULL,
  "sourceEmail" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "tokenHash" TEXT,
  "expiresAt" TIMESTAMP(3),
  "requestedAt" TIMESTAMP(3) NOT NULL,
  "windowStartedAt" TIMESTAMP(3) NOT NULL,
  "sendCount" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "EmailVerification_pkey" PRIMARY KEY ("customerId"),
  CONSTRAINT "EmailVerification_sendCount_check" CHECK ("sendCount" BETWEEN 1 AND 5),
  CONSTRAINT "EmailVerification_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "EmailVerification_tokenHash_key" ON "EmailVerification"("tokenHash");
