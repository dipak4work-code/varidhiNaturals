-- DropIndex
DROP INDEX "products_name_en_trgm";

-- DropIndex
DROP INDEX "products_name_hi_trgm";

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "cartId" TEXT;
