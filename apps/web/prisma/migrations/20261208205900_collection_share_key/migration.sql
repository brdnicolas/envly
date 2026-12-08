-- AlterTable
ALTER TABLE "Collection" ADD COLUMN     "shareKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Collection_shareKey_key" ON "Collection"("shareKey");

