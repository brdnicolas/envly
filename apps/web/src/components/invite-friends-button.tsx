"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SITE_URL } from "@/lib/site";

/** Invite friends with a link to my profile; creates the profile handle (slug) on first use. */
export function InviteFriendsButton() {
  const [done, setDone] = useState(false);

  async function invite() {
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ generateSlug: true }),
      });
      const { slug } = await res.json();
      if (!res.ok || !slug) throw new Error();
      const url = `${SITE_URL}/u/${slug}`;
      const text = "Je partage mes envies sur Envly, rejoins-moi pour voir ma liste (et faire la tienne) :";
      if (navigator.share) {
        await navigator.share({ title: "Envly", text, url }).catch(() => {});
      } else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        toast.success("Lien de votre profil copié");
      }
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      toast.error("Impossible de créer le lien de votre profil");
    }
  }

  return (
    <Button variant="outline" className="rounded-xl" onClick={invite}>
      {done ? <Check className="h-4 w-4" /> : <Share2 className="h-4 w-4" />} Inviter des amis
    </Button>
  );
}
