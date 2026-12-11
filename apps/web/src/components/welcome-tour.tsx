"use client";

import { Lock, Share2, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { BirthdayPrompt } from "@/components/birthday-prompt";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EXTENSION_URL, SAFARI_EXTENSION_URL } from "@/lib/extension";

const STEPS = [
  {
    icon: Sparkles,
    eyebrow: "1 · Tes envies",
    title: "Ajoute une envie en 2 secondes",
    body: (
      <>
        <p>
          Sur ordinateur, installe l&apos;extension pour{" "}
          <a href={EXTENSION_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
            Chrome
          </a>{" "}
          ou{" "}
          <a href={SAFARI_EXTENSION_URL} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
            Safari
          </a>{" "}
          : un bouton « Ajouter à Envly » apparaît sur toutes les fiches produit. Ou colle simplement le lien du produit dans « Ajouter ».
        </p>
        <p>
          Sur ton téléphone, depuis la page du produit, touche <strong>Partager</strong> puis <strong>Envly</strong> : la photo, le titre et le
          prix se remplissent tout seuls.
        </p>
      </>
    ),
  },
  {
    icon: Share2,
    eyebrow: "2 · Ta liste",
    title: "Partage-la à tes proches",
    body: (
      <p>
        Rends ta liste publique et envoie le lien, ou partage ton profil depuis ton tableau de bord : toutes tes listes publiques d&apos;un coup.
        Tes proches la voient même sans compte.
      </p>
    ),
  },
  {
    icon: Lock,
    eyebrow: "3 · La surprise",
    title: "Les réservations restent secrètes",
    body: (
      <p>
        Tes proches réservent un cadeau en un clic : les autres voient qu&apos;il est pris, pour ne pas l&apos;offrir deux fois. Toi, tu ne vois
        jamais ce qui est réservé, ni par qui. Une fois le cadeau reçu, marque-le comme reçu et dis merci, sans savoir qui l&apos;a offert.
      </p>
    ),
  },
];

/** Welcome tour once after sign-up (same 3 steps as the app), then the one-time birthday question. */
export function WelcomeTour() {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [afterTour, setAfterTour] = useState(false);

  useEffect(() => {
    fetch("/api/profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => (p?.showOnboarding ? setOpen(true) : setAfterTour(true)))
      .catch(() => setAfterTour(true));
  }, []);

  async function close() {
    setOpen(false);
    await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ onboarded: true }),
    }).catch(() => {});
    setAfterTour(true);
  }

  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <>
      <Dialog open={open} onOpenChange={(o) => !o && void close()}>
        <DialogContent>
          <DialogHeader>
            <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-foreground">
              <s.icon className="h-3.5 w-3.5" /> {s.eyebrow}
            </p>
            <DialogTitle className="text-2xl">{s.title}</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">{s.body}</div>
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-between pt-2">
            <div className="flex gap-1.5">
              {STEPS.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? "w-5 bg-foreground" : "w-1.5 bg-muted-foreground/40"}`} />
              ))}
            </div>
            <div className="flex gap-2">
              {!last && (
                <Button variant="ghost" className="rounded-xl" onClick={() => void close()}>
                  Passer
                </Button>
              )}
              <Button className="rounded-xl" onClick={() => (last ? void close() : setStep(step + 1))}>
                {last ? "C'est parti" : "Suivant"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {afterTour && <BirthdayPrompt />}
    </>
  );
}
