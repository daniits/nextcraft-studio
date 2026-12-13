-- AlterTable
ALTER TABLE "Studio" ADD COLUMN     "crew" TEXT[] DEFAULT ARRAY[]::TEXT[];
