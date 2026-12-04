import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/admin";

export const maxDuration = 30;

/**
 * Push diagnostics: open /api/push/test while signed in. Sends a test notification to every device of
 * mine and returns Expo's raw answers: the ticket (accepted?) and, a few seconds later, the receipt
 * (delivered to Apple / Google?). Errors read like "InvalidCredentials" (FCM key not on EAS) or
 * "DeviceNotRegistered" (app uninstalled). No device listed = the app never registered a token.
 * Admins (ADMIN_EMAILS) can target another account: /api/push/test?userId=…
 */
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const asked = new URL(req.url).searchParams.get("userId");
  if (asked && asked !== session.user.id && !(await isAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const userId = asked || session.user.id;

  const devices = await prisma.pushToken.findMany({
    where: { userId },
    select: { token: true, platform: true, createdAt: true, updatedAt: true },
  });
  if (!devices.length) {
    return NextResponse.json({ devices: [], hint: "Aucun appareil enregistré : ouvre l'app connecté(e) et accepte les notifications." });
  }

  const res = await fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(
      devices.map((d) => ({
        to: d.token,
        title: "Test Envly 🔔",
        body: "Si tu lis ça, les notifications marchent.",
        sound: "default",
        priority: "high",
        channelId: "alerts",
      }))
    ),
  });
  const sent = (await res.json().catch(() => null)) as { data?: { status: string; id?: string }[] } | null;
  const tickets = sent?.data ?? [];

  // Receipts say whether Apple / Google actually took the message.
  const ids = tickets.map((t) => t.id).filter((id): id is string => !!id);
  let receipts: unknown = null;
  if (ids.length) {
    await new Promise((r) => setTimeout(r, 4000));
    const r = await fetch("https://exp.host/--/api/v2/push/getReceipts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ ids }),
    });
    receipts = (await r.json().catch(() => null))?.data ?? null;
  }

  return NextResponse.json({
    devices: devices.map((d, i) => ({
      platform: d.platform,
      registered: d.createdAt,
      lastSeen: d.updatedAt,
      ticket: tickets[i] ?? sent,
    })),
    receipts,
  });
}
