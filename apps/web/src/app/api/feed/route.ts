import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { blockedIds } from "@/lib/blocks";
import { BUDGETS, discover, isBudget } from "@/lib/discover";

const FRIENDS_SIZE = 40;

/**
 * One feed for the app: my friends' latest wishes mixed with popular gift ideas from everyone else.
 *   ?scope=all (default) | friends   — "friends" keeps only the people I follow
 *   ?budget=moins-de-20|20-50|50-100|plus-de-100
 * Friend items carry their owner and list (tap → their list); ideas stay anonymous (tap → add to mine).
 * Only public lists, never reservations.
 */
export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  const me = session?.user?.id;
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = new URL(req.url).searchParams;
  const scope = params.get("scope") === "friends" ? "friends" : "all";
  const budgetKey = params.get("budget");
  const budget = isBudget(budgetKey) ? budgetKey : undefined;
  const range = budget ? BUDGETS[budget] : null;

  const hidden = await blockedIds(me);
  const friendIds = (await prisma.userFollow.findMany({ where: { followerId: me }, select: { followingId: true } }))
    .map((f) => f.followingId)
    .filter((id) => !hidden.has(id));

  const [friendWishes, ideas] = await Promise.all([
    friendIds.length
      ? prisma.wish.findMany({
          where: {
            collection: { userId: { in: friendIds }, isPublic: true },
            ...(range && { price: { gte: range.min, lt: range.max } }),
          },
          orderBy: { createdAt: "desc" },
          take: FRIENDS_SIZE,
          select: {
            id: true,
            title: true,
            url: true,
            imageUrl: true,
            imageWidth: true,
            imageHeight: true,
            price: true,
            createdAt: true,
            collection: { select: { id: true, name: true, slug: true, user: { select: { id: true, name: true, image: true } } } },
          },
        })
      : [],
    // Ideas come from everyone else: friends already show up with their name.
    scope === "friends" ? [] : discover({ budget, excludeUserIds: [me, ...hidden, ...friendIds], limit: 40 }),
  ]);

  const friends = friendWishes.map(({ collection, ...w }) => ({
    kind: "friend" as const,
    ...w,
    collection: { id: collection.id, name: collection.name, slug: collection.slug },
    owner: collection.user,
  }));
  const anonymous = ideas.map((i) => ({ kind: "idea" as const, ...i }));

  // Two friends' wishes, then one idea: friends lead, ideas keep the feed full when friends are quiet.
  const items: (typeof friends[number] | typeof anonymous[number])[] = [];
  let f = 0;
  let a = 0;
  while (f < friends.length || a < anonymous.length) {
    for (let k = 0; k < 2 && f < friends.length; k++) items.push(friends[f++]);
    if (a < anonymous.length) items.push(anonymous[a++]);
  }

  return NextResponse.json({
    budgets: Object.entries(BUDGETS).map(([key, b]) => ({ key, label: b.label })),
    hasFriends: friendIds.length > 0,
    items,
  });
}
