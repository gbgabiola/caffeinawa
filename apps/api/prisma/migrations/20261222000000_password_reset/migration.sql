ALTER TABLE "Customer" ADD COLUMN "passwordChangedAt" TIMESTAMP(3);

CREATE TABLE "PasswordReset" (
  "customerId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "tokenHash" TEXT,
  "expiresAt" TIMESTAMP(3),
  "requestedAt" TIMESTAMP(3) NOT NULL,
  "windowStartedAt" TIMESTAMP(3) NOT NULL,
  "sendCount" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "PasswordReset_pkey" PRIMARY KEY ("customerId"),
  CONSTRAINT "PasswordReset_sendCount_check" CHECK ("sendCount" BETWEEN 1 AND 5),
  CONSTRAINT "PasswordReset_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PasswordReset_tokenHash_key" ON "PasswordReset"("tokenHash");
