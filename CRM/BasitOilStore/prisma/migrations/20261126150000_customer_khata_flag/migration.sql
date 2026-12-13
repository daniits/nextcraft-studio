-- AlterTable
ALTER TABLE "Customer" ADD COLUMN "khata" BOOLEAN NOT NULL DEFAULT false;

-- Existing khata customers: anyone with a balance or khata entries
UPDATE "Customer" SET "khata" = true
WHERE "balance" <> 0
   OR "id" IN (SELECT "customerId" FROM "CustomerCharge")
   OR "id" IN (SELECT "customerId" FROM "CustomerPayment")
   OR "id" IN (SELECT "customerId" FROM "Invoice" WHERE "remaining" > 0 AND "customerId" IS NOT NULL);
