"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Copy, Gift, Lock, Users } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Group gift ("cadeau commun") on a wish. Envly never handles the money: each participant pledges an amount
 * and pays the organizer directly (payment link or SEPA transfer). Same screen in the app: app/gift-pool/[id].tsx.
 */

type Person = { id: string; name: string | null; image: string | null };
type PoolData = {
  wish: {
    id: string;
    title: string;
    price: number | null;
    url: string | null;
    imageUrl: string | null;
  };
  recipientName: string | null;
  canStart: boolean;
  reason?: string;
  pool: null | {
    id: string;
    organizer: Person;
    isOrganizer: boolean;
    target: number | null;
    collected: number;
    paid: number;
    note: string | null;
    closedAt: string | null;
    me: { amount: number; paid: boolean } | null;
    participants: { user: Person; isOrganizer: boolean; amount?: number; paid?: boolean }[];
    payment: null | {
      payLink: string | null;
      iban: string | null;
      holder: string | null;
    };
  };
};

const eur = (n: number) =>
  n.toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: n % 1 ? 2 : 0,
  });

async function api(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<PoolData> {
  const r = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Une erreur est survenue");
  return j;
}

export default function GiftPoolPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [data, setData] = useState<PoolData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch(`/api/wishes/${id}/pool`)
      .then(async (r) => {
        if (r.status === 401) {
          window.location.href = `/signin?callbackUrl=${encodeURIComponent(window.location.href)}`;
          return;
        }
        if (r.status === 404) {
          setError(
            "Ce cadeau commun n’est pas disponible. Sur votre propre liste, il reste caché pour garder la surprise.",
          );
          return;
        }
        if (!r.ok) throw new Error();
        setData(await r.json());
      })
      .catch(() =>
        setError(
          "Impossible de charger le cadeau commun. Réessayez dans un instant.",
        ),
      );
  }, [id]);
  useEffect(load, [load]);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8">
        {error ? (
          <p className="py-20 text-center text-muted-foreground">{error}</p>
        ) : !data ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full rounded-2xl" />
            <Skeleton className="h-40 w-full rounded-2xl" />
          </div>
        ) : (
          <>
            <WishHeader data={data} />
            {data.pool ? (
              <PoolView data={data} pool={data.pool} onChange={setData} />
            ) : data.canStart ? (
              <StartForm data={data} onChange={setData} />
            ) : (
              <p className="mt-8 text-center text-muted-foreground">
                {data.reason ?? "Impossible de lancer un cadeau commun ici."}
              </p>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

function WishHeader({ data }: { data: PoolData }) {
  const { wish, recipientName } = data;
  return (
    <div className="flex items-center gap-4">
      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white">
        {wish.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={wish.imageUrl}
            alt=""
            className="h-full w-full object-contain"
          />
        ) : (
          <Gift className="h-7 w-7 text-neutral-400" />
        )}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
          Cadeau commun{recipientName ? ` pour ${recipientName}` : ""}
        </p>
        <h1 className="mt-1 line-clamp-2 text-lg font-semibold leading-snug">
          {wish.title}
        </h1>
        {wish.price != null && (
          <p className="text-sm text-muted-foreground">{eur(wish.price)}</p>
        )}
      </div>
    </div>
  );
}

// ── Start ────────────────────────────────────────────────────────────────────────────────────────────────

function StartForm({
  data,
  onChange,
}: {
  data: PoolData;
  onChange: (d: PoolData) => void;
}) {
  const [target, setTarget] = useState(
    data.wish.price ? String(data.wish.price) : "",
  );
  const [amount, setAmount] = useState("");
  const [payLink, setPayLink] = useState("");
  const [iban, setIban] = useState("");
  const [holder, setHolder] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      onChange(
        await api(`/api/wishes/${data.wish.id}/pool`, "POST", {
          target,
          amount: amount || undefined,
          payLink,
          iban,
          holder,
          note,
        }),
      );
      toast.success("Cadeau commun lancé ! Partagez le lien à vos proches.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-6">
      <div className="rounded-2xl border border-border/60 p-4 text-sm text-muted-foreground">
        <p className="font-medium text-foreground">Comment ça marche</p>
        <ol className="mt-2 list-decimal space-y-1 pl-4">
          <li>Vous lancez la cagnotte et partagez le lien à vos proches.</li>
          <li>Chacun indique sa participation et vous l’envoie directement.</li>
          <li>
            Vous achetez le cadeau. {data.recipientName ?? "La personne"} ne
            voit rien.
          </li>
        </ol>
        <p className="mt-3 flex items-center gap-1.5 text-xs">
          <Lock className="h-3.5 w-3.5" /> Envly ne touche jamais l’argent.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="target">Montant à réunir</Label>
          <Input
            id="target"
            inputMode="decimal"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder="380"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="amount">Votre part</Label>
          <Input
            id="amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Optionnel"
          />
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <p className="text-sm font-medium">Comment vous envoyer l’argent ?</p>
          <p className="text-xs text-muted-foreground">
            Un lien de paiement, un IBAN, ou les deux. Visible seulement par les
            participants.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="paylink">Lien Lydia, Wero, PayPal.me, Revolut…</Label>
          <Input
            id="paylink"
            value={payLink}
            onChange={(e) => setPayLink(e.target.value)}
            placeholder="paypal.me/votre-nom"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="iban">IBAN</Label>
          <Input
            id="iban"
            value={iban}
            onChange={(e) => setIban(e.target.value)}
            placeholder="FR76 …"
            autoComplete="off"
          />
        </div>
        {iban.trim() && (
          <div className="space-y-1.5">
            <Label htmlFor="holder">Titulaire du compte</Label>
            <Input
              id="holder"
              value={holder}
              onChange={(e) => setHolder(e.target.value)}
              placeholder="Prénom Nom"
            />
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="note">Un mot pour les participants</Label>
        <Textarea
          id="note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder="On se cotise pour son anniversaire !"
        />
      </div>

      <Button
        type="submit"
        size="lg"
        className="h-12 w-full rounded-2xl"
        disabled={saving}
      >
        <Users className="h-4 w-4" /> Lancer le cadeau commun
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Le souhait apparaîtra comme réservé pour les autres. L’IBAN est chiffré
        et effacé à la clôture.
      </p>
    </form>
  );
}

// ── Pool ─────────────────────────────────────────────────────────────────────────────────────────────────

function PoolView({
  data,
  pool,
  onChange,
}: {
  data: PoolData;
  pool: NonNullable<PoolData["pool"]>;
  onChange: (d: PoolData) => void;
}) {
  const base = `/api/wishes/${data.wish.id}/pool`;
  const [amount, setAmount] = useState(pool.me ? String(pool.me.amount) : "");
  const [busy, setBusy] = useState(false);
  const pct = pool.target
    ? Math.min(100, (pool.collected / pool.target) * 100)
    : 0;
  const closed = !!pool.closedAt;

  async function run(fn: () => Promise<PoolData>, ok?: string) {
    setBusy(true);
    try {
      onChange(await fn());
      if (ok) toast.success(ok);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const share = async () => {
    const url = window.location.href;
    if (navigator.share)
      await navigator
        .share({ title: `Cadeau commun : ${data.wish.title}`, url })
        .catch(() => null);
    else {
      await navigator.clipboard.writeText(url);
      toast.success("Lien copié");
    }
  };

  return (
    <div className="mt-8 space-y-6">
      {/* Progress */}
      <div className="rounded-2xl border border-border/60 p-5">
        <div className="flex items-baseline justify-between">
          <p className="text-2xl font-semibold tabular-nums">
            {eur(pool.collected)}
          </p>
          {pool.target != null && (
            <p className="text-sm text-muted-foreground">
              sur {eur(pool.target)}
            </p>
          )}
        </div>
        {pool.target != null && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-foreground transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          {pool.participants.length} participant
          {pool.participants.length > 1 ? "s" : ""} · organisé par{" "}
          <span className="text-foreground">
            {pool.isOrganizer ? "vous" : pool.organizer.name}
          </span>
          {pool.payment && pool.paid > 0 && ` · ${eur(pool.paid)} reçus`}
        </p>
        {pool.note && (
          <p className="mt-3 rounded-xl bg-muted/50 px-3 py-2 text-sm">
            {pool.note}
          </p>
        )}
        {closed && (
          <p className="mt-3 flex items-center gap-1.5 text-sm font-medium">
            <Check className="h-4 w-4" /> Cagnotte clôturée, le cadeau est
            acheté.
          </p>
        )}
      </div>

      {/* My share */}
      {!closed && (
        <div className="space-y-3">
          <Label htmlFor="share">
            {pool.me ? "Votre participation" : "Je participe"}
          </Label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Input
                id="share"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="30"
                className="h-11 pr-8"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                €
              </span>
            </div>
            <Button
              className="h-11 rounded-xl px-5"
              disabled={busy || !amount}
              onClick={() =>
                run(
                  () => api(`${base}/pledge`, "PUT", { amount }),
                  pool.me
                    ? "Participation modifiée"
                    : "Merci ! Envoyez maintenant votre part.",
                )
              }
            >
              {pool.me ? "Modifier" : "Participer"}
            </Button>
          </div>
          {!pool.me && (
            <div className="flex flex-wrap gap-2">
              {[10, 20, 30, 50].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setAmount(String(n))}
                  className={cn(
                    "rounded-full border px-3 py-1 text-sm",
                    amount === String(n)
                      ? "border-foreground bg-foreground text-background"
                      : "border-border/60",
                  )}
                >
                  {n} €
                </button>
              ))}
            </div>
          )}
          {pool.me && !pool.isOrganizer && (
            <button
              type="button"
              className="text-xs text-muted-foreground hover:text-foreground"
              onClick={() =>
                run(
                  () => api(`${base}/pledge`, "DELETE"),
                  "Vous ne participez plus",
                )
              }
            >
              Ne plus participer
            </button>
          )}
        </div>
      )}

      {/* How to pay */}
      {pool.payment &&
        !closed &&
        (pool.payment.payLink || pool.payment.iban) && (
          <PaySection data={data} pool={pool} />
        )}

      {/* Participants */}
      <div>
        <p className="mb-2 text-sm font-medium">Participants</p>
        {pool.participants.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Personne pour l’instant. Partagez le lien !
          </p>
        ) : (
          <ul className="divide-y divide-border/60 rounded-2xl border border-border/60">
            {pool.participants.map((p) => (
              <li key={p.user.id} className="flex items-center gap-3 px-4 py-3">
                <Avatar className="h-9 w-9">
                  {p.user.image && <AvatarImage src={p.user.image} alt="" />}
                  <AvatarFallback>
                    {p.user.name?.[0]?.toUpperCase() ?? "?"}
                  </AvatarFallback>
                </Avatar>
                <span className="flex-1 truncate text-sm">
                  {p.user.name ?? "Un ami"}
                </span>
                {p.amount != null && (
                  <span className="text-sm tabular-nums">{eur(p.amount)}</span>
                )}
                {p.isOrganizer ? (
                  <span className="text-xs text-muted-foreground">Organisateur</span>
                ) : pool.isOrganizer ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      run(() =>
                        api(base, "PATCH", {
                          paid: { userId: p.user.id, paid: !p.paid },
                        }),
                      )
                    }
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs",
                      p.paid
                        ? "border-foreground bg-foreground text-background"
                        : "border-border/60 text-muted-foreground",
                    )}
                  >
                    {p.paid ? "Reçu ✓" : "Marquer reçu"}
                  </button>
                ) : (
                  p.paid != null && (
                    <span
                      className={cn(
                        "text-xs",
                        p.paid ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {p.paid ? "Payé ✓" : "En attente"}
                    </span>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2.5">
        {!closed && (
          <Button
            variant="outline"
            size="lg"
            className="h-12 w-full rounded-2xl"
            onClick={share}
          >
            Inviter des proches à participer
          </Button>
        )}
        {pool.isOrganizer && data.wish.url && (
          <Button asChild size="lg" className="h-12 w-full rounded-2xl">
            <a
              href={`/api/go?url=${encodeURIComponent(data.wish.url)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Acheter le cadeau <ArrowUpRight className="h-4 w-4" />
            </a>
          </Button>
        )}
        {pool.isOrganizer && !closed && (
          <div className="flex justify-center gap-6 pt-2 text-sm text-muted-foreground">
            <button
              type="button"
              className="hover:text-foreground"
              onClick={() =>
                confirm(
                  "Clôturer la cagnotte ? Les participations seront figées et votre IBAN effacé.",
                ) &&
                run(
                  () => api(base, "PATCH", { close: true }),
                  "Cagnotte clôturée",
                )
              }
            >
              Clôturer
            </button>
            <button
              type="button"
              className="hover:text-destructive"
              onClick={() =>
                confirm(
                  "Annuler le cadeau commun ? Le souhait redeviendra disponible.",
                ) && run(() => api(base, "DELETE"), "Cadeau commun annulé")
              }
            >
              Annuler la cagnotte
            </button>
          </div>
        )}
      </div>

      <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5" /> {data.recipientName ?? "La personne"}{" "}
        ne voit pas cette page. Envly ne touche jamais l’argent.
      </p>
      <p className="text-center text-xs">
        <Link
          href="/dashboard"
          className="text-muted-foreground hover:text-foreground"
        >
          Retour
        </Link>
      </p>
    </div>
  );
}

function PaySection({
  data,
  pool,
}: {
  data: PoolData;
  pool: NonNullable<PoolData["pool"]>;
}) {
  const pay = pool.payment!;
  const amount = pool.me?.amount;
  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(() => toast.success("Copié"));
  const payLink = pay.payLink; // PayPal.me links come with my amount prefilled (server side).

  return (
    <div className="space-y-3 rounded-2xl border border-border/60 p-4">
      <div>
        <p className="text-sm font-medium">
          {pool.isOrganizer
            ? "Vos coordonnées de paiement"
            : `Envoyer ${amount ? eur(amount) : "votre part"} à ${pool.organizer.name ?? "l’organisateur"}`}
        </p>
        {!pool.isOrganizer && !pool.me && (
          <p className="text-xs text-muted-foreground">
            Indiquez d’abord votre participation.
          </p>
        )}
      </div>
      {payLink && (
        <Button asChild className="h-11 w-full rounded-xl">
          <a href={payLink} target="_blank" rel="noopener noreferrer">
            Payer avec {new URL(payLink).hostname.replace(/^www\./, "")}{" "}
            <ArrowUpRight className="h-4 w-4" />
          </a>
        </Button>
      )}
      {pay.iban && (
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1 space-y-2 text-sm">
            <div>
              <p className="text-xs text-muted-foreground">Titulaire</p>
              <p>{pay.holder}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">IBAN</p>
              <button
                type="button"
                onClick={() => copy(pay.iban!.replace(/\s/g, ""))}
                className="flex items-center gap-1.5 text-left font-mono text-[13px] hover:underline"
              >
                {pay.iban}{" "}
                <Copy className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Libellé : Cadeau {data.recipientName ?? ""}
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/api/wishes/${data.wish.id}/pool/qr${amount ? `?amount=${amount}` : ""}`}
            alt="QR code de virement"
            className="h-28 w-28 shrink-0 rounded-xl bg-white p-1"
          />
        </div>
      )}
      {pay.iban && (
        <p className="text-xs text-muted-foreground">
          Scannez le QR code avec votre appli bancaire : IBAN, montant et
          libellé sont préremplis.
        </p>
      )}
    </div>
  );
}
