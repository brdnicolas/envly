import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

/**
 * The app couldn't register for push (permission not granted, Firebase / FCM error…). Push failures are
 * silent on the phone, so the reason is logged here: Vercel → Logs, search "[push]".
 */
export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { step, detail, platform } = await req.json().catch(() => ({}));
  console.warn(
    "[push] device registration failed",
    JSON.stringify({
      user: session.user.id,
      platform: String(platform ?? "?").slice(0, 16),
      step: String(step ?? "?").slice(0, 32),
      detail: typeof detail === "string" ? detail.slice(0, 500) : null,
    })
  );
  return NextResponse.json({ ok: true });
}
