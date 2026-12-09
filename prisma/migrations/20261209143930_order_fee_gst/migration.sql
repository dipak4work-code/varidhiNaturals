-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "feeGstRate" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "feeSacCode" TEXT;
