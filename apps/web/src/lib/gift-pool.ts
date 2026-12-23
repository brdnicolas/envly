import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { prisma } from "@/lib/prisma";

/**
 * Group gifts ("cadeau commun"). Envly never touches the money: participants pledge an amount and pay the
 * organizer directly, with the organizer's payment link or by bank transfer (IBAN + SEPA QR code).
 * The pool is hidden from the wish's owner and the list's editors, like reservations.
 */

export const MAX_PLEDGE = 10_000;

// ── IBAN, encrypted at rest ──────────────────────────────────────────────────────────────────────────────

/** AES-256-GCM key derived from NEXTAUTH_SECRET (no extra env var to manage). */
function key() {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("NEXTAUTH_SECRET is not set");
  return Buffer.from(hkdfSync("sha256", secret, "envly-gift-pool", "iban", 32));
}

export function encryptIban(iban: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(iban, "utf8"), cipher.final()]);
  return `v1:${Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64")}`;
}

export function decryptIban(enc: string | null | undefined): string | null {
  if (!enc?.startsWith("v1:")) return null;
  try {
    const raw = Buffer.from(enc.slice(3), "base64");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key(),
      raw.subarray(0, 12),
    );
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([
      decipher.update(raw.subarray(28)),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

/** "fr76 3000 6000…" → "FR7630006000…", or null if it isn't a valid IBAN (ISO 13616 mod-97 check). */
export function cleanIban(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const iban = input.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return null;
  const digits = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, (c) =>
    String(c.charCodeAt(0) - 55),
  );
  let rest = 0;
  for (const d of digits) rest = (rest * 10 + Number(d)) % 97;
  return rest === 1 ? iban : null;
}

/** Groups of four, as printed on a bank card ("FR76 3000 6000 …"). */
export const formatIban = (iban: string) =>
  iban.replace(/(.{4})/g, "$1 ").trim();

/**
 * SEPA transfer QR code ("EPC QR", read by most European banking apps): beneficiary, IBAN, amount and
 * reference prefilled. https://www.europeanpaymentscouncil.eu/document-library/guidance-documents/quick-response-code-guidelines-enable-data-capture-initiation
 */
export function epcPayload({
  holder,
  iban,
  amount,
  reference,
}: {
  holder: string;
  iban: string;
  amount?: number;
  reference: string;
}) {
  const euros = amount && amount > 0 ? `EUR${amount.toFixed(2)}` : "";
  return [
    "BCD",
    "002",
    "1",
    "SCT",
    "",
    holder.slice(0, 70),
    iban,
    euros,
    "",
    "",
    reference.slice(0, 140),
  ].join("\n");
}

/** Only https links (Lydia, Wero, PayPal.me, Revolut, a Leetchi…), or null. */
export function cleanPayLink(input: unknown): string | null {
  if (typeof input !== "string" || !input.trim()) return null;
  try {
    const url = new URL(
      input.trim().startsWith("http")
        ? input.trim()
        : `https://${input.trim()}`,
    );
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** PayPal.me can prefill the amount: paypal.me/name/30EUR. Other links are used as they are. */
export function payLinkFor(link: string, amount?: number) {
  try {
    const url = new URL(link);
    if (amount && amount > 0 && /(^|\.)paypal\.me$/.test(url.hostname)) {
      const name = url.pathname.split("/").filter(Boolean)[0];
      if (name) return `https://paypal.me/${name}/${amount.toFixed(2)}EUR`;
    }
  } catch {}
  return link;
}

export const cleanAmount = (input: unknown) => {
  const n =
    typeof input === "string" ? Number(input.replace(",", ".")) : Number(input);
  return Number.isFinite(n) && n > 0 && n <= MAX_PLEDGE
    ? Math.round(n * 100) / 100
    : null;
};

// ── Access ───────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Who may see a wish's group gift: anyone signed in who isn't the wish's owner or one of the list's editors
 * (they must not learn about the surprise). Returns the wish, or null when hidden / not found.
 */
export async function wishForPool(wishId: string, userId: string) {
  const wish = await prisma.wish.findUnique({
    where: { id: wishId },
    select: {
      id: true,
      title: true,
      price: true,
      url: true,
      imageUrl: true,
      receivedAt: true,
      creatorId: true,
      reservation: { select: { reserverId: true } },
      collection: {
        select: {
          userId: true,
          user: { select: { name: true } },
          collaborators: {
            where: { userId, status: "ACCEPTED", role: "EDITOR" },
            select: { id: true },
            take: 1,
          },
        },
      },
    },
  });
  if (!wish) return null;
  const insider =
    wish.collection.userId === userId ||
    wish.creatorId === userId ||
    wish.collection.collaborators.length > 0;
  return insider ? null : wish;
}

export type PoolWish = NonNullable<Awaited<ReturnType<typeof wishForPool>>>;

const person = { select: { id: true, name: true, image: true } } as const;

/** The pool as one viewer sees it: payment details only for the organizer and participants. */
export async function poolView(wish: PoolWish, userId: string) {
  const pool = await prisma.giftPool.findUnique({
    where: { wishId: wish.id },
    omit: { ibanEnc: false },
    include: {
      organizer: person,
      pledges: { include: { user: person }, orderBy: { createdAt: "asc" } },
    },
  });

  const reservedByOther =
    !!wish.reservation && wish.reservation.reserverId !== userId;
  const base = {
    wish: {
      id: wish.id,
      title: wish.title,
      price: wish.price,
      url: wish.url,
      imageUrl: wish.imageUrl,
    },
    recipientName: wish.collection.user.name,
  };
  if (!pool) {
    return {
      ...base,
      pool: null,
      canStart: !wish.receivedAt && !reservedByOther,
      ...(wish.receivedAt
        ? { reason: "Ce cadeau a déjà été offert." }
        : reservedByOther
          ? { reason: "Ce cadeau est déjà réservé." }
          : {}),
    };
  }

  const isOrganizer = pool.organizerId === userId;
  // The organizer's own share is already with them: nothing to send, nothing to tick.
  const isPaid = (p: { userId: string; paidAt: Date | null }) => p.userId === pool.organizerId || !!p.paidAt;
  const mine = pool.pledges.find((p) => p.userId === userId);
  const insider = isOrganizer || !!mine;
  const iban = decryptIban(pool.ibanEnc);
  return {
    ...base,
    canStart: false,
    pool: {
      id: pool.id,
      organizer: pool.organizer,
      isOrganizer,
      target: pool.target ?? wish.price,
      collected: round(pool.pledges.reduce((s, p) => s + p.amount, 0)),
      paid: round(pool.pledges.reduce((s, p) => s + (isPaid(p) ? p.amount : 0), 0)),
      note: pool.note,
      closedAt: pool.closedAt,
      me: mine ? { amount: mine.amount, paid: isPaid(mine) } : null,
      // Everyone sees who's in; amounts and payment state only for the people taking part.
      participants: pool.pledges.map((p) => ({
        user: p.user,
        isOrganizer: p.userId === pool.organizerId,
        ...(insider && { amount: p.amount, paid: isPaid(p) }),
      })),
      payment: insider
        ? {
            payLink: pool.payLink
              ? payLinkFor(pool.payLink, mine?.amount)
              : null,
            iban: iban ? formatIban(iban) : null,
            holder: pool.holder,
          }
        : null,
    },
  };
}

const round = (n: number) => Math.round(n * 100) / 100;

// ── Summary on list cards ────────────────────────────────────────────────────────────────────────────────

/** Include on a wish query to show its group gift on cards (friends only: never for owners / editors). */
export const POOL_SUMMARY = {
  select: {
    organizerId: true,
    target: true,
    closedAt: true,
    organizer: { select: { name: true, image: true } },
    pledges: { select: { userId: true, amount: true } },
  },
} as const;

type PoolSummaryRow = {
  organizerId: string;
  target: number | null;
  closedAt: Date | null;
  organizer: { name: string | null; image: string | null };
  pledges: { userId: string; amount: number }[];
};

/** What a friend sees of a group gift on the list: progress and who runs it, never the amounts per person. */
export function poolSummary(pool: PoolSummaryRow | null | undefined, price: number | null, userId?: string | null) {
  if (!pool) return null;
  return {
    organizer: pool.organizer,
    collected: round(pool.pledges.reduce((s, p) => s + p.amount, 0)),
    target: pool.target ?? price,
    participants: pool.pledges.length,
    closed: !!pool.closedAt,
    mine: !userId ? null : pool.organizerId === userId ? ("organizer" as const) : pool.pledges.some((p) => p.userId === userId) ? ("participant" as const) : null,
  };
}

export type PoolSummary = NonNullable<ReturnType<typeof poolSummary>>;
