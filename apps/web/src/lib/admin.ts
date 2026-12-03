import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

/** ADMIN_EMAILS="a@x.fr,b@y.fr": accounts allowed on /admin pages. */
export async function isAdmin() {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email?.toLowerCase();
  if (!email) return false;
  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email);
}
