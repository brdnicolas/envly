import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const maxDuration = 300;

const CLOUD = process.env.CLOUDINARY_CLOUD_NAME;
const KEY = process.env.CLOUDINARY_API_KEY;
const SECRET = process.env.CLOUDINARY_API_SECRET;

/** Our upload folders (wishly/ = before the rename). */
const PREFIXES = ["envly/", "wishly/"];
/** Photos used outside the database (hard-coded in the code, e.g. the share preview image). */
const KEEP = new Set(["envly/ipyubnzcmuloxh5n2tn9", "envly/xjdgph7fg5bqy8lzcs3k", "envly/qvmmu072jdgpovvmp5ca"]);
/** A photo uploaded in a form that's still open isn't on a wish yet: leave anything recent alone. */
const GRACE_MS = 2 * 24 * 3600 * 1000;
/** At most this many deletions per run (the Admin API deletes 100 per call). */
const MAX_DELETE = 2000;

const PUBLIC_ID = /(?:envly|wishly)\/[A-Za-z0-9_-]+/g;
const idsIn = (text: string | null | undefined) => text?.match(PUBLIC_ID) ?? [];

/**
 * Weekly (Vercel Cron, see vercel.json): deletes Cloudinary photos that nothing references any more, i.e.
 * uploaded then abandoned (form cancelled, photo swapped before saving) or left behind by older code.
 * `?dry=1` only reports what would go. Aborts if it would delete most of the library (safety net against
 * a bad query wiping every photo); `?force=1` overrides that after checking a dry run.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!CLOUD || !KEY || !SECRET) return NextResponse.json({ error: "Cloudinary not configured" }, { status: 500 });
  const params = new URL(req.url).searchParams;
  const dry = params.get("dry") === "1";
  const force = params.get("force") === "1";
  const auth = `Basic ${Buffer.from(`${KEY}:${SECRET}`).toString("base64")}`;

  // 1. Everything we host.
  const resources: { id: string; createdAt: number }[] = [];
  for (const prefix of PREFIXES) {
    let cursor: string | undefined;
    do {
      const q = new URLSearchParams({ type: "upload", prefix, max_results: "500", ...(cursor && { next_cursor: cursor }) });
      const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/resources/image?${q}`, { headers: { Authorization: auth } });
      if (!res.ok) return NextResponse.json({ error: `Cloudinary list failed (${res.status})` }, { status: 502 });
      const data = (await res.json()) as { resources: { public_id: string; created_at: string }[]; next_cursor?: string };
      for (const r of data.resources) resources.push({ id: r.public_id, createdAt: Date.parse(r.created_at) });
      cursor = data.next_cursor;
    } while (cursor);
  }

  // 2. Everything still referenced: wish photos (and their originals), avatars, notification payloads.
  const used = new Set(KEEP);
  const [wishes, users, notifications] = await Promise.all([
    prisma.wish.findMany({
      where: { OR: [{ imageUrl: { contains: "cloudinary" } }, { imageOriginalUrl: { contains: "cloudinary" } }] },
      select: { imageUrl: true, imageOriginalUrl: true },
    }),
    prisma.user.findMany({ where: { image: { contains: "cloudinary" } }, select: { image: true } }),
    prisma.$queryRaw<{ data: string }[]>`SELECT data::text AS data FROM "Notification" WHERE data::text LIKE '%cloudinary%'`,
  ]);
  for (const w of wishes) [...idsIn(w.imageUrl), ...idsIn(w.imageOriginalUrl)].forEach((id) => used.add(id));
  for (const u of users) idsIn(u.image).forEach((id) => used.add(id));
  for (const n of notifications) idsIn(n.data).forEach((id) => used.add(id));

  const cutoff = Date.now() - GRACE_MS;
  const orphans = resources.filter((r) => !used.has(r.id) && r.createdAt < cutoff).map((r) => r.id);

  if (!force && orphans.length > 50 && orphans.length > resources.length / 2) {
    console.error(`[cron/images] refusing: ${orphans.length} of ${resources.length} photos look unused`);
    return NextResponse.json({ error: "Too many orphans, aborting", total: resources.length, orphans: orphans.length }, { status: 409 });
  }

  const toDelete = orphans.slice(0, MAX_DELETE);
  let deleted = 0;
  if (!dry) {
    for (let i = 0; i < toDelete.length; i += 100) {
      const q = new URLSearchParams();
      for (const id of toDelete.slice(i, i + 100)) q.append("public_ids[]", id);
      const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/resources/image/upload?${q}`, {
        method: "DELETE",
        headers: { Authorization: auth },
      });
      if (!res.ok) {
        console.error("[cron/images] delete failed:", res.status, await res.text());
        break;
      }
      const data = (await res.json()) as { deleted?: Record<string, string> };
      deleted += Object.values(data.deleted ?? {}).filter((v) => v === "deleted").length;
    }
  }

  return NextResponse.json({
    total: resources.length,
    referenced: used.size,
    orphans: orphans.length,
    deleted,
    dry,
    ...(dry && { sample: toDelete.slice(0, 20) }),
  });
}
