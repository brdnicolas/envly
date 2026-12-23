-- CreateTable
CREATE TABLE "GiftPool" (
    "id" TEXT NOT NULL,
    "wishId" TEXT NOT NULL,
    "organizerId" TEXT NOT NULL,
    "target" DOUBLE PRECISION,
    "payLink" TEXT,
    "ibanEnc" TEXT,
    "holder" TEXT,
    "note" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GiftPool_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GiftPledge" (
    "id" TEXT NOT NULL,
    "poolId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GiftPledge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GiftPool_wishId_key" ON "GiftPool"("wishId");

-- CreateIndex
CREATE INDEX "GiftPool_organizerId_idx" ON "GiftPool"("organizerId");

-- CreateIndex
CREATE INDEX "GiftPledge_userId_idx" ON "GiftPledge"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GiftPledge_poolId_userId_key" ON "GiftPledge"("poolId", "userId");

-- AddForeignKey
ALTER TABLE "GiftPool" ADD CONSTRAINT "GiftPool_wishId_fkey" FOREIGN KEY ("wishId") REFERENCES "Wish"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GiftPool" ADD CONSTRAINT "GiftPool_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GiftPledge" ADD CONSTRAINT "GiftPledge_poolId_fkey" FOREIGN KEY ("poolId") REFERENCES "GiftPool"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GiftPledge" ADD CONSTRAINT "GiftPledge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
