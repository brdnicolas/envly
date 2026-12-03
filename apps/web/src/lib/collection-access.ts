import { prisma } from "@/lib/prisma";

/**
 * My access to a list:
 * - "owner": my list.
 * - "collaborator": shared with me as editor (I add wishes, edit mine).
 * - "member": shared with me read-only (I see it even when private, and can reserve like a friend).
 * - "none": not shared with me (it may still be public).
 */
export async function getCollectionAccess(
  collectionId: string,
  userId: string
): Promise<"owner" | "collaborator" | "member" | "none"> {
  const collection = await prisma.collection.findUnique({
    where: { id: collectionId },
    select: {
      userId: true,
      collaborators: {
        where: { userId, status: "ACCEPTED" },
        select: { role: true },
        take: 1,
      },
    },
  });

  if (!collection) return "none";
  if (collection.userId === userId) return "owner";
  const share = collection.collaborators[0];
  if (!share) return "none";
  return share.role === "VIEWER" ? "member" : "collaborator";
}

/** Owner or editor: may add wishes to the list. */
export const canAddTo = (access: Awaited<ReturnType<typeof getCollectionAccess>>) =>
  access === "owner" || access === "collaborator";
