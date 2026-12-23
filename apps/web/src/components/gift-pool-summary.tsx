import { Users } from "lucide-react";
import type { PoolSummary } from "@/lib/gift-pool";
import { cn } from "@/lib/utils";

/** Group gift on list cards and in the wish detail (friends only). Same look in the app: components/gift-pool-summary.tsx. */

export type { PoolSummary };

const eur = (n: number) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: n % 1 ? 2 : 0 });

export const poolPercent = (p: PoolSummary) => (p.target ? Math.min(100, Math.round((p.collected / p.target) * 100)) : 0);

/** Label for the main button: what the group gift is to me. */
export const poolAction = (p: PoolSummary) =>
  p.mine === "organizer" ? "Gérer la cagnotte" : p.mine === "participant" ? "Voir ma participation" : p.closed ? "Voir la cagnotte" : "Participer";

export function PoolProgress({ pool, className }: { pool: PoolSummary; className?: string }) {
  return (
    <div className={cn("h-1.5 overflow-hidden rounded-full bg-foreground/10", className)}>
      <div className="h-full rounded-full bg-foreground transition-all" style={{ width: `${poolPercent(pool)}%` }} />
    </div>
  );
}

/** Card badge: "Cadeau commun · 45 %". */
export function PoolBadge({ pool }: { pool: PoolSummary }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-lg bg-background/85 px-2 py-1 text-[11px] font-medium text-foreground shadow-sm backdrop-blur-sm">
      <Users className="h-3 w-3" />
      Cadeau commun{pool.target ? ` · ${poolPercent(pool)} %` : ""}
    </span>
  );
}

/** Wish detail: who runs it, how far it got. */
export function PoolCard({ pool }: { pool: PoolSummary }) {
  const organizer = pool.mine === "organizer" ? "vous" : (pool.organizer.name ?? "un proche");
  return (
    <div className="space-y-3 rounded-2xl border border-border/60 p-4">
      <div className="flex items-center gap-2.5">
        {pool.organizer.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={pool.organizer.image} alt="" className="h-8 w-8 rounded-full object-cover" />
        ) : (
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
            <Users className="h-4 w-4 text-muted-foreground" />
          </span>
        )}
        <div className="min-w-0 leading-tight">
          <p className="text-sm font-medium">Cadeau commun</p>
          <p className="truncate text-xs text-muted-foreground">Organisé par {organizer}</p>
        </div>
      </div>
      <div>
        <div className="flex items-baseline justify-between">
          <span className="text-lg font-semibold tabular-nums">{eur(pool.collected)}</span>
          {pool.target != null && <span className="text-sm text-muted-foreground">sur {eur(pool.target)}</span>}
        </div>
        {pool.target != null && <PoolProgress pool={pool} className="mt-2" />}
        <p className="mt-2 text-xs text-muted-foreground">
          {pool.closed
            ? "Cagnotte clôturée"
            : pool.participants === 0
              ? "Soyez le premier à participer"
              : `${pool.participants} participant${pool.participants > 1 ? "s" : ""}`}
        </p>
      </div>
    </div>
  );
}
