import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";

function createPrismaClient() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  // The secret share link of a private list must never leak through a generic query: opt in where needed
  // with `omit: { shareKey: false }`. Same for a gift pool's encrypted IBAN (`omit: { ibanEnc: false }`).
  return new PrismaClient({ adapter, omit: { collection: { shareKey: true }, giftPool: { ibanEnc: true } } });
}

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
