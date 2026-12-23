import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import QRCode from "qrcode";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  cleanAmount,
  decryptIban,
  epcPayload,
  wishForPool,
} from "@/lib/gift-pool";

/**
 * SEPA transfer QR code for a group gift (PNG): scanned in a banking app, it prefills the organizer's IBAN,
 * the amount (?amount=30) and the reference. Only for the organizer and participants.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const wish = await wishForPool(id, userId);
  const pool =
    wish &&
    (await prisma.giftPool.findUnique({
      where: { wishId: wish.id },
      select: {
        organizerId: true,
        holder: true,
        ibanEnc: true,
        pledges: { where: { userId }, select: { id: true } },
      },
    }));
  const iban = decryptIban(pool?.ibanEnc);
  if (
    !wish ||
    !pool ||
    !iban ||
    (pool.organizerId !== userId && pool.pledges.length === 0)
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const amount =
    cleanAmount(new URL(req.url).searchParams.get("amount")) ?? undefined;
  const reference = `Cadeau ${wish.collection.user.name ?? ""} ${wish.title}`
    .replace(/\s+/g, " ")
    .trim();
  const png = await QRCode.toBuffer(
    epcPayload({ holder: pool.holder ?? "", iban, amount, reference }),
    {
      errorCorrectionLevel: "M",
      margin: 2,
      width: 480,
    },
  );
  return new NextResponse(new Uint8Array(png), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "private, no-store",
    },
  });
}
