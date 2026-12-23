-- Fails without changing anything if two accounts differ only by capitals.
UPDATE "Customer" SET "email" = lower("email") WHERE "email" <> lower("email");
UPDATE "EmailVerification"
SET "email" = lower("email"), "sourceEmail" = lower("sourceEmail")
WHERE "email" <> lower("email") OR "sourceEmail" <> lower("sourceEmail");
UPDATE "PasswordReset" SET "email" = lower("email") WHERE "email" <> lower("email");

ALTER TABLE "Customer" ADD CONSTRAINT "Customer_email_lowercase_check" CHECK ("email" = lower("email"));
