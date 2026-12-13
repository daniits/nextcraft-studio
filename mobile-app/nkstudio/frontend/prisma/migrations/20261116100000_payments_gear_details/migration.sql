-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "lockDownloads" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "paidAmount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "totalAmount" INTEGER;

-- AlterTable
ALTER TABLE "PropItem" ADD COLUMN     "note" TEXT,
ADD COLUMN     "serial" TEXT;
